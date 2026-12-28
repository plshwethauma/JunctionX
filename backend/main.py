import asyncio
import csv
import io
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, HTTPException, Response, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from backend.config import CONTROLLERS, SCENARIOS, Settings, binary
from backend.database import store
from backend.simulation.manager import Manager

manager = Manager()


@asynccontextmanager
async def lifespan(app):
    manager.load()
    yield
    manager.shutdown()


app = FastAPI(title="JunctionX", lifespan=lifespan)


@app.get("/api/health")
def health():
    return dict(
        sumo=bool(binary()),
        model=manager.model.report if manager.model else None,
        busy=bool(manager.worker and manager.worker.is_alive()),
        job=manager.job,
    )


@app.get("/api/scenarios")
def scenarios():
    return SCENARIOS


@app.get("/api/controllers")
def controllers():
    return CONTROLLERS


@app.post("/api/simulation/start")
def start(cfg: Settings):
    return manager.start(cfg)


@app.post("/api/simulation/{action}")
def control(action: Literal["pause", "resume", "stop"]):
    return manager.control(action)


class Speed(BaseModel):
    speed: float = Field(ge=0.25, le=32)


class Surge(BaseModel):
    axis: Literal["NS", "EW"]
    seconds: int = Field(30, ge=5, le=120)


@app.put("/api/simulation/speed")
def speed(req: Speed):
    return manager.control("speed", req.speed)


@app.put("/api/simulation/surge")
def surge(req: Surge):
    return manager.control("surge", (req.axis, req.seconds))


@app.get("/api/simulation/state")
def state():
    return manager.state


@app.get("/api/simulation/metrics")
def metrics():
    return manager.state.get("metrics", {})


@app.get("/api/simulation/predictions")
def forecasts():
    return manager.state.get("predictions", [])


@app.get("/api/simulation/decisions")
def decision():
    return manager.state.get("decision", {})


@app.get("/api/history")
def history():
    return store.history()


@app.post("/api/compare")
def compare(cfg: Settings):
    return manager.start(cfg, True)


@app.get("/api/compare/{key}")
def job(key: str):
    if manager.job.get("id") == key:
        return manager.job
    result = store.history(key)
    if not result or result[0]["kind"] != "comparison":
        raise HTTPException(404, "Comparison not found")
    return result[0]


@app.get("/api/export/{key}")
def export(key: str):
    rows = store.history(key)
    if not rows:
        raise HTTPException(404, "Run not found")
    run = rows[0]
    values = run.get("results") or [
        dict(controller=run["config"]["controller"], **run["metrics"])
    ]
    out = io.StringIO()
    writer = csv.DictWriter(out, ["scenario", "seed", "duration", *values[0].keys()])
    writer.writeheader()
    for row in values:
        writer.writerow(
            dict(
                scenario=run["config"]["scenario"],
                seed=run["config"]["seed"],
                duration=run.get("time", run["config"]["duration"]),
                **row,
            )
        )
    return Response(
        out.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="traffic-{key}.csv"'},
    )


@app.websocket("/ws/simulation")
async def stream(socket: WebSocket):
    await socket.accept()
    last = None
    try:
        while True:
            snapshot = manager.state
            if snapshot is not last:
                await socket.send_json(snapshot)
                last = snapshot
            try:
                await asyncio.wait_for(socket.receive_text(), timeout=0.05)
            except TimeoutError:
                pass
    except (WebSocketDisconnect, OSError):
        return
