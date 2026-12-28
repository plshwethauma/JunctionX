import json
import logging

from backend.config import DIRECTIONS
from backend.controllers.baselines import actuated, fixed
from backend.optimization.optimizer import optimize
from backend.simulation.collector import Collector
from backend.simulation.engine import connect
from backend.simulation.signal_executor import Signal


def decide(cfg, state, recent, model):
    t = state["time"]
    if not t or cfg.controller == "fixed":
        return dict(
            time=t,
            split=fixed(cfg.timing),
            reason="Balanced startup cycle" if not t else "Fixed cycle",
        )
    rows = state["approaches"]
    if cfg.controller == "actuated":
        return dict(
            time=t,
            split=actuated(cfg.timing, rows, recent),
            reason="Detector pressure",
            recent=recent,
        )
    if model is None or not state["forecast"]:
        return dict(
            time=t,
            split=fixed(cfg.timing),
            reason="Balanced fallback (forecast unavailable)",
        )
    try:
        result = optimize(
            cfg, rows, state["forecast"], model.report["discharge"], state["vehicles"]
        )
        return dict(
            time=t, split=[result["ns"], result["ew"]], reason="Predictive", **result
        )
    except Exception as error:
        logging.exception("Optimization failed")
        return dict(
            time=t, split=fixed(cfg.timing), reason=f"Balanced fallback ({error})"
        )


def simulate(cfg, route, folder, model, before_step):
    history, predictions, timeline = [], [], []
    decision = forecast = None
    state = {"time": 0}
    folder.mkdir(parents=True, exist_ok=True)
    with (
        connect(cfg, route) as c,
        (folder / "observations.jsonl").open("w") as log,
        (folder / "decisions.jsonl").open("w") as decisions,
    ):
        collector = Collector(c)
        signal = Signal(c, cfg.timing)
        for t in range(cfg.duration):
            command = before_step(t)
            if command is None:
                break
            if command:
                for d in command:
                    c.vehicle.add(f"{d}extra{t}", d, typeID="car", departSpeed="max")
            if t % cfg.timing.cycle == 0:
                recent = {
                    d: sum(r[d]["arrivals"] for r in history[-20:]) for d in DIRECTIONS
                }
                decision = decide(cfg, state, recent, model)
                decisions.write(json.dumps(decision) + "\n")
            state = collector.step(signal.advance(decision["split"]))
            obs = state["approaches"]
            history.append(obs)
            state["injected"] = command
            log.write(json.dumps(state) + "\n")
            if (t + 1) % 5 == 0 and model:
                try:
                    forecast = model.predict(history)
                except Exception:
                    logging.exception("Forecasting unavailable for this session")
                    forecast = model = None
            if (t + 1) % 5 == 0 and forecast:
                predictions.append(dict(time=t + 1, forecast=forecast))
                if len(predictions) > 16:
                    predictions[-17]["actual"] = {
                        d: sum(r[d]["arrivals"] for r in history[-80:])
                        for d in DIRECTIONS
                    }
            timeline.append([t + 1] + [obs[d]["queue"] for d in DIRECTIONS])
            state.update(
                metrics=collector.metrics(),
                forecast=forecast,
                decision=decision,
                timeline=timeline[-120:],
                predictions=predictions[-60:],
            )
            yield state
    (folder / "predictions.json").write_text(json.dumps(predictions))
