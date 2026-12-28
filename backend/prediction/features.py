from statistics import pstdev

from backend.config import DIRECTIONS


def features(history, d):
    rows = [obs[d] for obs in history[-80:]]
    arrivals = [row["arrivals"] for row in rows]
    current = rows[-1]
    return dict(
        direction=DIRECTIONS.index(d),
        queue=current["queue"],
        count=current["count"],
        speed=current["speed"],
        green=int(current["light"] == "G"),
        red=current["red"],
        last5=sum(arrivals[-5:]),
        last20=sum(arrivals[-20:]),
        trend=sum(arrivals[-20:]) - sum(arrivals[-40:-20]),
        mean=sum(arrivals) / len(rows),
        std=pstdev(arrivals),
        samples=len(rows),
    )
