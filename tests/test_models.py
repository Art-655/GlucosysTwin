"""
Tests for ML predictor, model loading, leakage-free splitting, calibration, and SHAP compatibility.
"""
import numpy as np
import pandas as pd
import pytest

from src.models.predict import GlucoseSpikePredictor
from src.models.train import split_dataset, compute_ece
from src.explainability.explainer import GlucoExplainer


def test_patient_grouped_split_has_no_leakage():
    rows = []
    for pid in range(20):
        for step in range(10):
            rows.append({
                "patient_id": f"PAT-{pid:03d}",
                "timestamp": pd.Timestamp("2026-01-01") + pd.Timedelta(minutes=15 * step),
                "glucose": 100.0 + step,
                "target_spike": int(step % 3 == 0),
            })
    df = pd.DataFrame(rows)

    train_df, val_df, test_df = split_dataset(df, strategy="patient_grouped", test_size=0.2, val_size=0.15, random_state=42)

    train_pids = set(train_df["patient_id"])
    val_pids = set(val_df["patient_id"])
    test_pids = set(test_df["patient_id"])

    assert len(train_pids & val_pids) == 0
    assert len(train_pids & test_pids) == 0
    assert len(val_pids & test_pids) == 0
    assert len(train_df) + len(val_df) + len(test_df) == len(df)


def test_compute_ece_bounds():
    y_true = np.array([0, 0, 1, 1, 0, 1, 0, 1])
    y_prob = np.array([0.1, 0.2, 0.8, 0.9, 0.3, 0.7, 0.2, 0.85])
    ece = compute_ece(y_true, y_prob, n_bins=5)
    assert isinstance(ece, float)
    assert 0.0 <= ece <= 1.0


def test_glucose_spike_predictor():
    predictor = GlucoseSpikePredictor()
    assert predictor.model is not None
    assert predictor.best_model_name in ["XGBoost", "Random Forest", "Logistic Regression"]
    assert 0.0 <= predictor.optimal_threshold <= 1.0

    # Test dummy sample prediction
    dummy_sample = {col: 0.5 for col in predictor.feature_cols}
    dummy_sample["glucose"] = 120.0
    dummy_sample["hba1c"] = 6.5
    dummy_sample["bmi"] = 26.0

    prob = predictor.predict_proba(dummy_sample)
    assert isinstance(prob, float)
    assert 0.0 <= prob <= 1.0

    label = predictor.predict_label(dummy_sample)
    assert label in (0, 1)


def test_explainer_compatible_with_saved_model():
    predictor = GlucoseSpikePredictor()
    explainer = GlucoExplainer(predictor=predictor)
    dummy_sample = {col: 0.5 for col in predictor.feature_cols}
    dummy_sample["glucose"] = 145.0
    result = explainer.explain_instance(dummy_sample)
    assert "top_features" in result
    assert len(result["top_features"]) > 0
