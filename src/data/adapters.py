"""
Real-World & External Dataset Adapters for glucosysTwin.

Provides canonical schema validation, physiological bounds clipping,
and adapters for external CGM + smartwatch datasets (e.g., HUPA-UCM).
"""

from pathlib import Path
from typing import Dict, Any, Tuple, Optional
import numpy as np
import pandas as pd

from src.utils.logger import get_logger

logger = get_logger("DataAdapters")

CANONICAL_EHR_COLS = [
    "patient_id", "age", "sex", "bmi", "hba1c", "diabetes_status",
    "hypertension", "cholesterol", "medication", "diabetes_duration_years", "family_risk_score"
]

CANONICAL_WEARABLE_COLS = [
    "patient_id", "timestamp", "glucose", "heart_rate", "hrv", "steps",
    "sleep_hours", "activity_level", "meal_carbs", "meal_type"
]


def validate_and_clean_wearable(df: pd.DataFrame) -> pd.DataFrame:
    """
    Validates and cleans a wearable/CGM DataFrame into the canonical schema.
    - Parses timestamps and sorts chronologically per patient_id
    - Drops duplicate (patient_id, timestamp) rows
    - Nullifies/clips out-of-range physiological sensor glitches
    - Ensures all canonical wearable columns exist
    """
    out = df.copy()
    if "patient_id" not in out.columns:
        out["patient_id"] = "PAT-EXT-001"
    if "timestamp" not in out.columns:
        raise ValueError("Wearable DataFrame must include a 'timestamp' column.")

    out["timestamp"] = pd.to_datetime(out["timestamp"], errors="coerce")
    out = out.dropna(subset=["timestamp"])
    out = out.sort_values(["patient_id", "timestamp"]).drop_duplicates(
        subset=["patient_id", "timestamp"], keep="last"
    ).reset_index(drop=True)

    # Physiological sensor bounds (glitches become NaN for glucose/hr/hrv so feature eng handles gaps)
    if "glucose" in out.columns:
        g = pd.to_numeric(out["glucose"], errors="coerce")
        out["glucose"] = g.where((g >= 20.0) & (g <= 600.0), np.nan)
    else:
        out["glucose"] = np.nan

    if "heart_rate" in out.columns:
        hr = pd.to_numeric(out["heart_rate"], errors="coerce")
        out["heart_rate"] = hr.where((hr >= 30.0) & (hr <= 220.0), np.nan)
    else:
        out["heart_rate"] = 72.0

    if "hrv" in out.columns:
        hrv = pd.to_numeric(out["hrv"], errors="coerce")
        out["hrv"] = hrv.where((hrv >= 5.0) & (hrv <= 200.0), np.nan)
    else:
        out["hrv"] = 40.0

    if "steps" in out.columns:
        out["steps"] = pd.to_numeric(out["steps"], errors="coerce").fillna(0).clip(lower=0)
    else:
        out["steps"] = 0

    if "sleep_hours" in out.columns:
        out["sleep_hours"] = pd.to_numeric(out["sleep_hours"], errors="coerce").fillna(7.0).clip(0.0, 16.0)
    else:
        out["sleep_hours"] = 7.0

    if "meal_carbs" in out.columns:
        out["meal_carbs"] = pd.to_numeric(out["meal_carbs"], errors="coerce").fillna(0.0).clip(lower=0.0)
    else:
        out["meal_carbs"] = 0.0

    if "activity_level" not in out.columns:
        out["activity_level"] = np.where(
            out["steps"] >= 600, "Active",
            np.where(out["steps"] >= 150, "Light", "Sedentary")
        )

    if "meal_type" not in out.columns:
        out["meal_type"] = np.where(out["meal_carbs"] > 0, "Meal", "")

    return out[CANONICAL_WEARABLE_COLS]


class HupaUcmAdapter:
    """
    Adapter for HUPA-UCM-style multi-modal CGM + smartwatch CSV files.
    Maps external column names and resamples irregular streams onto a 15-minute grid.
    """

    COLUMN_MAP = {
        "time": "timestamp",
        "datetime": "timestamp",
        "date": "timestamp",
        "cgm": "glucose",
        "glucose_mgdl": "glucose",
        "hr": "heart_rate",
        "hrv_rmssd": "hrv",
        "carb_input": "meal_carbs",
        "carbs": "meal_carbs",
    }

    @classmethod
    def adapt_wearable(
        cls,
        raw_df: pd.DataFrame,
        patient_id: Optional[str] = None,
        resample_interval_min: int = 15,
    ) -> pd.DataFrame:
        df = raw_df.copy()
        rename_dict = {c: cls.COLUMN_MAP[c.lower()] for c in df.columns if c.lower() in cls.COLUMN_MAP and cls.COLUMN_MAP[c.lower()] not in df.columns}
        df = df.rename(columns=rename_dict)

        if patient_id is not None and "patient_id" not in df.columns:
            df["patient_id"] = patient_id

        cleaned = validate_and_clean_wearable(df)

        # Resample onto uniform 15-min grid per patient without fabricating multi-hour gaps
        freq = f"{resample_interval_min}min"
        resampled_parts = []
        for pid, grp in cleaned.groupby("patient_id"):
            g = grp.set_index("timestamp").sort_index()
            agg = pd.DataFrame({
                "glucose": g["glucose"].resample(freq).mean(),
                "heart_rate": g["heart_rate"].resample(freq).mean(),
                "hrv": g["hrv"].resample(freq).mean(),
                "steps": g["steps"].resample(freq).sum(),
                "sleep_hours": g["sleep_hours"].resample(freq).mean(),
                "meal_carbs": g["meal_carbs"].resample(freq).sum(),
            })
            agg["patient_id"] = pid
            agg = agg.reset_index()
            agg["activity_level"] = np.where(
                agg["steps"] >= 600, "Active",
                np.where(agg["steps"] >= 150, "Light", "Sedentary")
            )
            agg["meal_type"] = np.where(agg["meal_carbs"] > 0, "Meal", "")
            resampled_parts.append(agg[CANONICAL_WEARABLE_COLS])

        if not resampled_parts:
            return cleaned
        return pd.concat(resampled_parts, ignore_index=True)

    @staticmethod
    def build_default_ehr(patient_ids: list) -> pd.DataFrame:
        rows = []
        for pid in patient_ids:
            rows.append({
                "patient_id": pid,
                "age": 45,
                "sex": "M",
                "bmi": 26.5,
                "hba1c": 6.8,
                "diabetes_status": "Type 1",
                "hypertension": 0,
                "cholesterol": "Normal",
                "medication": "Insulin",
                "diabetes_duration_years": 5.0,
                "family_risk_score": 0.5,
            })
        return pd.DataFrame(rows, columns=CANONICAL_EHR_COLS)


def load_dataset_by_source(config: Dict[str, Any]) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """
    Loads EHR and wearable DataFrames according to config['data']['source'].
    """
    data_cfg = config.get("data", {})
    source = data_cfg.get("source", "synthetic")
    resample_min = int(data_cfg.get("resample_interval_min", 15))

    if source == "hupa_ucm":
        raw_dir = Path(config["paths"]["raw_dir"])
        csv_files = sorted(raw_dir.glob("*.csv")) if raw_dir.exists() else []
        if not csv_files:
            raise FileNotFoundError(
                f"data.source='hupa_ucm' selected, but no CSV files found in {raw_dir}."
            )
        wearable_parts = []
        for fpath in csv_files:
            if fpath.stem.lower() == "ehr":
                continue
            raw_df = pd.read_csv(fpath)
            wearable_parts.append(
                HupaUcmAdapter.adapt_wearable(
                    raw_df, patient_id=fpath.stem, resample_interval_min=resample_min
                )
            )
        wearable_df = pd.concat(wearable_parts, ignore_index=True)
        ehr_file = raw_dir / "ehr.csv"
        if ehr_file.exists():
            ehr_df = pd.read_csv(ehr_file)
        else:
            ehr_df = HupaUcmAdapter.build_default_ehr(sorted(wearable_df["patient_id"].unique().tolist()))
        logger.info(f"Loaded HUPA-UCM dataset: {len(ehr_df)} patients, {len(wearable_df)} wearable rows.")
        return ehr_df, wearable_df

    # Default: synthetic
    ehr_path = Path(config["paths"]["ehr_file"])
    wearable_path = Path(config["paths"]["wearable_file"])
    if not ehr_path.exists() or not wearable_path.exists():
        logger.warning("Raw synthetic files not found. Generating synthetic data first...")
        from src.data.generate_synthetic import generate_and_save_data
        generate_and_save_data()

    logger.info(f"Loading EHR from {ehr_path} and Wearable data from {wearable_path}...")
    ehr_df = pd.read_csv(ehr_path)
    wearable_df = validate_and_clean_wearable(pd.read_csv(wearable_path))
    return ehr_df, wearable_df
