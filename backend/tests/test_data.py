import csv
import json

import numpy as np

from backend.config import DIRECTIONS, MODELS, Settings
from backend.prediction.dataset_builder import DATA
from backend.prediction.inference import Forecast
from backend.simulation.scenario_generator import generate
from backend.simulation.session import simulate


def test_holdout():
    with DATA.open() as file:
        rows = list(csv.DictReader(file))
    train = {r["run"] for r in rows if r["test"] == "0"}
    test = {r["run"] for r in rows if r["test"] == "1"}
    assert len(train) == 20 and len(test) == 5 and train.isdisjoint(test)
    assert set(json.loads((MODELS / "metrics.json").read_text())["columns"]).isdisjoint(
        ["target", "run", "time", "test", "departures", "green_seconds"]
    )


def test_sumo_detectors_and_fallback(tmp_path):
    cfg = Settings(scenario="peak", duration=161)
    route = tmp_path / "demand.rou.xml"
    generate(cfg, route)
    frames = list(simulate(cfg, route, tmp_path / "live", Forecast(), lambda t: ""))
    assert len(frames) == cfg.duration
    assert any(f["vehicles"] for f in frames[:20])
    for d in DIRECTIONS:
        series = [r["approaches"][d] for r in frames]
        assert (
            sum(r["arrivals"] for r in series)
            > sum(r["departures"] for r in series)
            > 0
        )
        assert max(r["red"] for r in series) <= 70
        predicted = frames[79]["forecast"][d]
        assert 0 <= predicted["low"] <= predicted["median"] <= predicted["high"]
        assert np.isclose(predicted["width"], predicted["high"] - predicted["low"])
        assert frames[-1]["predictions"][15]["actual"][d] == sum(
            r["arrivals"] for r in series[80:160]
        )
    assert frames[80]["decision"]["reason"] == "Predictive"
    assert frames[80]["signal"]["plan"][0] == frames[80]["decision"]["ns"]
    assert all(
        f["signal"]["lights"]["N"] != "G" or f["signal"]["lights"]["E"] != "G"
        for f in frames
    )


def test_missing_forecast():
    from backend.simulation.session import decide

    frame = dict(time=80, approaches={}, forecast=None, vehicles=[])
    decision = decide(Settings(), frame, {}, None)
    assert decision["split"] == [35, 35]
    assert "fallback" in decision["reason"]
