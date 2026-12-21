"""
Tests for feature engineering module.
"""
import pytest
import pandas as pd
from src.data.generate_synthetic import generate_ehr_profiles, generate_wearable_timeseries
from src.features.build_features import build_features_dataset, get_feature_column_names

def test_build_features_dataset():
    ehr_df = generate_ehr_profiles(n_patients=2, seed=42)
    wearable_df = generate_wearable_timeseries(ehr_df, days=2, interval_minutes=15, seed=42)
    
    featured_df = build_features_dataset(ehr_df, wearable_df, horizon_steps=8, spike_threshold=40.0)
    assert isinstance(featured_df, pd.DataFrame)
    assert "target_spike" in featured_df.columns
    
    feature_cols, target_col = get_feature_column_names()
    assert target_col == "target_spike"
    assert len(feature_cols) > 20


def test_time_aware_features_with_gaps():
    import numpy as np
    from src.features.build_features import compute_timeseries_features_for_patient

    timestamps = pd.date_range("2026-01-01 08:00:00", periods=12, freq="15min")
    df = pd.DataFrame({
        "patient_id": ["PAT-GAP"] * 12,
        "timestamp": timestamps,
        "glucose": [110.0, 115.0, np.nan, np.nan, np.nan, np.nan, np.nan, 160.0, 165.0, 170.0, 168.0, 165.0],
        "heart_rate": [72.0] * 12,
        "hrv": [45.0] * 12,
        "steps": [10] * 12,
        "sleep_hours": [7.5] * 12,
        "meal_carbs": [0.0] * 12,
    })
    feat = compute_timeseries_features_for_patient(df, is_training=False, max_cgm_gap_minutes=45.0)
    assert "minutes_since_last_cgm" in feat.columns
    assert "cgm_missing_rate_2h" in feat.columns
    assert "unlogged_meal_suspected" in feat.columns
    # After 5 consecutive NaNs (75 min), minutes_since_last_cgm must be > 0 and finite
    assert feat["minutes_since_last_cgm"].max() >= 60.0
    assert not feat["glucose_trend_15m"].isna().any()
