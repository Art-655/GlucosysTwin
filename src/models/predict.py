"""
Inference & Prediction Helper Module for glucosysTwin.
"""

import joblib
import numpy as np
import pandas as pd
from pathlib import Path
from typing import Dict, Any, Union

from src.utils.logger import get_logger
from src.utils.config_loader import load_config

logger = get_logger("ModelPredict")


class GlucoseSpikePredictor:
    """
    Wrapper class to load saved model, preprocessor, and optional post-hoc calibrator
    to perform calibrated glucose-spike predictions.
    """

    def __init__(self, config_path: str = None):
        config = load_config(config_path)
        self.best_model_path = Path(config["paths"]["best_model_file"])
        self.preprocessor_path = Path(config["paths"]["preprocessor_file"])

        if not self.best_model_path.exists() or not self.preprocessor_path.exists():
            raise FileNotFoundError(
                f"Model or preprocessor artifact missing at {self.best_model_path}. Run training first!"
            )

        self.model = joblib.load(self.best_model_path)
        prep_data = joblib.load(self.preprocessor_path)

        self.scaler = prep_data["scaler"]
        self.feature_cols = prep_data["feature_cols"]
        self.best_model_name = prep_data["best_model_name"]
        self.calibrator = prep_data.get("calibrator", None)
        self.calibration_method = prep_data.get("calibration_method", "isotonic")
        self.optimal_threshold = float(prep_data.get("optimal_threshold", 0.5))

    def _apply_calibration(self, raw_probs: np.ndarray) -> np.ndarray:
        if self.calibrator is None:
            return np.clip(raw_probs, 0.0, 1.0)
        if self.calibration_method == "sigmoid":
            eps = 1e-6
            clipped = np.clip(raw_probs, eps, 1.0 - eps)
            logits = np.log(clipped / (1.0 - clipped)).reshape(-1, 1)
            return np.clip(self.calibrator.predict_proba(logits)[:, 1], 0.0, 1.0)
        return np.clip(self.calibrator.predict(raw_probs), 0.0, 1.0)

    def predict_proba(self, X: Union[pd.DataFrame, Dict[str, Any], np.ndarray]) -> Union[float, np.ndarray]:
        """
        Returns calibrated probability of glucose spike (0.0 to 1.0) for a single sample or array.
        """
        if isinstance(X, dict):
            X_df = pd.DataFrame([X])
        elif isinstance(X, np.ndarray):
            if X.ndim == 1:
                X_df = pd.DataFrame([X], columns=self.feature_cols)
            else:
                X_df = pd.DataFrame(X, columns=self.feature_cols)
        else:
            X_df = X.copy()

        for col in self.feature_cols:
            if col not in X_df.columns:
                X_df[col] = 0.0

        X_df = X_df[self.feature_cols]

        if self.best_model_name == "Logistic Regression":
            X_prep = self.scaler.transform(X_df)
            raw_prob = self.model.predict_proba(X_prep)[:, 1]
        else:
            raw_prob = self.model.predict_proba(X_df)[:, 1]

        cal_prob = self._apply_calibration(raw_prob)

        if len(cal_prob) == 1:
            return float(cal_prob[0])
        return cal_prob

    def predict_label(self, X: Union[pd.DataFrame, Dict[str, Any], np.ndarray]) -> Union[int, np.ndarray]:
        """
        Returns binary spike prediction using the tuned optimal_threshold.
        """
        prob = self.predict_proba(X)
        if isinstance(prob, float):
            return int(prob >= self.optimal_threshold)
        return (prob >= self.optimal_threshold).astype(int)
