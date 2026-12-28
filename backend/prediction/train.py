import json

import numpy as np
import pandas as pd
import xgboost as xgb
from sklearn.metrics import mean_absolute_error, root_mean_squared_error

from backend.config import MODELS, ROOT


def train():
    data = pd.read_csv(ROOT / "data/training.csv")
    columns = data.columns.drop(
        ["run", "test", "time", "target", "departures", "green_seconds"]
    ).tolist()
    train = data[data.test == 0]
    test = data[data.test == 1]
    assert set(train.run).isdisjoint(test.run)
    # Saturation flow from five-second, fully green, queued observations.
    saturated = train[(train.green_seconds == 5) & (train.queue >= 3)]
    discharge = saturated.departures.mean() / 5
    if not 0 < discharge <= 1:
        raise ValueError("Missing saturation observations")
    MODELS.mkdir(exist_ok=True)
    predictions = []
    for level in [10, 50, 90]:
        model = xgb.XGBRegressor(
            objective="reg:quantileerror",
            quantile_alpha=level / 100,
            n_estimators=95,
            learning_rate=0.055,
            max_depth=4,
            tree_method="hist",
            random_state=42,
            n_jobs=2,
        )
        model.fit(train[columns], train.target)
        model.save_model(MODELS / f"q{level}.ubj")
        predictions.append(model.predict(test[columns]))
    lo, mid, hi = np.sort(np.maximum(predictions, 0), axis=0)
    report = dict(
        columns=columns,
        version=xgb.__version__,
        horizon=80,
        discharge=discharge,
        train_runs=train.run.nunique(),
        test_runs=test.run.nunique(),
        mae=float(mean_absolute_error(test.target, mid)),
        rmse=float(root_mean_squared_error(test.target, mid)),
        coverage=float(((lo <= test.target) & (test.target <= hi)).mean()),
        width=float((hi - lo).mean()),
    )
    print(report)
    (MODELS / "metrics.json").write_text(json.dumps(report, indent=2))


if __name__ == "__main__":
    train()
