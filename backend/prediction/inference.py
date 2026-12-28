import json

import numpy as np
from xgboost import XGBRegressor

from backend.config import DIRECTIONS, MODELS
from backend.prediction.features import features


def ordered(predictions):
    return np.sort(np.maximum(predictions, 0), axis=0)


class Forecast:
    def __init__(self):
        self.report = json.loads((MODELS / "metrics.json").read_text())
        self.models = []
        for level in [10, 50, 90]:
            model = XGBRegressor(n_jobs=1)
            model.load_model(MODELS / f"q{level}.ubj")
            self.models.append(model)

    def predict(self, history):
        values = [features(history, d) for d in DIRECTIONS]
        matrix = np.array([[r[key] for key in self.report["columns"]] for r in values])
        result = ordered([m.predict(matrix) for m in self.models])
        return {
            d: dict(low=float(a), median=float(b), high=float(c), width=float(c - a))
            for d, (a, b, c) in zip(DIRECTIONS, result.T)
        }
