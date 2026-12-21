"""
Multi-Horizon Quantile Glucose Forecaster for glucosysTwin.

Trains direct multi-step XGBoost quantile regressors (p10, p50, p90) across a
2-hour forward horizon (t+15 to t+120 min) without patient or future leakage.
"""

from typing import Dict, Any, List, Optional, Tuple
import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.metrics import mean_absolute_error, root_mean_squared_error

from src.utils.logger import get_logger
from src.features.build_features import get_feature_column_names

logger = get_logger("MultiHorizonForecaster")

QUANTILES = (0.10, 0.50, 0.90)


def build_multihorizon_targets(
    df: pd.DataFrame,
    horizon_steps: int = 8,
) -> Tuple[pd.DataFrame, List[str]]:
    """
    Constructs future glucose targets target_glucose_h1 .. target_glucose_h{horizon_steps}
    per patient_id sorted chronologically, without crossing patient boundaries.
    """
    out = df.copy()
    if "timestamp" in out.columns:
        out["timestamp"] = pd.to_datetime(out["timestamp"])
        out = out.sort_values(["patient_id", "timestamp"]).reset_index(drop=True)

    target_cols = []
    for h in range(1, horizon_steps + 1):
        col = f"target_glucose_h{h}"
        out[col] = out.groupby("patient_id")["glucose"].shift(-h)
        target_cols.append(col)

    out = out.dropna(subset=target_cols).reset_index(drop=True)
    return out, target_cols


class MultiHorizonGlucoseForecaster:
    """
    Direct multi-horizon quantile forecaster predicting (p10, p50, p90) glucose
    trajectories across horizon_steps (default 8 x 15 min = 120 min).
    """

    def __init__(
        self,
        feature_cols: Optional[List[str]] = None,
        horizon_steps: int = 8,
        quantiles: Tuple[float, ...] = QUANTILES,
        random_state: int = 42,
    ):
        if feature_cols is None:
            feature_cols, _ = get_feature_column_names()
        self.feature_cols = list(feature_cols)
        self.horizon_steps = horizon_steps
        self.quantiles = tuple(quantiles)
        self.random_state = random_state
        self.models: Dict[int, Dict[float, xgb.XGBRegressor]] = {}

    def _prepare_X(self, X: Any) -> pd.DataFrame:
        if isinstance(X, dict):
            df = pd.DataFrame([X])
        elif isinstance(X, pd.DataFrame):
            df = X.copy()
        else:
            df = pd.DataFrame(X, columns=self.feature_cols)
        for col in self.feature_cols:
            if col not in df.columns:
                df[col] = 0.0
        return df[self.feature_cols].astype(float)

    def fit(self, train_df: pd.DataFrame) -> "MultiHorizonGlucoseForecaster":
        df_targets, target_cols = build_multihorizon_targets(train_df, horizon_steps=self.horizon_steps)
        X_train = self._prepare_X(df_targets)

        for h, t_col in enumerate(target_cols, start=1):
            y_h = df_targets[t_col].to_numpy(dtype=float)
            self.models[h] = {}
            for q in self.quantiles:
                reg = xgb.XGBRegressor(
                    objective="reg:quantileerror",
                    quantile_alpha=q,
                    n_estimators=60,
                    max_depth=4,
                    learning_rate=0.08,
                    subsample=0.85,
                    colsample_bytree=0.85,
                    random_state=self.random_state,
                    n_jobs=-1,
                )
                reg.fit(X_train, y_h)
                self.models[h][q] = reg

        logger.info(
            f"Trained MultiHorizonGlucoseForecaster ({self.horizon_steps} steps x {len(self.quantiles)} quantiles) "
            f"on {len(X_train)} samples."
        )
        return self

    def predict_quantiles(self, features: Any) -> List[Dict[str, float]]:
        """
        Predicts (p10, p50, p90) for a single instance across all horizon steps.
        Enforces non-crossing quantiles (p10 <= p50 <= p90) and physiological bounds.
        """
        X_df = self._prepare_X(features).iloc[:1]
        results = []
        for h in range(1, self.horizon_steps + 1):
            raw_vals = [float(self.models[h][q].predict(X_df)[0]) for q in self.quantiles]
            raw_vals = [max(40.0, min(400.0, v)) for v in raw_vals]
            raw_vals.sort()
            results.append({
                "step": h,
                "minutes_ahead": h * 15,
                "p10": round(raw_vals[0], 1),
                "p50": round(raw_vals[1], 1),
                "p90": round(raw_vals[2], 1),
            })
        return results

    def evaluate(self, test_df: pd.DataFrame) -> Dict[str, Any]:
        """
        Evaluates multi-horizon MAE, RMSE (for p50), and 80%-interval coverage ([p10, p90])
        on an unseen test DataFrame.
        """
        df_targets, target_cols = build_multihorizon_targets(test_df, horizon_steps=self.horizon_steps)
        X_test = self._prepare_X(df_targets)

        per_horizon: Dict[str, Any] = {}
        maes, rmses, coverages = [], [], []

        for h, t_col in enumerate(target_cols, start=1):
            y_true = df_targets[t_col].to_numpy(dtype=float)
            p10 = np.clip(self.models[h][0.10].predict(X_test), 40.0, 400.0)
            p50 = np.clip(self.models[h][0.50].predict(X_test), 40.0, 400.0)
            p90 = np.clip(self.models[h][0.90].predict(X_test), 40.0, 400.0)

            stacked = np.sort(np.vstack([p10, p50, p90]), axis=0)
            p10, p50, p90 = stacked[0], stacked[1], stacked[2]

            mae = float(mean_absolute_error(y_true, p50))
            rmse = float(root_mean_squared_error(y_true, p50))
            cov = float(np.mean((y_true >= p10) & (y_true <= p90)))

            maes.append(mae)
            rmses.append(rmse)
            coverages.append(cov)
            per_horizon[f"t+{h * 15}m"] = {
                "mae_mgdl": round(mae, 2),
                "rmse_mgdl": round(rmse, 2),
                "coverage_80": round(cov, 4),
            }

        metrics = {
            "overall_mae_mgdl": round(float(np.mean(maes)), 2),
            "overall_rmse_mgdl": round(float(np.mean(rmses)), 2),
            "overall_coverage_80": round(float(np.mean(coverages)), 4),
            "n_test_sequences": int(len(X_test)),
            "per_horizon": per_horizon,
        }
        logger.info(
            f"[TrajectoryForecaster] Overall MAE: {metrics['overall_mae_mgdl']} mg/dL | "
            f"RMSE: {metrics['overall_rmse_mgdl']} mg/dL | 80%-Coverage: {metrics['overall_coverage_80']:.2%}"
        )
        return metrics
