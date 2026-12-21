"""
Feature Engineering Module for glucosysTwin.

Combines static EHR data and dynamic wearable sensor time-series to construct
predictive features without data leakage, resilient to irregular timestamps and CGM gaps.
"""

import numpy as np
import pandas as pd
from typing import Tuple, List

from src.utils.logger import get_logger

logger = get_logger("FeatureEngineering")


def compute_timeseries_features_for_patient(
    df_patient: pd.DataFrame,
    horizon_steps: int = 8,
    spike_threshold: float = 40.0,
    is_training: bool = True,
    max_cgm_gap_minutes: float = 45.0,
) -> pd.DataFrame:
    """
    Computes time-aware lag, trend, rolling statistics, missingness indicators,
    and future spike target for a single patient's wearable data sorted chronologically.

    Uses timestamp-indexed rolling windows ('1h', '2h', '4h') so irregular sampling
    or dropped packets do not distort lookback durations.
    """
    df = df_patient.copy()
    df["timestamp"] = pd.to_datetime(df["timestamp"])
    df = df.sort_values("timestamp").reset_index(drop=True)

    # 0. Track raw CGM missingness and staleness before bounded forward-fill
    raw_glucose = pd.to_numeric(df["glucose"], errors="coerce")
    is_missing_cgm = raw_glucose.isna().astype(float)

    minutes_since_last = []
    last_valid_ts = None
    for ts, missing in zip(df["timestamp"], is_missing_cgm):
        if missing == 0.0:
            last_valid_ts = ts
            minutes_since_last.append(0.0)
        elif last_valid_ts is None:
            minutes_since_last.append(240.0)
        else:
            diff_m = (ts - last_valid_ts).total_seconds() / 60.0
            minutes_since_last.append(min(240.0, max(0.0, diff_m)))
    df["minutes_since_last_cgm"] = minutes_since_last

    # Time-based missing rate over trailing 2 hours
    missing_series = pd.Series(is_missing_cgm.values, index=df["timestamp"])
    df["cgm_missing_rate_2h"] = missing_series.rolling("2h", min_periods=1).mean().to_numpy()

    # Bounded forward-fill for glucose/hr/hrv (up to max_cgm_gap_minutes)
    max_ffill_steps = max(1, int(round(max_cgm_gap_minutes / 15.0)))
    df["glucose"] = raw_glucose.ffill(limit=max_ffill_steps).bfill(limit=1)
    df["heart_rate"] = pd.to_numeric(df["heart_rate"], errors="coerce").ffill(limit=max_ffill_steps).bfill().fillna(72.0)
    df["hrv"] = pd.to_numeric(df["hrv"], errors="coerce").ffill(limit=max_ffill_steps).bfill().fillna(40.0)
    df["steps"] = pd.to_numeric(df["steps"], errors="coerce").fillna(0.0)
    df["sleep_hours"] = pd.to_numeric(df["sleep_hours"], errors="coerce").ffill().fillna(7.0)
    df["meal_carbs"] = pd.to_numeric(df["meal_carbs"], errors="coerce").fillna(0.0)

    # 1. Target creation (Future horizon check)
    future_max_glucose = (
        df["glucose"]
        .iloc[::-1]
        .rolling(window=horizon_steps, min_periods=1)
        .max()
        .iloc[::-1]
        .shift(-1)
    )
    df["target_max_future_glucose"] = future_max_glucose.fillna(df["glucose"])
    df["glucose_diff_future"] = (df["target_max_future_glucose"] - df["glucose"]).fillna(0.0)
    df["target_spike"] = (df["glucose_diff_future"] >= spike_threshold).astype(int)

    # 2. Gap-normalized Glucose Trends & Time-Aware Rolling Statistics
    g = df["glucose"]
    dt_mins = df["timestamp"].diff().dt.total_seconds().div(60.0).fillna(15.0).clip(lower=1.0)
    raw_diff_15m = g.diff(1).fillna(0.0)
    # Scale to 15-min rate; zero out across large gaps (> max_cgm_gap_minutes)
    df["glucose_trend_15m"] = np.where(
        dt_mins <= max_cgm_gap_minutes,
        raw_diff_15m / (dt_mins / 15.0),
        0.0,
    )
    df["glucose_trend_30m"] = ((g - g.shift(2)).fillna(0.0) / 2.0)
    df["glucose_trend_60m"] = ((g - g.shift(4)).fillna(0.0) / 4.0)

    g_ts = pd.Series(g.values, index=df["timestamp"])
    df["glucose_mean_1h"] = g_ts.rolling("1h", min_periods=1).mean().fillna(g).to_numpy()
    df["glucose_mean_2h"] = g_ts.rolling("2h", min_periods=1).mean().fillna(g).to_numpy()
    df["glucose_mean_4h"] = g_ts.rolling("4h", min_periods=1).mean().fillna(g).to_numpy()

    df["glucose_std_2h"] = g_ts.rolling("2h", min_periods=1).std().fillna(0.0).to_numpy()
    df["glucose_std_4h"] = g_ts.rolling("4h", min_periods=1).std().fillna(0.0).to_numpy()
    df["glucose_min_2h"] = g_ts.rolling("2h", min_periods=1).min().fillna(g).to_numpy()
    df["glucose_max_2h"] = g_ts.rolling("2h", min_periods=1).max().fillna(g).to_numpy()

    # 3. Heart Rate & HRV Features (time-aware)
    hr_ts = pd.Series(df["heart_rate"].values, index=df["timestamp"])
    df["heart_rate_mean_1h"] = hr_ts.rolling("1h", min_periods=1).mean().fillna(df["heart_rate"]).to_numpy()
    df["heart_rate_trend_30m"] = (df["heart_rate"] - df["heart_rate"].shift(2)).fillna(0.0)

    hrv_ts = pd.Series(df["hrv"].values, index=df["timestamp"])
    df["hrv_mean_1h"] = hrv_ts.rolling("1h", min_periods=1).mean().fillna(df["hrv"]).to_numpy()
    df["hrv_change_1h"] = (df["hrv"] - df["hrv"].shift(4)).fillna(0.0)

    # 4. Activity & Sleep Features (time-aware)
    steps_ts = pd.Series(df["steps"].values, index=df["timestamp"])
    df["recent_steps_1h"] = steps_ts.rolling("1h", min_periods=1).sum().fillna(0.0).to_numpy()
    df["recent_steps_2h"] = steps_ts.rolling("2h", min_periods=1).sum().fillna(0.0).to_numpy()
    df["sleep_deficit"] = (8.0 - df["sleep_hours"]).clip(lower=0.0).fillna(0.0)

    # 5. Carbohydrate, Meal & Unlogged Meal Features (time-aware)
    carbs_ts = pd.Series(df["meal_carbs"].values, index=df["timestamp"])
    df["meal_carbs_last_30m"] = carbs_ts.rolling("30min", min_periods=1).sum().fillna(0.0).to_numpy()
    df["meal_carbs_last_1h"] = carbs_ts.rolling("1h", min_periods=1).sum().fillna(0.0).to_numpy()
    df["meal_carbs_last_2h"] = carbs_ts.rolling("2h", min_periods=1).sum().fillna(0.0).to_numpy()

    df["unlogged_meal_suspected"] = (
        (df["glucose_trend_30m"] >= 15.0) & (df["meal_carbs_last_1h"] == 0.0)
    ).astype(int)

    time_since_meal = []
    last_meal_ts = None
    for ts, carb in zip(df["timestamp"], df["meal_carbs"]):
        if carb > 0:
            last_meal_ts = ts
        if last_meal_ts is None:
            time_since_meal.append(240.0)
        else:
            diff_mins = (ts - last_meal_ts).total_seconds() / 60.0
            time_since_meal.append(min(240.0, diff_mins))
    df["time_since_last_meal"] = time_since_meal

    # Drop rows with unrecoverable NaN glucose (beyond max gap) during training
    if is_training:
        df = df.dropna(subset=["glucose"]).reset_index(drop=True)
        if len(df) > horizon_steps:
            df = df.iloc[:-horizon_steps].copy()

    return df


def build_features_dataset(
    ehr_df: pd.DataFrame,
    wearable_df: pd.DataFrame,
    horizon_steps: int = 8,
    spike_threshold: float = 40.0,
) -> pd.DataFrame:
    """
    Merges static EHR data with dynamic wearable time-series features.
    """
    wearable_df = wearable_df.copy()
    wearable_df["timestamp"] = pd.to_datetime(wearable_df["timestamp"])

    patient_feature_dfs = []
    for _, p_group in wearable_df.groupby("patient_id"):
        p_featured = compute_timeseries_features_for_patient(
            p_group, horizon_steps=horizon_steps, spike_threshold=spike_threshold, is_training=True
        )
        patient_feature_dfs.append(p_featured)

    all_wearable_featured = pd.concat(patient_feature_dfs, ignore_index=True)
    full_df = pd.merge(all_wearable_featured, ehr_df, on="patient_id", how="left")
    target_col = full_df["target_spike"]

    logger.info(f"Feature dataset built. Total samples: {len(full_df)}, Spike class balance: {target_col.mean():.2%}")
    return full_df


def get_feature_column_names() -> Tuple[List[str], str]:
    """
    Returns the list of feature column names used for ML modeling and the target column name.
    """
    feature_cols = [
        # Current vitals
        "glucose", "heart_rate", "hrv", "steps", "sleep_hours", "meal_carbs",
        # Trends & Rolling vitals
        "glucose_trend_15m", "glucose_trend_30m", "glucose_trend_60m",
        "glucose_mean_1h", "glucose_mean_2h", "glucose_mean_4h",
        "glucose_std_2h", "glucose_std_4h", "glucose_min_2h", "glucose_max_2h",
        "heart_rate_mean_1h", "heart_rate_trend_30m",
        "hrv_mean_1h", "hrv_change_1h",
        # Sensor messiness & resilience
        "minutes_since_last_cgm", "cgm_missing_rate_2h", "unlogged_meal_suspected",
        # Activity & Sleep
        "recent_steps_1h", "recent_steps_2h", "sleep_deficit",
        # Carbs & Meals
        "meal_carbs_last_30m", "meal_carbs_last_1h", "meal_carbs_last_2h", "time_since_last_meal",
        # Static EHR
        "age", "bmi", "hba1c", "hypertension", "diabetes_duration_years", "family_risk_score",
        # Encoded categoricals
        "sex_M", "diabetes_status_Pre-Diabetes", "diabetes_status_Type 1", "diabetes_status_Type 2",
        "cholesterol_High", "medication_Metformin", "medication_Metformin+DPP4",
        "medication_Insulin", "medication_Insulin+Metformin"
    ]
    target_col = "target_spike"
    return feature_cols, target_col
