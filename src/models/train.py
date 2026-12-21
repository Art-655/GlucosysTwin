"""
Model Training & Evaluation Module for glucosysTwin.

Trains, calibrates, evaluates, and compares a Naive Baseline, Logistic Regression,
Random Forest, and XGBoost using leakage-free patient-grouped or temporal splits.
Saves the unwrapped base best model (for SHAP compatibility), preprocessor + calibrator,
and detailed metric reports.
"""

import json
import hashlib
import subprocess
import joblib
import numpy as np
import pandas as pd
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Any, Tuple, Optional

from sklearn.model_selection import GroupShuffleSplit
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.isotonic import IsotonicRegression
import xgboost as xgb

from sklearn.metrics import (
    precision_score, recall_score, f1_score,
    roc_auc_score, precision_recall_curve, auc,
    confusion_matrix, brier_score_loss
)

from src.utils.logger import get_logger
from src.utils.config_loader import load_config
from src.features.build_features import get_feature_column_names
from src.models.forecaster import MultiHorizonGlucoseForecaster

logger = get_logger("ModelTrain")


class NaiveTrendBaseline:
    """
    Simple heuristic/1D baseline using only glucose_trend_15m and meal_carbs_last_1h.
    Provides a non-ML reference floor to quantify ML model lift.
    """

    def __init__(self, feature_cols: list):
        self.feature_cols = feature_cols
        self.trend_idx = feature_cols.index("glucose_trend_15m")
        self.carbs_idx = feature_cols.index("meal_carbs_last_1h")
        self._clf = LogisticRegression(class_weight="balanced", random_state=42)

    def _extract_pair(self, X: Any) -> np.ndarray:
        arr = X.to_numpy() if isinstance(X, pd.DataFrame) else np.asarray(X)
        return arr[:, [self.trend_idx, self.carbs_idx]]

    def fit(self, X: Any, y: Any) -> "NaiveTrendBaseline":
        self._clf.fit(self._extract_pair(X), y)
        return self

    def predict_proba(self, X: Any) -> np.ndarray:
        return self._clf.predict_proba(self._extract_pair(X))


def split_dataset(
    df: pd.DataFrame,
    strategy: str = "patient_grouped",
    test_size: float = 0.2,
    val_size: float = 0.15,
    random_state: int = 42,
) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """
    Splits dataset into disjoint train, validation, and test DataFrames
    without patient or future-to-past data leakage.
    """
    if strategy == "temporal":
        if "timestamp" not in df.columns or "patient_id" not in df.columns:
            raise ValueError("Temporal split requires 'patient_id' and 'timestamp' columns.")
        train_parts, val_parts, test_parts = [], [], []
        for _, grp in df.groupby("patient_id"):
            grp_sorted = grp.sort_values("timestamp")
            n = len(grp_sorted)
            n_test = max(1, int(round(n * test_size)))
            n_val = max(1, int(round(n * val_size)))
            n_train = max(1, n - n_val - n_test)
            train_parts.append(grp_sorted.iloc[:n_train])
            val_parts.append(grp_sorted.iloc[n_train:n_train + n_val])
            test_parts.append(grp_sorted.iloc[n_train + n_val:])
        return (
            pd.concat(train_parts, ignore_index=True),
            pd.concat(val_parts, ignore_index=True),
            pd.concat(test_parts, ignore_index=True),
        )

    # Default: patient_grouped split
    if "patient_id" not in df.columns:
        raise ValueError("Patient-grouped split requires 'patient_id' column.")

    gss_test = GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=random_state)
    train_val_idx, test_idx = next(gss_test.split(df, groups=df["patient_id"]))
    train_val_df = df.iloc[train_val_idx].reset_index(drop=True)
    test_df = df.iloc[test_idx].reset_index(drop=True)

    rel_val_size = val_size / max(1e-6, (1.0 - test_size))
    gss_val = GroupShuffleSplit(n_splits=1, test_size=rel_val_size, random_state=random_state)
    train_idx, val_idx = next(gss_val.split(train_val_df, groups=train_val_df["patient_id"]))
    train_df = train_val_df.iloc[train_idx].reset_index(drop=True)
    val_df = train_val_df.iloc[val_idx].reset_index(drop=True)

    return train_df, val_df, test_df


def fit_calibrator(y_val: np.ndarray, raw_probs_val: np.ndarray, method: str = "isotonic") -> Any:
    """
    Fits a post-hoc probability calibrator on validation set probabilities.
    """
    if method == "sigmoid":
        eps = 1e-6
        clipped = np.clip(raw_probs_val, eps, 1.0 - eps)
        logits = np.log(clipped / (1.0 - clipped)).reshape(-1, 1)
        cal = LogisticRegression()
        cal.fit(logits, y_val)
        return cal

    cal = IsotonicRegression(out_of_bounds="clip")
    cal.fit(raw_probs_val, y_val)
    return cal


def apply_calibrator(calibrator: Any, raw_probs: np.ndarray, method: str = "isotonic") -> np.ndarray:
    """
    Applies a fitted calibrator to raw positive-class probabilities.
    """
    if calibrator is None:
        return np.clip(raw_probs, 0.0, 1.0)
    if method == "sigmoid":
        eps = 1e-6
        clipped = np.clip(raw_probs, eps, 1.0 - eps)
        logits = np.log(clipped / (1.0 - clipped)).reshape(-1, 1)
        return np.clip(calibrator.predict_proba(logits)[:, 1], 0.0, 1.0)
    return np.clip(calibrator.predict(raw_probs), 0.0, 1.0)


def find_optimal_threshold(y_val: np.ndarray, probs_val: np.ndarray) -> float:
    """
    Sweeps thresholds on validation probabilities to maximize F1 score.
    """
    best_thresh = 0.5
    best_f1 = -1.0
    for thresh in np.arange(0.10, 0.91, 0.01):
        preds = (probs_val >= thresh).astype(int)
        score = f1_score(y_val, preds, zero_division=0)
        if score > best_f1:
            best_f1 = score
            best_thresh = float(round(thresh, 2))
    return best_thresh


def compute_ece(y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 10) -> float:
    """
    Computes Expected Calibration Error (ECE) across equally spaced probability bins.
    """
    y_true_arr = np.asarray(y_true, dtype=float)
    y_prob_arr = np.asarray(y_prob, dtype=float)
    if len(y_true_arr) == 0:
        return 0.0

    bin_edges = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    n = len(y_true_arr)
    for i in range(n_bins):
        low, high = bin_edges[i], bin_edges[i + 1]
        if i == n_bins - 1:
            mask = (y_prob_arr >= low) & (y_prob_arr <= high)
        else:
            mask = (y_prob_arr >= low) & (y_prob_arr < high)
        count = int(np.sum(mask))
        if count > 0:
            acc = float(np.mean(y_true_arr[mask]))
            conf = float(np.mean(y_prob_arr[mask]))
            ece += (count / n) * abs(acc - conf)
    return float(ece)


def evaluate_model(model: Any, X_test: np.ndarray, y_test: np.ndarray, name: str) -> Dict[str, Any]:
    """
    Backward-compatible wrapper to compute classification and calibration metrics for a model.
    """
    y_prob = model.predict_proba(X_test)[:, 1]
    return evaluate_predictions(y_test, y_prob, threshold=0.5, name=name)


def evaluate_predictions(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    threshold: float,
    name: str,
    n_ece_bins: int = 10,
    cohorts: Optional[pd.Series] = None,
    split_strategy: str = "patient_grouped",
) -> Dict[str, Any]:
    """
    Computes classification, calibration, and optional per-cohort metrics.
    """
    y_pred = (y_prob >= threshold).astype(int)

    precision = float(precision_score(y_true, y_pred, zero_division=0))
    recall = float(recall_score(y_true, y_pred, zero_division=0))
    f1 = float(f1_score(y_true, y_pred, zero_division=0))
    roc_auc = float(roc_auc_score(y_true, y_prob)) if len(np.unique(y_true)) > 1 else 0.0

    prec_arr, rec_arr, _ = precision_recall_curve(y_true, y_prob)
    pr_auc = float(auc(rec_arr, prec_arr))
    brier = float(brier_score_loss(y_true, y_prob))
    ece = compute_ece(y_true, y_prob, n_bins=n_ece_bins)
    cm = confusion_matrix(y_true, y_pred, labels=[0, 1]).tolist()

    cohort_metrics: Dict[str, Any] = {}
    if cohorts is not None:
        for cohort_name, idx in cohorts.groupby(cohorts).groups.items():
            pos = cohorts.index.get_indexer(idx)
            y_c = np.asarray(y_true)[pos]
            p_c = np.asarray(y_prob)[pos]
            pred_c = (p_c >= threshold).astype(int)
            cohort_metrics[str(cohort_name)] = {
                "n_samples": int(len(y_c)),
                "spike_rate": round(float(np.mean(y_c)), 4),
                "precision": round(float(precision_score(y_c, pred_c, zero_division=0)), 4),
                "recall": round(float(recall_score(y_c, pred_c, zero_division=0)), 4),
                "f1_score": round(float(f1_score(y_c, pred_c, zero_division=0)), 4),
                "roc_auc": round(float(roc_auc_score(y_c, p_c)), 4) if len(np.unique(y_c)) > 1 else None,
            }

    metrics = {
        "model_name": name,
        "split_strategy": split_strategy,
        "optimal_threshold": round(float(threshold), 2),
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1_score": round(f1, 4),
        "roc_auc": round(roc_auc, 4),
        "pr_auc": round(pr_auc, 4),
        "brier_score": round(brier, 4),
        "ece": round(ece, 4),
        "confusion_matrix": cm,
        "cohort_metrics": cohort_metrics,
        "is_champion": False,
    }
    logger.info(
        f"[{name}] F1: {f1:.4f} (thr={threshold:.2f}) | ROC-AUC: {roc_auc:.4f} | "
        f"PR-AUC: {pr_auc:.4f} | Brier: {brier:.4f} | ECE: {ece:.4f}"
    )
    return metrics


def train_and_evaluate_models(config_path: str = None) -> Dict[str, Any]:
    """
    Main pipeline to train, calibrate, and evaluate all candidate ML models.
    """
    config = load_config(config_path)
    processed_path = Path(config["paths"]["processed_data_file"])

    if not processed_path.exists():
        logger.warning(f"Processed feature file not found at {processed_path}. Running processing first...")
        from src.data.process import process_and_save_data
        df = process_and_save_data(config_path)
    else:
        df = pd.read_csv(processed_path, low_memory=False)

    feature_cols, target_col = get_feature_column_names()
    missing_cols = [c for c in feature_cols if c not in df.columns]
    if missing_cols:
        raise ValueError(f"Missing required feature columns in dataset: {missing_cols}")

    model_cfg = config["models"]
    test_size = float(model_cfg.get("test_size", 0.2))
    val_size = float(model_cfg.get("val_size", 0.15))
    split_strategy = model_cfg.get("split_strategy", "patient_grouped")
    cal_method = model_cfg.get("calibration_method", "isotonic")
    n_ece_bins = int(model_cfg.get("n_ece_bins", 10))
    random_state = int(model_cfg.get("random_state", 42))

    train_df, val_df, test_df = split_dataset(
        df,
        strategy=split_strategy,
        test_size=test_size,
        val_size=val_size,
        random_state=random_state,
    )

    X_train, y_train = train_df[feature_cols].copy(), train_df[target_col].to_numpy()
    X_val, y_val = val_df[feature_cols].copy(), val_df[target_col].to_numpy()
    X_test, y_test = test_df[feature_cols].copy(), test_df[target_col].to_numpy()
    test_cohorts = test_df["diabetes_status"].reset_index(drop=True) if "diabetes_status" in test_df.columns else None

    logger.info(
        f"Split ({split_strategy}): Train={len(X_train)} | Val={len(X_val)} | Test={len(X_test)}"
    )

    # Fit StandardScaler strictly on train
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_val_scaled = scaler.transform(X_val)
    X_test_scaled = scaler.transform(X_test)

    candidates = []

    # 0. Naive Trend Baseline
    naive_model = NaiveTrendBaseline(feature_cols).fit(X_train, y_train)
    candidates.append(("Naive Baseline", naive_model, X_val, X_test, False))

    # 1. Logistic Regression
    lr_cfg = model_cfg.get("logistic_regression", {})
    lr_model = LogisticRegression(
        max_iter=lr_cfg.get("max_iter", 1000),
        C=lr_cfg.get("C", 1.0),
        class_weight="balanced",
        random_state=random_state,
    )
    logger.info("Training Logistic Regression...")
    lr_model.fit(X_train_scaled, y_train)
    candidates.append(("Logistic Regression", lr_model, X_val_scaled, X_test_scaled, True))

    # 2. Random Forest
    rf_cfg = model_cfg.get("random_forest", {})
    rf_model = RandomForestClassifier(
        n_estimators=rf_cfg.get("n_estimators", 100),
        max_depth=rf_cfg.get("max_depth", 10),
        class_weight="balanced",
        random_state=random_state,
        n_jobs=-1,
    )
    logger.info("Training Random Forest...")
    rf_model.fit(X_train, y_train)
    candidates.append(("Random Forest", rf_model, X_val, X_test, True))

    # 3. XGBoost
    xgb_cfg = model_cfg.get("xgboost", {})
    pos_count = max(1, int(np.sum(y_train)))
    scale_pos_weight = (len(y_train) - pos_count) / pos_count
    xgb_model = xgb.XGBClassifier(
        n_estimators=xgb_cfg.get("n_estimators", 100),
        max_depth=xgb_cfg.get("max_depth", 6),
        learning_rate=xgb_cfg.get("learning_rate", 0.05),
        scale_pos_weight=scale_pos_weight,
        random_state=random_state,
        eval_metric="logloss",
    )
    logger.info("Training XGBoost...")
    xgb_model.fit(X_train, y_train)
    candidates.append(("XGBoost", xgb_model, X_val, X_test, True))

    trained_artifacts: Dict[str, Dict[str, Any]] = {}
    metrics_results: Dict[str, Any] = {}

    for name, model, xv, xt, is_ml_candidate in candidates:
        raw_val_probs = model.predict_proba(xv)[:, 1]
        raw_test_probs = model.predict_proba(xt)[:, 1]

        calibrator = fit_calibrator(y_val, raw_val_probs, method=cal_method)
        cal_val_probs = apply_calibrator(calibrator, raw_val_probs, method=cal_method)
        cal_test_probs = apply_calibrator(calibrator, raw_test_probs, method=cal_method)

        opt_thresh = find_optimal_threshold(y_val, cal_val_probs)
        metrics_results[name] = evaluate_predictions(
            y_test,
            cal_test_probs,
            threshold=opt_thresh,
            name=name,
            n_ece_bins=n_ece_bins,
            cohorts=test_cohorts,
            split_strategy=split_strategy,
        )
        if is_ml_candidate:
            trained_artifacts[name] = {
                "model": model,
                "calibrator": calibrator,
                "optimal_threshold": opt_thresh,
            }

    # Select Best ML Model based on F1 Score (excluding Naive Baseline)
    best_name = max(trained_artifacts, key=lambda k: metrics_results[k]["f1_score"])
    metrics_results[best_name]["is_champion"] = True
    best_bundle = trained_artifacts[best_name]
    logger.info(
        f"=== Best Model Selected: {best_name} "
        f"(F1: {metrics_results[best_name]['f1_score']}, Threshold: {best_bundle['optimal_threshold']}) ==="
    )

    # Save artifacts (unwrapped base model in best_model.pkl for SHAP compatibility)
    models_dir = Path(config["paths"]["models_dir"])
    models_dir.mkdir(parents=True, exist_ok=True)

    best_model_path = Path(config["paths"]["best_model_file"])
    preprocessor_path = Path(config["paths"]["preprocessor_file"])
    metrics_path = Path(config["paths"]["metrics_file"])

    joblib.dump(best_bundle["model"], best_model_path)
    joblib.dump({
        "scaler": scaler,
        "feature_cols": feature_cols,
        "best_model_name": best_name,
        "calibrator": best_bundle["calibrator"],
        "calibration_method": cal_method,
        "optimal_threshold": best_bundle["optimal_threshold"],
        "split_strategy": split_strategy,
    }, preprocessor_path)

    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(metrics_results, f, indent=2)

    logger.info(f"Best model saved to: {best_model_path}")
    logger.info(f"Preprocessor + calibrator saved to: {preprocessor_path}")
    logger.info(f"Metrics saved to: {metrics_path}")

    # Train & evaluate Multi-Horizon Quantile Forecaster on the exact same patient-grouped split
    horizon_steps = int(config.get("prediction", {}).get("prediction_horizon_steps", 8))
    forecaster = MultiHorizonGlucoseForecaster(
        feature_cols=feature_cols,
        horizon_steps=horizon_steps,
        random_state=random_state,
    )
    forecaster.fit(train_df)
    traj_metrics = forecaster.evaluate(test_df)

    forecaster_path = Path(config["paths"].get("trajectory_forecaster_file", "models/trajectory_forecaster.pkl"))
    traj_metrics_path = Path(config["paths"].get("trajectory_metrics_file", "models/trajectory_metrics.json"))
    joblib.dump(forecaster, forecaster_path)
    with open(traj_metrics_path, "w", encoding="utf-8") as f:
        json.dump(traj_metrics, f, indent=2)
    logger.info(f"Trajectory forecaster saved to: {forecaster_path}")

    # Emit versioned model manifest with dataset hash, git commit, and training stats for drift checks
    dataset_sha256 = "unknown"
    if processed_path.exists():
        h = hashlib.sha256()
        with open(processed_path, "rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
        dataset_sha256 = h.hexdigest()

    git_commit = "unknown"
    try:
        git_commit = subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"], stderr=subprocess.DEVNULL, text=True
        ).strip() or "unknown"
    except Exception:
        pass

    training_stats = {}
    for col in feature_cols:
        s = X_train[col].astype(float)
        training_stats[col] = {
            "mean": round(float(s.mean()), 4),
            "std": round(float(max(1e-6, s.std(ddof=0))), 4),
            "min": round(float(s.min()), 4),
            "max": round(float(s.max()), 4),
        }

    manifest = {
        "model_version": config.get("project", {}).get("version", "1.0.0"),
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        "git_commit": git_commit,
        "dataset_sha256": dataset_sha256,
        "feature_schema_version": "v2_phase2",
        "n_features": len(feature_cols),
        "feature_cols": feature_cols,
        "champion_model": best_name,
        "split_strategy": split_strategy,
        "calibration_method": cal_method,
        "optimal_threshold": best_bundle["optimal_threshold"],
        "training_stats": training_stats,
    }
    manifest_path = Path(config["paths"].get("model_manifest_file", "models/model_manifest.json"))
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    logger.info(f"Model manifest saved to: {manifest_path}")

    return metrics_results


if __name__ == "__main__":
    train_and_evaluate_models()
