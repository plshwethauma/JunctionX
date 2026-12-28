import os
import subprocess
from contextlib import contextmanager
from pathlib import Path

import traci
from sumolib.miscutils import getFreeSocketPort

from backend.config import DIRECTIONS, ROOT, binary


@contextmanager
def connect(cfg, routes):
    exe = binary("sumo-gui" if cfg.gui else "sumo")
    if not exe:
        raise RuntimeError("Install eclipse-sumo or set SUMO_HOME")
    port = getFreeSocketPort()
    args = [
        exe,
        "-c",
        str(ROOT / "sumo/configurations/cross.sumocfg"),
        "--route-files",
        str(routes.resolve()),
        "--seed",
        str(cfg.seed),
        "--end",
        str(cfg.duration),
        "--remote-port",
        str(port),
    ]
    if cfg.gui:
        args += ["--start", "--quit-on-end"]
    env = os.environ.copy()
    install = Path(exe).parent.parent
    if (install / "data").exists():
        env["SUMO_HOME"] = str(install)
    process = subprocess.Popen(args, env=env)
    conn = None
    try:
        conn = traci.connect(port, numRetries=30, waitBetweenRetries=0.1, proc=process)
        for d in DIRECTIONS:
            for edge in [d + "J", "J" + d]:
                conn.edge.setMaxSpeed(edge, cfg.speed_limit)
        yield conn
    finally:
        try:
            if conn:
                conn.close(False)
        finally:
            try:
                process.wait(timeout=1)
            except subprocess.TimeoutExpired:
                process.terminate()
                process.wait(timeout=5)


if __name__ == "__main__":
    from backend.config import Settings

    with connect(Settings(), ROOT / "sumo/routes/example.rou.xml") as c:
        print(c.trafficlight.getControlledLanes("J"))
        for second in range(1, 81):
            c.simulationStep()
            if second in [10, 15, 80]:
                print(
                    second,
                    c.vehicle.getIDCount(),
                    c.vehicle.getPosition("N3")
                    if "N3" in c.vehicle.getIDList()
                    else c.vehicle.getIDList()[:2],
                )
