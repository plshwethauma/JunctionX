from time import perf_counter

import numpy as np

from backend.config import DIRECTIONS


def demand_cases(forecast):
    median = np.array([forecast[d]["median"] for d in DIRECTIONS])
    high = np.array([forecast[d]["high"] for d in DIRECTIONS])
    ns = np.arange(4) < 2
    return np.array(
        [median, np.where(ns, high, median), np.where(ns, median, high), high]
    )


def evolve(queue, arrivals, capacity):
    return np.maximum(0, queue + arrivals - capacity)


def disparity(wait, relevant):
    if relevant.sum() < 2:
        return np.zeros(len(wait))
    return np.ptp(wait[:, relevant], axis=1)


def optimize(cfg, rows, forecasts, discharge, cars):
    started = perf_counter()
    p = cfg.timing
    ns = np.arange(p.budget - p.upper, p.upper + 1)
    ew = p.budget - ns
    initial = np.array([rows[d]["queue"] for d in DIRECTIONS])
    rates = demand_cases(forecasts) / 80
    queues = np.broadcast_to(initial, (4, len(ns), 4)).astype(float).copy()
    delays = np.zeros_like(queues)
    overdue = np.array(
        [
            sum(
                v["direction"] == d
                and v["speed"] < 0.1
                and v["wait"] >= cfg.threshold
                and v["lane"].startswith(d + "J")
                for v in cars
            )
            for d in DIRECTIONS
        ]
    )
    extra = np.zeros(len(ns))
    served = np.zeros((len(ns), 4))
    for t in range(p.cycle):
        green = np.column_stack(
            (
                t < ns,
                t < ns,
                (t >= ns + p.gap) & (t < p.budget + p.gap),
                (t >= ns + p.gap) & (t < p.budget + p.gap),
            )
        )
        capacity = green * discharge
        queues = evolve(queues, rates[:, None, :], capacity)
        delays += queues
        served += capacity
        extra += np.maximum(0, overdue - served).sum(axis=1)
    # Delay per present or projected vehicle, including stopped time already incurred.
    counts = np.array([rows[d]["count"] for d in DIRECTIONS])
    waits = np.array([rows[d]["wait"] for d in DIRECTIONS])
    population = counts + rates[0] * p.cycle
    gap = disparity(
        (delays[0] + waits * counts) / np.maximum(1, population), population >= 0.5
    )
    reference = max(1, population.sum())
    median = delays[0].sum(axis=1)
    worst = delays.sum(axis=2).max(axis=0)
    terminal = queues[0].sum(axis=1)
    base = (median + cfg.uncertainty * worst) / (
        reference * p.cycle
    ) + cfg.terminal * terminal / reference
    penalty = cfg.fairness * gap / p.cycle + cfg.excessive * extra / (
        reference * p.cycle
    )
    score = base + penalty
    eligible = gap <= cfg.disparity
    relaxed = not eligible.any()
    if relaxed:
        eligible = gap <= gap.min() + 1e-8
    best = int(np.argmin(np.where(eligible, score, np.inf)))

    def record(i):
        return dict(
            ns=int(ns[i]),
            ew=int(ew[i]),
            delay=float(median[i]),
            worst=float(worst[i]),
            disparity=float(gap[i]),
            overdue_delay=float(extra[i]),
            penalty=float(penalty[i]),
            terminal=float(terminal[i]),
            score=float(score[i]),
            eligible=bool(eligible[i]),
        )

    return dict(
        **record(best),
        alternatives=[record(i) for i in np.argsort(score) if i != best],
        relaxed=relaxed,
        influenced=bool(best != np.argmin(base)),
        overdue=int(overdue.sum()),
        unrestricted=int(ns[np.argmin(base)]),
        runtime=(perf_counter() - started) * 1000,
    )
