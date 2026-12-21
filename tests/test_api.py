"""
Integration tests for FastAPI REST API handlers, Pydantic validation, and drift checks.
"""
import pytest
from pydantic import ValidationError

from src.api.main import (
    load_runtime_artifacts,
    health_check,
    get_patients,
    get_model_metrics,
    get_model_manifest,
    simulate_twin_scenario,
    check_feature_drift,
    SimulationRequest,
    DriftCheckRequest,
)


@pytest.fixture(scope="module", autouse=True)
def _init_runtime():
    load_runtime_artifacts()


def test_api_health_and_patients():
    body = health_check()
    assert body["status"] == "ok"
    assert body["model_loaded"] is True

    patients = get_patients()
    assert len(patients) > 0
    assert "patient_id" in patients[0]


def test_api_metrics_and_manifest():
    metrics = get_model_metrics()
    assert "XGBoost" in metrics

    manifest = get_model_manifest()
    assert "dataset_sha256" in manifest
    assert "training_stats" in manifest
    assert manifest["champion_model"] in ("XGBoost", "Random Forest", "Logistic Regression")


def test_api_simulate_and_validation():
    req = SimulationRequest(
        patient_id="PAT-001",
        stream_index=32,
        modifications={"steps": 1200, "meal_carbs": 30.0},
    )
    res = simulate_twin_scenario(req)
    assert "simulated_risk" in res

    with pytest.raises(ValidationError):
        SimulationRequest(
            patient_id="PAT-001",
            stream_index=32,
            modifications={"glucose": 5000.0},
        )


def test_api_drift_check():
    normal_res = check_feature_drift(DriftCheckRequest(features={"glucose": 115.0}))
    assert normal_res["drift_detected"] is False

    drift_res = check_feature_drift(DriftCheckRequest(features={"glucose": 550.0}))
    assert drift_res["drift_detected"] is True
    assert len(drift_res["drifted_features"]) == 1
