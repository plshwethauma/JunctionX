def fixed(timing):
    ns = timing.budget // 2
    return [ns, timing.budget - ns]


def actuated(timing, rows, recent):
    # Share the discretionary green in proportion to measured pressure.
    pressure = [
        sum(rows[d]["queue"] + recent[d] + 1 for d in axis) for axis in ("NS", "EW")
    ]
    target = round(timing.budget * pressure[0] / sum(pressure))
    ns = max(timing.budget - timing.upper, min(target, timing.upper))
    return [ns, timing.budget - ns]
