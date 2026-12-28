from collections import defaultdict

import traci.constants as tc

from backend.config import DIRECTIONS

FIELDS = [tc.VAR_POSITION, tc.VAR_ANGLE, tc.VAR_SPEED, tc.VAR_LANE_ID]


class Collector:
    def __init__(self, connection):
        self.c = connection
        self.stopped = defaultdict(int)
        self.entered = {}
        self.travel = []
        self.seen = set()
        self.crossed = set()
        self.queue_sum = self.peak = self.time = 0

    def step(self, signal):
        c = self.c
        c.simulationStep()
        self.time += 1
        for v in c.simulation.getDepartedIDList():
            self.entered[v] = self.time
            c.vehicle.subscribe(v, FIELDS)
        for v in c.simulation.getArrivedIDList():
            self.travel.append(self.time - self.entered[v])
        cars = []
        lanes = {d: [] for d in DIRECTIONS}
        departed = dict.fromkeys(DIRECTIONS, 0)
        for v, values in c.vehicle.getAllSubscriptionResults().items():
            d = v[0]
            pos, angle, speed, lane = [values[k] for k in FIELDS]
            self.stopped[v] += int(speed < 0.1)
            car = dict(
                id=v,
                direction=d,
                x=pos[0],
                y=pos[1],
                angle=angle,
                speed=speed,
                lane=lane,
                wait=self.stopped[v],
            )
            cars.append(car)
            if lane.startswith(d + "J"):
                lanes[d].append(car)
            elif v not in self.crossed:
                departed[d] += 1
                self.crossed.add(v)
        rows = {}
        for d, vehicles in lanes.items():
            arrivals = set(c.inductionloop.getLastStepVehicleIDs(d)) - self.seen
            self.seen.update(arrivals)
            n = len(vehicles)
            waits = [v["wait"] for v in vehicles]
            rows[d] = dict(
                count=n,
                queue=sum(v["speed"] < 0.1 for v in vehicles),
                arrivals=len(arrivals),
                departures=departed[d],
                speed=sum(v["speed"] for v in vehicles) / max(n, 1),
                wait=sum(waits) / max(n, 1),
                maximum=max(waits, default=0),
                light=signal["lights"][d],
                red=signal["red"][d],
                remaining=signal["remaining"],
            )
        queue = sum(r["queue"] for r in rows.values())
        self.queue_sum += queue
        self.peak = max(self.peak, queue)
        return dict(time=self.time, vehicles=cars, approaches=rows, signal=signal)

    def metrics(self):
        waits = [self.stopped[v] for v in self.entered]
        means = [
            sum(self.stopped[v] for v in self.entered if v[0] == d) / n
            for d in DIRECTIONS
            if (n := sum(v[0] == d for v in self.entered))
        ]
        return dict(
            processed=len(self.travel),
            average_wait=sum(waits) / max(1, len(waits)),
            average_queue=self.queue_sum / max(1, self.time),
            max_queue=self.peak,
            travel=sum(self.travel) / max(1, len(self.travel)),
            throughput=3600 * len(self.crossed) / max(1, self.time),
            p95=sorted(waits)[max(0, (95 * len(waits) + 99) // 100 - 1)]
            if waits
            else 0,
            disparity=max(means, default=0) - min(means, default=0),
            unfinished=len(self.entered) - len(self.travel),
        )
