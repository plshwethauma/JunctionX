from random import Random

from backend.config import DIRECTIONS, ROOT, SCENARIOS, Settings


def generate(cfg, path):
    rng = Random(cfg.seed)
    routes = ["<routes>", '<vType id="car" sigma="0.4" speedDev="0"/>']
    for d, opposite in zip(DIRECTIONS, "SNWE"):
        routes.append(f'<route id="{d}" edges="{d}J J{opposite}"/>')
    for t in range(cfg.duration):
        for d, rate in zip(DIRECTIONS, cfg.rates or SCENARIOS[cfg.scenario]):
            if (
                cfg.scenario == "surge"
                and d in "EW"
                and cfg.duration * 0.33 <= t < cfg.duration * 0.66
            ):
                rate = max(rate, min(2000, rate + 900))
            if rng.random() < rate / 3600:
                routes.append(
                    f'<vehicle id="{d}{t}" type="car" route="{d}" depart="{t}" departSpeed="max"/>'
                )
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(routes + ["</routes>"]))


if __name__ == "__main__":
    generate(Settings(), ROOT / "sumo/routes/example.rou.xml")
