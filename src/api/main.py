"""
FastAPI REST API Backend for glucosysTwin React Frontend.
"""

import os
import sys
from pathlib import Path

# Add project root directory to python path
project_root = Path(__file__).resolve().parent.parent.parent
if str(project_root) not in sys.path:
    sys.path.insert(0, str(project_root))

import math
import json
import numpy as np
import pandas as pd
from contextlib import asynccontextmanager
from typing import Dict, Any, Optional
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, field_validator

from src.utils.config_loader import load_config
from src.utils.logger import get_logger
from src.models.predict import GlucoseSpikePredictor
from src.explainability.explainer import GlucoExplainer
from src.twin.digital_twin import DigitalTwin
from src.twin.recommender import record_intervention_feedback
from src.ai.copilot import answer_twin_question, parse_meal_and_activity, summarize_patient_timeline

logger = get_logger("API")

PHYSIOLOGICAL_BOUNDS = {
    "glucose": (20.0, 600.0),
    "heart_rate": (30.0, 220.0),
    "hrv": (5.0, 200.0),
    "steps": (0.0, 50000.0),
    "sleep_hours": (0.0, 16.0),
    "meal_carbs": (0.0, 400.0),
}

# Global caches for dataset, pre-indexed lookups, models, and manifest
EHR_DF = None
WEARABLE_DF = None
EHR_BY_ID: Dict[str, Dict[str, Any]] = {}
WEARABLES_BY_ID: Dict[str, pd.DataFrame] = {}
METRICS_DATA = None
MANIFEST_DATA = None
PREDICTOR = None
EXPLAINER = None


def clean_for_json(data):
    """Recursively cleans objects, replacing NaN/inf with None and converting numpy types."""
    if isinstance(data, dict):
        return {k: clean_for_json(v) for k, v in data.items()}
    elif isinstance(data, list):
        return [clean_for_json(v) for v in data]
    elif isinstance(data, (np.floating, float)):
        if np.isnan(data) or math.isnan(data) or np.isinf(data) or math.isinf(data):
            return None
        return float(data)
    elif isinstance(data, (np.integer, int)):
        return int(data)
    elif isinstance(data, np.ndarray):
        return clean_for_json(data.tolist())
    elif isinstance(data, (np.bool_, bool)):
        return bool(data)
    elif pd.isna(data):
        return None
    return data


def load_runtime_artifacts() -> None:
    """
    Loads prebuilt data and trained model artifacts. Fails fast unless
    GLUCOSYS_AUTO_BOOTSTRAP=true is set explicitly.
    """
    global EHR_DF, WEARABLE_DF, EHR_BY_ID, WEARABLES_BY_ID, METRICS_DATA, MANIFEST_DATA, PREDICTOR, EXPLAINER
    config = load_config()
    ehr_path = Path(config["paths"]["ehr_file"])
    wearable_path = Path(config["paths"]["wearable_file"])
    metrics_path = Path(config["paths"]["metrics_file"])
    manifest_path = Path(config["paths"].get("model_manifest_file", "models/model_manifest.json"))
    best_model_path = Path(config["paths"]["best_model_file"])

    auto_bootstrap = os.getenv("GLUCOSYS_AUTO_BOOTSTRAP", "false").lower() == "true"
    if not ehr_path.exists() or not wearable_path.exists():
        if auto_bootstrap:
            from src.data.generate_synthetic import generate_and_save_data
            from src.data.process import process_and_save_data
            generate_and_save_data()
            process_and_save_data()
        else:
            raise RuntimeError(
                f"Data artifacts missing ({ehr_path}, {wearable_path}). "
                "Run 'python -m src.data.process' first or set GLUCOSYS_AUTO_BOOTSTRAP=true."
            )

    if not best_model_path.exists() or not metrics_path.exists():
        if auto_bootstrap:
            from src.models.train import train_and_evaluate_models
            train_and_evaluate_models()
        else:
            raise RuntimeError(
                f"Model artifacts missing ({best_model_path}, {metrics_path}). "
                "Run 'python -m src.models.train' first or set GLUCOSYS_AUTO_BOOTSTRAP=true."
            )

    EHR_DF = pd.read_csv(ehr_path)
    WEARABLE_DF = pd.read_csv(wearable_path)
    WEARABLE_DF["timestamp"] = pd.to_datetime(WEARABLE_DF["timestamp"])

    EHR_BY_ID = {
        str(row["patient_id"]): row.to_dict()
        for _, row in EHR_DF.iterrows()
    }
    WEARABLES_BY_ID = {
        str(pid): grp.sort_values("timestamp").reset_index(drop=True)
        for pid, grp in WEARABLE_DF.groupby("patient_id")
    }

    with open(metrics_path, "r", encoding="utf-8") as f:
        METRICS_DATA = json.load(f)

    if manifest_path.exists():
        with open(manifest_path, "r", encoding="utf-8") as f:
            MANIFEST_DATA = json.load(f)

    PREDICTOR = GlucoseSpikePredictor()
    EXPLAINER = GlucoExplainer(PREDICTOR)


@asynccontextmanager
async def lifespan(app: FastAPI):
    load_runtime_artifacts()
    yield


app = FastAPI(
    title="Glucosys Twin REST API",
    description="FastAPI Backend for Glucosys Twin Healthcare Digital Twin",
    version="1.0.0",
    lifespan=lifespan,
)

# Enable CORS for React Frontend (vite default port 5173 / localhost)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SimulationRequest(BaseModel):
    patient_id: str
    stream_index: Optional[int] = None
    modifications: Dict[str, Any]

    @field_validator("modifications")
    @classmethod
    def validate_modifications(cls, mods: Dict[str, Any]) -> Dict[str, Any]:
        for key, val in mods.items():
            if key in PHYSIOLOGICAL_BOUNDS:
                try:
                    num = float(val)
                except (TypeError, ValueError) as exc:
                    raise ValueError(f"Modification '{key}' must be numeric.") from exc
                low, high = PHYSIOLOGICAL_BOUNDS[key]
                if not (low <= num <= high):
                    raise ValueError(
                        f"Modification '{key}'={num} outside physiological bounds [{low}, {high}]."
                    )
        return mods


class DriftCheckRequest(BaseModel):
    features: Dict[str, float]
    z_threshold: float = 3.0


class AIAskRequest(BaseModel):
    patient_id: str
    stream_index: Optional[int] = None
    question: str


class AIParseEventRequest(BaseModel):
    text: str


class InterventionFeedbackRequest(BaseModel):
    rec_id: str
    accepted: bool
    stream_index: Optional[int] = None


def _build_twin_for_patient(patient_id: str, stream_index: Optional[int] = None) -> DigitalTwin:
    if EHR_DF is None or WEARABLE_DF is None:
        raise HTTPException(status_code=503, detail="Runtime artifacts not loaded")

    p_ehr = EHR_BY_ID.get(patient_id)
    if p_ehr is None:
        raise HTTPException(status_code=404, detail="Patient profile not found")

    p_wearables = WEARABLES_BY_ID.get(patient_id)
    if p_wearables is None or p_wearables.empty:
        raise HTTPException(status_code=404, detail="Patient wearable data not found")

    if stream_index is not None and stream_index > 0:
        p_wearables = p_wearables.iloc[:stream_index]

    return DigitalTwin(
        patient_id=patient_id,
        ehr_profile=p_ehr,
        state_history=p_wearables,
        predictor=PREDICTOR,
        explainer=EXPLAINER,
    )


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "service": "glucosysTwin API",
        "version": "1.0.0",
        "model_loaded": PREDICTOR is not None,
    }


@app.get("/api/patients")
def get_patients():
    if EHR_DF is None:
        raise HTTPException(status_code=500, detail="Data not loaded")
    patients = []
    for _, row in EHR_DF.iterrows():
        p_wearables = WEARABLE_DF[WEARABLE_DF["patient_id"] == row["patient_id"]]
        med = None if pd.isna(row.get("medication")) else str(row["medication"])
        patients.append({
            "patient_id": str(row["patient_id"]),
            "age": int(row["age"]),
            "sex": str(row["sex"]),
            "bmi": float(row["bmi"]),
            "hba1c": float(row["hba1c"]),
            "diabetes_status": str(row["diabetes_status"]),
            "medication": med,
            "total_sensor_readings": len(p_wearables),
        })
    return clean_for_json(patients)


@app.get("/api/patients/{patient_id}/ehr")
def get_patient_ehr(patient_id: str):
    p_ehr = EHR_BY_ID.get(patient_id)
    if p_ehr is None:
        raise HTTPException(status_code=404, detail="Patient not found")
    return clean_for_json(p_ehr)


@app.get("/api/patients/{patient_id}/wearables")
def get_patient_wearables(patient_id: str, stream_index: Optional[int] = Query(None)):
    p_df = WEARABLES_BY_ID.get(patient_id)
    if p_df is None or p_df.empty:
        raise HTTPException(status_code=404, detail="Wearable data not found")

    if stream_index is not None and stream_index > 0:
        p_df = p_df.iloc[:stream_index]

    records = [
        {
            "timestamp": str(row["timestamp"]),
            "glucose": float(row["glucose"]),
            "heart_rate": float(row["heart_rate"]),
            "hrv": float(row["hrv"]),
            "steps": int(row["steps"]),
            "sleep_hours": float(row["sleep_hours"]),
            "activity_level": None if pd.isna(row.get("activity_level")) else str(row["activity_level"]),
            "meal_carbs": float(row["meal_carbs"]),
            "meal_type": None if pd.isna(row.get("meal_type")) else str(row["meal_type"]),
        }
        for row in p_df.to_dict(orient="records")
    ]
    return clean_for_json(records)


@app.get("/api/patients/{patient_id}/twin")
def get_patient_twin(patient_id: str, stream_index: Optional[int] = Query(None)):
    twin = _build_twin_for_patient(patient_id, stream_index)
    current_state = twin.get_current_state()
    prediction = twin.predict()
    explanation = twin.explain_prediction()
    recommendations = twin.recommend_interventions()
    trajectory = twin.forecast_trajectory()

    logger.info(
        f"Prediction served | patient={patient_id} risk={prediction['risk_percentage']}% level={prediction['risk_level']}"
    )
    return clean_for_json({
        "current_state": current_state,
        "prediction": prediction,
        "explanation": explanation,
        "recommendations": recommendations,
        "trajectory": trajectory,
    })


@app.get("/api/patients/{patient_id}/recommendations")
def get_patient_recommendations(patient_id: str, stream_index: Optional[int] = Query(None)):
    twin = _build_twin_for_patient(patient_id, stream_index)
    return clean_for_json(twin.recommend_interventions())


@app.get("/api/patients/{patient_id}/trajectory")
def get_patient_trajectory(
    patient_id: str,
    stream_index: Optional[int] = Query(None),
    intervene_steps: Optional[int] = Query(None),
    intervene_carbs: Optional[float] = Query(None),
):
    twin = _build_twin_for_patient(patient_id, stream_index)
    interventions = None
    if intervene_steps is not None or intervene_carbs is not None:
        interventions = {}
        if intervene_steps is not None:
            interventions["steps"] = intervene_steps
        if intervene_carbs is not None:
            interventions["meal_carbs"] = intervene_carbs

    return clean_for_json(twin.forecast_trajectory(interventions))


@app.post("/api/twin/simulate")
def simulate_twin_scenario(req: SimulationRequest):
    twin = _build_twin_for_patient(req.patient_id, req.stream_index)
    sim_res = twin.simulate(req.modifications)
    logger.info(
        f"Simulation served | patient={req.patient_id} sim_risk={sim_res['simulated_risk']}%"
    )
    return clean_for_json(sim_res)


@app.get("/api/models/metrics")
def get_model_metrics():
    if METRICS_DATA is None:
        raise HTTPException(status_code=404, detail="Metrics not available")
    return clean_for_json(METRICS_DATA)


@app.get("/api/models/manifest")
def get_model_manifest():
    if MANIFEST_DATA is None:
        raise HTTPException(status_code=404, detail="Model manifest not available")
    return clean_for_json(MANIFEST_DATA)


@app.post("/api/models/drift-check")
def check_feature_drift(req: DriftCheckRequest):
    if MANIFEST_DATA is None or "training_stats" not in MANIFEST_DATA:
        raise HTTPException(status_code=404, detail="Training statistics not available in manifest")

    stats = MANIFEST_DATA["training_stats"]
    drifted_features = []
    checked_count = 0

    for feat, val in req.features.items():
        if feat in stats:
            checked_count += 1
            mean = float(stats[feat]["mean"])
            std = float(max(1e-6, stats[feat]["std"]))
            z_score = abs(float(val) - mean) / std
            if z_score >= req.z_threshold:
                drifted_features.append({
                    "feature": feat,
                    "value": float(val),
                    "train_mean": mean,
                    "train_std": std,
                    "z_score": round(z_score, 2),
                })

    return {
        "drift_detected": len(drifted_features) > 0,
        "checked_features": checked_count,
        "z_threshold": req.z_threshold,
        "drifted_features": drifted_features,
    }


@app.post("/api/ai/ask")
def ask_ai_copilot(req: AIAskRequest):
    twin = _build_twin_for_patient(req.patient_id, req.stream_index)
    twin_context = {
        "current_state": twin.get_current_state(),
        "prediction": twin.predict(),
        "explanation": twin.explain_prediction(),
        "recommendations": twin.recommend_interventions(),
        "trajectory": twin.forecast_trajectory(),
    }
    return clean_for_json(answer_twin_question(req.question, twin_context))


@app.post("/api/ai/parse-event")
def parse_ai_event(req: AIParseEventRequest):
    return clean_for_json(parse_meal_and_activity(req.text))


@app.get("/api/patients/{patient_id}/timeline-summary")
def get_patient_timeline_summary(patient_id: str, stream_index: Optional[int] = Query(None)):
    p_df = WEARABLES_BY_ID.get(patient_id)
    if p_df is None or p_df.empty:
        raise HTTPException(status_code=404, detail="Wearable data not found")
    if stream_index is not None and stream_index > 0:
        p_df = p_df.iloc[:stream_index]
    return clean_for_json(summarize_patient_timeline(patient_id, p_df))


@app.post("/api/patients/{patient_id}/recommendations/feedback")
def submit_intervention_feedback(patient_id: str, req: InterventionFeedbackRequest):
    multipliers = record_intervention_feedback(patient_id, req.rec_id, req.accepted)
    twin = _build_twin_for_patient(patient_id, req.stream_index)
    return clean_for_json({
        "multipliers": multipliers,
        "recommendations": twin.recommend_interventions(),
    })


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("src.api.main:app", host="0.0.0.0", port=8000, reload=True)
