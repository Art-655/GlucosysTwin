"""
Tests for Grounded AI Twin Copilot and Natural-Language Event Parser.
"""
import pytest
from src.ai.copilot import answer_twin_question, parse_meal_and_activity
from src.api.main import (
    load_runtime_artifacts,
    ask_ai_copilot,
    parse_ai_event,
    get_patient_timeline_summary,
    submit_intervention_feedback,
    AIAskRequest,
    AIParseEventRequest,
    InterventionFeedbackRequest,
    get_patients,
)


@pytest.fixture(scope="module", autouse=True)
def _init_runtime():
    load_runtime_artifacts()


def test_parse_meal_and_activity_deterministic():
    res = parse_meal_and_activity("2 rotis with dal and a 15 min brisk walk")
    mods = res["modifications"]
    assert 0.0 <= mods["meal_carbs"] <= 400.0
    assert 0 <= mods["steps"] <= 50000
    assert mods["meal_carbs"] >= 50.0  # 2x roti (36g) + dal (18g)
    assert mods["steps"] >= 1500


def test_answer_twin_question_grounded():
    pid = get_patients()[0]["patient_id"]
    res = ask_ai_copilot(AIAskRequest(patient_id=pid, stream_index=32, question="Why is the spike risk at this level?"))
    assert "answer" in res
    assert "grounded_facts" in res
    assert "disclaimer" in res
    assert res["mode"] in ("gemini", "deterministic_fallback")


def test_parse_ai_event_handler():
    res = parse_ai_event(AIParseEventRequest(text="oatmeal and banana with 10 min walk"))
    assert res["modifications"]["meal_carbs"] > 0
    assert res["modifications"]["steps"] > 0


def test_timeline_summary_and_adaptive_feedback():
    pid = get_patients()[0]["patient_id"]
    summary = get_patient_timeline_summary(pid, stream_index=64)
    assert len(summary["bullets"]) == 3
    assert "time_in_range_pct" in summary["metrics"]

    fb = submit_intervention_feedback(
        pid,
        InterventionFeedbackRequest(rec_id="rec_activity_moderate", accepted=True, stream_index=32),
    )
    assert fb["multipliers"]["rec_activity_moderate"] > 1.0
    assert isinstance(fb["recommendations"], list)
