import subprocess
import xml.etree.ElementTree as ET

from backend.config import DIRECTIONS, ROOT, binary

folder = ROOT / "sumo"
net = folder / "networks"


def build():
    net.mkdir(parents=True, exist_ok=True)
    nodes = '<node id="J" x="300" y="300" type="traffic_light"/>'
    edges = connections = loops = ""
    for d, opposite, x, y in zip(
        DIRECTIONS, "SNWE", [300, 300, 600, 0], [600, 0, 300, 300]
    ):
        nodes += f'<node id="{d}" x="{x}" y="{y}"/>'
        for start, end in [(d, "J"), ("J", d)]:
            edges += (
                f'<edge id="{start}{end}" from="{start}" to="{end}" speed="13.89"/>'
            )
        connections += (
            f'<connection from="{d}J" to="J{opposite}" fromLane="0" toLane="0"/>'
        )
        loops += (
            f'<inductionLoop id="{d}" lane="{d}J_0" pos="15" period="1" file="NUL"/>'
        )
    converter = binary("netconvert")
    if not converter:
        raise RuntimeError("Install eclipse-sumo to use netconvert")
    args = [converter]
    for tag, ext, content in [
        ("nodes", "nod", nodes),
        ("edges", "edg", edges),
        ("connections", "con", connections),
    ]:
        path = net / f"cross.{ext}.xml"
        path.write_text(f"<{tag}>{content}</{tag}>")
        args.extend([f"--{tag[:-1]}-files", path.name])
    subprocess.run(
        args + ["--no-turnarounds", "-o", "cross.net.xml"], cwd=net, check=True
    )
    install_program(net / "cross.net.xml")
    (net / "loops.add.xml").write_text(f"<additional>{loops}</additional>")


def install_program(path):
    # The standalone SUMO file also starts with the safe 80-second fixed cycle.
    tree = ET.parse(path)
    logic = tree.find("tlLogic[@id='J']")
    if logic is None:
        raise RuntimeError("Missing signal J")
    logic[:] = []
    for duration, state in [
        (35, "GrGr"),
        (3, "yryr"),
        (2, "rrrr"),
        (35, "rGrG"),
        (3, "ryry"),
        (2, "rrrr"),
    ]:
        ET.SubElement(logic, "phase", duration=str(duration), state=state)
    ET.indent(tree)
    tree.write(path, encoding="utf-8", xml_declaration=True)


if __name__ == "__main__":
    build()
