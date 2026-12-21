"""
Tests for synthetic data generation module.
"""
import pytest
import pandas as pd
from src.data.generate_synthetic import generate_ehr_profiles, generate_wearable_timeseries

def test_generate_ehr_profiles():
    n_patients = 10
    df = generate_ehr_profiles(n_patients=n_patients, seed=42)
    assert isinstance(df, pd.DataFrame)
    assert len(df) == n_patients
    expected_cols = [
        "patient_id", "age", "sex", "bmi", "hba1c", "diabetes_status",
        "hypertension", "cholesterol", "medication", "diabetes_duration_years", "family_risk_score"
    ]
    for col in expected_cols:
        assert col in df.columns

def test_generate_wearable_timeseries():
    ehr_df = generate_ehr_profiles(n_patients=2, seed=42)
    wearable_df = generate_wearable_timeseries(ehr_df, days=1, interval_minutes=15, seed=42)
    assert isinstance(wearable_df, pd.DataFrame)
    # 1 day = 96 readings per patient -> 2 * 96 = 192
    assert len(wearable_df) == 192
    expected_cols = [
        "patient_id", "timestamp", "glucose", "heart_rate", "hrv", "steps",
        "sleep_hours", "activity_level", "meal_carbs", "meal_type"
    ]
    for col in expected_cols:
        assert col in wearable_df.columns


def test_hupa_ucm_adapter_handles_messy_inputs():
    from src.data.adapters import HupaUcmAdapter, CANONICAL_WEARABLE_COLS

    messy_df = pd.DataFrame({
        "time": ["2026-02-01 08:00:00", "2026-02-01 08:05:00", "2026-02-01 08:30:00", "2026-02-01 08:30:00"],
        "glucose": [125.0, 9999.0, 145.0, 148.0],  # 9999.0 is out-of-range glitch; duplicate 08:30
        "hr": [74.0, 76.0, 82.0, 84.0],
        "steps": [50, 120, 400, 100],
        "carb_input": [0.0, 45.0, 0.0, 0.0],
    })
    adapted = HupaUcmAdapter.adapt_wearable(messy_df, patient_id="HUPA-01", resample_interval_min=15)
    for col in CANONICAL_WEARABLE_COLS:
        assert col in adapted.columns
    assert (adapted["patient_id"] == "HUPA-01").all()
    assert adapted["glucose"].dropna().between(20.0, 600.0).all()
