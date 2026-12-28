import csv
from pathlib import Path
from tempfile import TemporaryDirectory

from backend.config import DIRECTIONS, ROOT, SCENARIOS, Settings
from backend.controllers.baselines import actuated, fixed
from backend.prediction.features import features
from backend.simulation.collector import Collector
from backend.simulation.engine import connect
from backend.simulation.scenario_generator import generate
from backend.simulation.signal_executor import Signal

DATA = ROOT / "data/training.csv"


def collect(cfg, route):
    generate(cfg, route)
    history = []
    with connect(cfg, route) as conn:
        collector = Collector(conn)
        signal = Signal(conn, cfg.timing)
        for t in range(cfg.duration):
            split = fixed(cfg.timing)
            if t and t % cfg.timing.cycle == 0 and cfg.controller == "actuated":
                recent = {
                    d: sum(row[d]["arrivals"] for row in history[-20:])
                    for d in DIRECTIONS
                }
                split = actuated(cfg.timing, history[-1], recent)
            history.append(collector.step(signal.advance(split))["approaches"])
    return history


def build():
    DATA.parent.mkdir(exist_ok=True)
    with TemporaryDirectory() as tmp, DATA.open("w", newline="") as out:
        writer = None
        for i in range(5):
            for scenario in SCENARIOS:
                cfg = Settings(
                    scenario=scenario,
                    seed=101 + i,
                    duration=400,
                    controller="actuated" if i % 2 else "fixed",
                )
                history = collect(cfg, Path(tmp) / "run.rou.xml")
                print(scenario, cfg.seed, flush=True)
                for t in range(5, cfg.duration - 79, 5):
                    for d in DIRECTIONS:
                        row = dict(
                            run=f"{scenario}-{i}",
                            test=int(i == 4),
                            time=t,
                            **features(history[:t], d),
                            target=sum(r[d]["arrivals"] for r in history[t : t + 80]),
                            departures=sum(
                                r[d]["departures"] for r in history[t - 5 : t]
                            ),
                            green_seconds=sum(
                                r[d]["light"] == "G" for r in history[t - 5 : t]
                            ),
                        )
                        if writer is None:
                            writer = csv.DictWriter(out, row.keys())
                            writer.writeheader()
                        writer.writerow(row)


if __name__ == "__main__":
    build()
