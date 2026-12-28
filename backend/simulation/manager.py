import logging
import threading
import time
from uuid import uuid4

from fastapi import HTTPException

from backend.config import CONTROLLERS, RESULTS, binary
from backend.database import store
from backend.prediction.inference import Forecast
from backend.simulation.scenario_generator import generate
from backend.simulation.session import simulate


class Manager:
    def __init__(self):
        self.lock = threading.RLock()
        self.worker = None
        self.state = dict(status="idle", time=0)
        self.job = {}
        self.model = None

    def load(self):
        store.initialize()
        try:
            self.model = None
            self.model = Forecast()
        except Exception:
            logging.exception("Train models using python -m backend.prediction.train")

    def start(self, cfg, compare=False):
        with self.lock:
            if self.worker and self.worker.is_alive():
                raise HTTPException(409, "A SUMO session is already active")
            if not binary("sumo-gui" if cfg.gui else "sumo"):
                raise HTTPException(
                    503, "SUMO executable missing. Install eclipse-sumo."
                )
            if (compare or cfg.controller == "predictive") and not self.model:
                raise HTTPException(503, "Train the forecasting models and restart.")
            key = uuid4().hex
            self.speed = cfg.speed
            self.end = threading.Event()
            self.surge = None
            self.events = []
            self.compare = compare
            if compare:
                self.job = dict(
                    id=key, status="running", results=[], config=cfg.model_dump()
                )
            else:
                self.state = dict(
                    id=key,
                    status="starting",
                    time=0,
                    config=cfg.model_dump(),
                    speed=cfg.speed,
                )
            self.worker = threading.Thread(
                target=self.run, args=(key, cfg), daemon=True
            )
            self.worker.start()
            return {"id": key}

    def control(self, action, value=None):
        with self.lock:
            status = self.state["status"]
            if self.compare or status not in ("starting", "running", "paused"):
                raise HTTPException(409, "No active live session")
            if action == "surge":
                self.surge_start = self.state["time"]
                value = (value[0], self.surge_start + value[1])
                self.surge = value
                self.events.append(
                    dict(time=self.state["time"], axis=value[0], until=value[1])
                )
            elif action == "speed":
                self.speed = value
            elif action == "stop":
                self.end.set()
                status = "stopping"
            elif action == "pause" and status == "running":
                status = "paused"
            elif action == "resume" and status == "paused":
                status = "running"
            else:
                raise HTTPException(409, "Invalid simulation transition")
            self.state = dict(
                self.state, status=status, speed=self.speed, surge=self.surge
            )
            return {"status": status}

    def step(self, t):
        if self.compare:
            return None if self.end.is_set() else ""
        start = time.monotonic()
        while not self.end.is_set():
            with self.lock:
                if self.state["status"] != "paused" and (
                    not t or time.monotonic() - start >= 1 / self.speed
                ):
                    if self.surge:
                        axis, until = self.surge
                        if t >= until:
                            self.surge = None
                        elif (t - self.surge_start) % 3 == 0:
                            return axis
                    return ""
            self.end.wait(0.005)
        return None

    def run(self, key, cfg):
        folder = RESULTS / key
        route = folder / "schedule.rou.xml"
        try:
            generate(cfg, route)
            for name in CONTROLLERS if self.compare else [cfg.controller]:
                settings = cfg.model_copy(update={"controller": name})
                frame = None
                for frame in simulate(
                    settings, route, folder / name, self.model, self.step
                ):
                    if not self.compare:
                        with self.lock:
                            status = self.state["status"]
                            self.state = dict(
                                frame,
                                id=key,
                                config=cfg.model_dump(),
                                speed=self.speed,
                                surge=self.surge,
                                status="running" if status == "starting" else status,
                            )
                if not frame and self.compare:
                    raise RuntimeError("Comparison interrupted")
                status = "stopped" if self.end.is_set() else "completed"
                if self.compare:
                    results = self.job["results"] + [
                        dict(controller=name, **frame["metrics"])
                    ]
                    self.job = dict(self.job, results=results)
                    if self.end.is_set():
                        return
                else:
                    store.save(
                        key,
                        "live",
                        cfg,
                        dict(
                            status=status,
                            time=self.state["time"],
                            events=self.events,
                            metrics=self.state.get("metrics", {}),
                        ),
                    )
                    self.state = dict(self.state, status=status, surge=None)
            if self.compare:
                store.save(
                    key, "comparison", cfg, dict(status="completed", results=results)
                )
                self.job = dict(self.job, status="completed")
        except Exception as exc:
            logging.exception("Simulation failed")
            if self.compare:
                self.job = dict(self.job, status="error", error=str(exc))
            else:
                self.state = dict(
                    self.state, status="error", surge=None, error=str(exc)
                )

    def shutdown(self):
        if self.worker:
            self.end.set()
            self.worker.join(8)
