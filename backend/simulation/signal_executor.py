class Signal:
    def __init__(self, connection, timing):
        self.timing = timing
        self.tls = connection.trafficlight
        self.order = [lane[0] for lane in self.tls.getControlledLanes("J")]
        if sorted(self.order) != sorted("NSEW"):
            raise RuntimeError("Unexpected intersection topology")
        self.red = dict.fromkeys(self.order, 0)
        self.remaining = 0
        self.index = 5

    def advance(self, split=None):
        if self.remaining == 0:
            self.index = (self.index + 1) % 6
            p = self.timing
            if self.index == 0:
                a, b = split
                if a + b != p.budget or min(a, b) < p.minimum or max(a, b) > p.upper:
                    raise ValueError("Invalid green split")
                self.plan = [a, p.yellow, p.clearance, b, p.yellow, p.clearance]
            self.remaining = self.plan[self.index]
            self.axis = "NS" if self.index < 3 else "EW"
            color = "Gyr"[self.index % 3]
            self.lights = {d: color if d in self.axis else "r" for d in self.order}
            self.tls.setRedYellowGreenState("J", "".join(self.lights.values()))
        for d in self.order:
            self.red[d] = self.red[d] + 1 if self.lights[d] == "r" else 0
        self.remaining -= 1
        return dict(
            axis=self.axis,
            index=self.index,
            remaining=self.remaining,
            lights=self.lights,
            plan=self.plan,
            red=self.red.copy(),
        )
