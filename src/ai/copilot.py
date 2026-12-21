"""
Grounded AI Clinical Twin Copilot & Natural-Language Event Parser for glucosysTwin.

Uses Google Gemini (when GEMINI_API_KEY is set) with an automatic deterministic
offline fallback so the application and test suite always function reliably.
"""

import json
import os
import re
from typing import Dict, Any, Optional
import httpx

from src.utils.logger import get_logger

logger = get_logger("AICopilot")

GEMINI_MODEL = os.getenv("GLUCOSYS_GEMINI_MODEL", "gemini-2.5-flash")

FOOD_CARB_ESTIMATES = {
    "rice": 45.0,
    "biryani": 55.0,
    "roti": 18.0,
    "chapati": 18.0,
    "naan": 35.0,
    "bread": 15.0,
    "toast": 15.0,
    "oatmeal": 30.0,
    "oats": 30.0,
    "banana": 27.0,
    "apple": 25.0,
    "pasta": 45.0,
    "pizza": 35.0,
    "burger": 35.0,
    "sandwich": 32.0,
    "idli": 18.0,
    "dosa": 28.0,
    "poha": 35.0,
    "dal": 18.0,
    "dessert": 35.0,
    "cake": 40.0,
    "soda": 38.0,
    "juice": 26.0,
    "coffee": 5.0,
    "salad": 10.0,
    "eggs": 2.0,
    "egg": 1.0,
}


def _call_gemini(prompt: str, json_mode: bool = False) -> Optional[str]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={api_key}"
    payload: Dict[str, Any] = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.2},
    }
    if json_mode:
        payload["generationConfig"]["responseMimeType"] = "application/json"

    try:
        with httpx.Client(timeout=12.0) as client:
            resp = client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            return data["candidates"][0]["content"]["parts"][0]["text"]
    except Exception as exc:
        logger.warning(f"Gemini request failed ({exc}); falling back to deterministic mode.")
        return None


def answer_twin_question(question: str, twin_context: Dict[str, Any]) -> Dict[str, Any]:
    """
    Answers a clinical/analytical question strictly grounded in the active DigitalTwin state.
    """
    vitals = twin_context.get("current_state", {}).get("current_vitals", {})
    pred = twin_context.get("prediction", {})
    explanation = twin_context.get("explanation", {})
    recs = twin_context.get("recommendations", [])
    traj_summary = twin_context.get("trajectory", {}).get("summary", {})

    top_factors = [
        f"{f.get('feature_name')}: {f.get('feature_value')} (SHAP {f.get('shap_value'):+.3f})"
        for f in explanation.get("top_features", [])[:4]
    ]
    top_rec = recs[0] if recs else {}

    grounded_facts = {
        "glucose_mgdl": vitals.get("glucose"),
        "risk_percentage": pred.get("risk_percentage"),
        "risk_level": pred.get("risk_level"),
        "top_shap_factors": top_factors,
        "top_recommendation": top_rec.get("title"),
        "projected_unmitigated_peak": traj_summary.get("projected_peak_glucose"),
        "projected_intervened_peak": traj_summary.get("intervened_peak_glucose"),
    }

    prompt = (
        "You are a clinical research assistant for Glucosys Twin (a synthetic-data research prototype, NOT medical advice). "
        "Answer the user's question concisely in 2-4 sentences using ONLY the verified telemetry and model outputs below. "
        "Never invent numbers or override safety guardrails.\n\n"
        f"Context JSON:\n{json.dumps(grounded_facts, indent=2)}\n\n"
        f"User Question: {question}"
    )

    llm_answer = _call_gemini(prompt, json_mode=False)
    if llm_answer:
        return {
            "answer": llm_answer.strip(),
            "mode": "gemini",
            "grounded_facts": grounded_facts,
            "disclaimer": "Research prototype output grounded in model state; not medical advice.",
        }

    # Deterministic grounded synthesis
    g = vitals.get("glucose", "N/A")
    risk_pct = pred.get("risk_percentage", 0.0)
    risk_lvl = pred.get("risk_level", "UNKNOWN")
    drivers_str = ", ".join(top_factors[:3]) if top_factors else "recent glucose trend and meal carbs"
    rec_title = top_rec.get("title", "Maintain routine")
    rec_summary = top_rec.get("action_summary", "")
    unmit = traj_summary.get("projected_peak_glucose")
    interv = traj_summary.get("intervened_peak_glucose")

    q_lower = question.lower()
    if any(k in q_lower for k in ("why", "driver", "factor", "cause", "shap")):
        answer = (
            f"Current glucose is {g} mg/dL with a {risk_pct}% ({risk_lvl}) 2-hour spike risk. "
            f"The primary SHAP drivers are {drivers_str}."
        )
    elif any(k in q_lower for k in ("walk", "exercise", "intervention", "reduce", "do", "help", "recommend")):
        answer = (
            f"Top recommended action: {rec_title} — {rec_summary} "
            f"Trajectory modeling projects peak glucose shifting from {unmit} mg/dL to {interv} mg/dL."
        )
    else:
        answer = (
            f"At {g} mg/dL, the 2-hour spike risk is {risk_pct}% ({risk_lvl}), driven mainly by {drivers_str}. "
            f"Recommended option: {rec_title} (projected peak {unmit} -> {interv} mg/dL)."
        )

    return {
        "answer": answer,
        "mode": "deterministic_fallback",
        "grounded_facts": grounded_facts,
        "disclaimer": "Research prototype output grounded in model state; not medical advice.",
    }


def parse_meal_and_activity(text: str) -> Dict[str, Any]:
    """
    Parses a natural-language meal and/or activity description into structured
    physiological parameters (meal_carbs, steps, meal_type) clipped to safe bounds.
    """
    prompt = (
        "Extract physiological simulation parameters from this user description. "
        "Return ONLY valid JSON with keys: meal_carbs (float, 0-400), steps (int, 0-50000), "
        "meal_type (string: Breakfast/Lunch/Dinner/Snack/Meal), and assumptions (short string).\n\n"
        f"Description: {text}"
    )

    llm_raw = _call_gemini(prompt, json_mode=True)
    if llm_raw:
        try:
            parsed = json.loads(llm_raw)
            carbs = max(0.0, min(400.0, float(parsed.get("meal_carbs", 0.0))))
            steps = max(0, min(50000, int(parsed.get("steps", 0))))
            return {
                "modifications": {"meal_carbs": round(carbs, 1), "steps": steps},
                "meal_type": str(parsed.get("meal_type", "Meal")),
                "assumptions": str(parsed.get("assumptions", "Extracted via Gemini.")),
                "mode": "gemini",
            }
        except Exception:
            pass

    # Deterministic keyword & quantity parser
    lower = text.lower()
    total_carbs = 0.0
    matched_foods = []

    # Explicit gram mention like "45g" or "45 grams"
    explicit_g = re.findall(r"(\d+(?:\.\d+)?)\s*(?:g|grams?)\b", lower)
    if explicit_g:
        total_carbs = sum(float(x) for x in explicit_g)
        matched_foods.append(f"explicit {total_carbs:.0f}g")
    else:
        for food, base_carbs in FOOD_CARB_ESTIMATES.items():
            if re.search(rf"\b{re.escape(food)}s?\b", lower):
                qty_match = re.search(rf"(\d+)\s+{re.escape(food)}s?\b", lower)
                qty = int(qty_match.group(1)) if qty_match else 1
                total_carbs += base_carbs * min(5, qty)
                matched_foods.append(f"{qty}x {food}")

    # Activity / walk minutes or explicit steps
    steps = 0
    step_match = re.search(r"(\d+)\s*steps?\b", lower)
    min_match = re.search(r"(\d+)\s*(?:min|minute|minutes)\s*(?:walk|walking|stroll|jog|run)?", lower)
    if step_match:
        steps = int(step_match.group(1))
    elif min_match:
        mins = int(min_match.group(1))
        rate = 110 if any(w in lower for w in ("brisk", "fast", "jog", "run")) else 85
        steps = mins * rate
    elif any(w in lower for w in ("walk", "walking", "stroll")):
        steps = 1200

    meal_type = "Meal"
    for mt in ("Breakfast", "Lunch", "Dinner", "Snack"):
        if mt.lower() in lower:
            meal_type = mt
            break

    total_carbs = max(0.0, min(400.0, round(total_carbs, 1)))
    steps = max(0, min(50000, int(steps)))
    assumptions = (
        f"Estimated {', '.join(matched_foods) if matched_foods else '0g carbs'} "
        f"and {steps} steps from text."
    )

    return {
        "modifications": {"meal_carbs": total_carbs, "steps": steps},
        "meal_type": meal_type,
        "assumptions": assumptions,
        "mode": "deterministic_fallback",
    }


def summarize_patient_timeline(patient_id: str, wearables_df: Any) -> Dict[str, Any]:
    """
    Generates a longitudinal pattern summary from a patient's wearable/CGM history.
    Uses Gemini when GEMINI_API_KEY is set, with a deterministic data-driven fallback.
    """
    import pandas as pd

    if wearables_df is None or len(wearables_df) == 0:
        return {
            "patient_id": patient_id,
            "bullets": ["No wearable readings available for longitudinal summary."],
            "metrics": {},
            "mode": "deterministic_fallback",
        }

    df = wearables_df.copy()
    g = pd.to_numeric(df["glucose"], errors="coerce").dropna()
    steps = pd.to_numeric(df["steps"], errors="coerce").fillna(0)
    sleep = pd.to_numeric(df["sleep_hours"], errors="coerce").fillna(7.0)
    carbs = pd.to_numeric(df["meal_carbs"], errors="coerce").fillna(0.0)

    tir_pct = round(float(((g >= 70.0) & (g <= 180.0)).mean() * 100.0), 1) if len(g) else 0.0
    mean_g = round(float(g.mean()), 1) if len(g) else 0.0
    hyper_count = int((df["glucose"] >= 160.0).sum())
    hypo_count = int((df["glucose"] < 70.0).sum())
    meal_count = int((carbs > 0).sum())
    low_sleep_hyper = int(((df["glucose"] >= 160.0) & (sleep < 6.5)).sum())
    sedentary_hyper = int(((df["glucose"] >= 160.0) & (steps < 300)).sum())

    summary_metrics = {
        "total_readings": int(len(df)),
        "mean_glucose_mgdl": mean_g,
        "time_in_range_pct": tir_pct,
        "hyperglycemia_readings": hyper_count,
        "hypoglycemia_readings": hypo_count,
        "logged_meals": meal_count,
    }

    prompt = (
        "You are a clinical research assistant. Summarize this patient's longitudinal CGM & wearable metrics "
        "into exactly 3 concise bullet points (each <= 25 words) using ONLY the verified numbers below. "
        "Return a JSON object with key 'bullets' (list of 3 strings).\n\n"
        f"Patient: {patient_id}\nMetrics: {json.dumps(summary_metrics)}\n"
        f"Low-sleep (<6.5h) hyperglycemia readings: {low_sleep_hyper}\n"
        f"Sedentary (<300 steps) hyperglycemia readings: {sedentary_hyper}"
    )

    llm_raw = _call_gemini(prompt, json_mode=True)
    if llm_raw:
        try:
            parsed = json.loads(llm_raw)
            bullets = [str(b) for b in parsed.get("bullets", [])][:3]
            if bullets:
                return {
                    "patient_id": patient_id,
                    "bullets": bullets,
                    "metrics": summary_metrics,
                    "mode": "gemini",
                }
        except Exception:
            pass

    bullets = [
        f"Time-in-Range (70–180 mg/dL) is {tir_pct}% across {len(df)} intervals (mean glucose {mean_g} mg/dL).",
        (
            f"Recorded {hyper_count} elevated readings (>=160 mg/dL), with {sedentary_hyper} occurring during sedentary intervals (<300 steps)."
            if hyper_count > 0
            else "No hyperglycemia readings (>=160 mg/dL) observed in this window."
        ),
        (
            f"{low_sleep_hyper} elevated readings coincided with short sleep (<6.5h); {hypo_count} readings fell below 70 mg/dL."
            if low_sleep_hyper > 0 or hypo_count > 0
            else f"Logged {meal_count} meals with stable overnight sleep and zero hypoglycemia (<70 mg/dL) readings."
        ),
    ]

    return {
        "patient_id": patient_id,
        "bullets": bullets,
        "metrics": summary_metrics,
        "mode": "deterministic_fallback",
    }
