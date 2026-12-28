import numpy as np
import pytest
from pydantic import ValidationError

from backend.config import DIRECTIONS, Settings, Timing
from backend.optimization.optimizer import disparity, evolve, optimize
from backend.prediction.inference import ordered
from backend.simulation.scenario_generator import generate
from backend.simulation.signal_executor import Signal


def test_routes(tmp_path):
    a, b = tmp_path / "a", tmp_path / "b"
    generate(Settings(), a)
    generate(Settings(), b)
    assert a.read_bytes() == b.read_bytes()
    generate(Settings(seed=14), b)
    assert a.read_bytes() != b.read_bytes()


def test_calculations():
    assert list(evolve(np.array([3, 0]), 1, 2)) == [2, 0]
    assert list(ordered([[4], [-1], [2]]).flatten()) == [0, 2, 4]
    assert (
        disparity(np.array([[3, 8, 10, 0]]), np.array([True, True, False, False]))[0]
        == 5
    )
    with pytest.raises(ValidationError):
        Timing(red_limit=40)


def test_safety():
    class Lights:
        def getControlledLanes(self, id):
            return "NESW"

        def setRedYellowGreenState(self, id, state):
            self.state = state

    class Junction:
        trafficlight = Lights()

    s = Signal(Junction(), Timing())
    for a in range(10, 61):
        states = []
        for _ in range(80):
            frame = s.advance([a, 70 - a])
            assert max(frame["red"].values()) <= 70
            states.append(s.tls.state)
        assert (
            states
            == ["GrGr"] * a
            + ["yryr"] * 3
            + ["rrrr"] * 2
            + ["rGrG"] * (70 - a)
            + ["ryry"] * 3
            + ["rrrr"] * 2
        )


def test_optimizer():
    rows = {d: dict(count=8, queue=6, wait=0) for d in DIRECTIONS}
    forecast = {d: dict(median=5, high=30 if d in "NS" else 5) for d in DIRECTIONS}
    plain = Settings(uncertainty=0, fairness=0, excessive=0, disparity=1000)
    baseline = optimize(plain, rows, forecast, 0.49, [])
    robust = optimize(
        plain.model_copy(update=dict(uncertainty=5)), rows, forecast, 0.49, []
    )
    assert robust["ns"] != baseline["ns"]
    assert robust["ns"] + robust["ew"] == 70
    assert len(robust["alternatives"]) == 50
    fair = optimize(Settings(disparity=0, uncertainty=5), rows, forecast, 0.49, [])
    assert fair["disparity"] <= robust["disparity"]
    assert fair["influenced"]


def test_overdue_priority():
    rows = {d: dict(count=6, queue=6, wait=0) for d in DIRECTIONS}
    forecasts = {d: dict(median=6, high=10) for d in DIRECTIONS}
    waiting = [dict(direction="E", speed=0, wait=125, lane="EJ_0") for _ in range(5)]
    cfg = Settings(disparity=1000, fairness=0, excessive=0)
    base = optimize(cfg, rows, forecasts, 0.49, waiting)
    priority = optimize(
        cfg.model_copy(update={"excessive": 50}), rows, forecasts, 0.49, waiting
    )
    assert priority["overdue"] == 5
    assert priority["ew"] > base["ew"]
    assert priority["overdue_delay"] < base["overdue_delay"]
