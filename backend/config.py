import os
import shutil
import sys
from pathlib import Path

from dotenv import load_dotenv
from pydantic import BaseModel, Field, model_validator

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
VIRTUAL_SUMO = Path(sys.prefix) / "Lib/site-packages/sumo"
if VIRTUAL_SUMO.is_dir():
    os.environ.setdefault("SUMO_HOME", str(VIRTUAL_SUMO))
RESULTS = ROOT / "results"
MODELS = ROOT / "models"
DIRECTIONS = "NSEW"
SCENARIOS = dict(
    normal=[400] * 4,
    peak=[800] * 4,
    uneven=[900, 900, 150, 150],
    surge=[400] * 4,
    low=[150] * 4,
)
CONTROLLERS = ["fixed", "actuated", "predictive"]


def binary(name="sumo"):
    for directory in [
        Path(os.getenv("SUMO_HOME", sys.prefix)) / "bin",
        VIRTUAL_SUMO / "bin",
        Path(sys.prefix) / "Scripts",
    ]:
        path = directory / (name + (".exe" if os.name == "nt" else ""))
        if path.exists():
            return str(path)
    return shutil.which(name)


class Timing(BaseModel):
    cycle: int = Field(80, ge=24, le=240)
    minimum: int = Field(10, ge=1)
    maximum: int = Field(60, ge=1)
    yellow: int = Field(3, ge=1)
    clearance: int = Field(2, ge=1)
    red_limit: int = Field(70, ge=1)

    @property
    def gap(self):
        return self.yellow + self.clearance

    @property
    def budget(self):
        return self.cycle - 2 * self.gap

    @property
    def upper(self):
        return min(
            self.maximum,
            self.red_limit - self.gap - self.clearance,
            self.budget - self.minimum,
        )

    @model_validator(mode="after")
    def feasible(self):
        if not 2 * self.minimum <= self.budget <= 2 * self.upper:
            raise ValueError("Infeasible green or red limits")
        return self


class Settings(BaseModel):
    scenario: str = "normal"
    controller: str = "predictive"
    seed: int = Field(42, ge=0, le=2147483647)
    duration: int = Field(600, ge=80, le=3600)
    speed: float = Field(1, ge=0.25, le=32)
    rates: list[int] | None = Field(None, min_length=4, max_length=4)
    speed_limit: float = Field(13.89, ge=5, le=30)
    timing: Timing = Timing()
    uncertainty: float = Field(0.45, ge=0, le=100)
    fairness: float = Field(0.25, ge=0, le=100)
    excessive: float = Field(1, ge=0, le=100)
    terminal: float = Field(0.3, ge=0, le=100)
    threshold: int = Field(120, ge=1)
    disparity: float = Field(45, ge=0)
    gui: bool = False

    @model_validator(mode="after")
    def validate_inputs(self):
        if self.duration < self.timing.cycle:
            raise ValueError("Duration must allow one complete cycle")
        if self.scenario not in SCENARIOS or self.controller not in CONTROLLERS:
            raise ValueError("Unknown controller or scenario")
        if any(not 0 <= rate <= 2400 for rate in self.rates or []):
            raise ValueError("Use rates from 0 to 2400 veh/h")
        return self
