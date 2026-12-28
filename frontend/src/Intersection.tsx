import { useEffect, useRef, useState } from "react";
import { Plus, Minus, Scan, Maximize, Minimize } from "lucide-react";
import { clock, directions } from "./types";
import type { State, Vehicle } from "./types";

type Pen = CanvasRenderingContext2D;
function box(
  c: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  r = 0,
) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function tree(c: Pen, x: number, y: number, r: number, index: number) {
  const disk = (dx: number, dy: number, size: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x + dx, y + dy, size, 0, 2 * Math.PI);
    c.fill();
  };
  disk(0.6, 0.8, r, "#526b5030");
  const theme = [
    ["#8cae87", "#aac69a", "#bad2a8"],
    ["#739f85", "#92b79b", "#a4c6a6"],
    ["#86a783", "#9fbe90", "#b0cb9f"],
  ][index % 3];
  disk(0, 0, r, theme[0]);
  disk(-r * 0.14, -r * 0.14, r * 0.84, theme[1]);
  disk(-r * 0.28, -r * 0.3, r * 0.55, theme[2]);
}
function building(c: Pen, x: number, y: number, w: number, h: number) {
  box(c, x + 0.8, y + 1.1, w, h, "#a7b5af", 0.4);
  box(c, x, y, w, h, "#c1c9c9", 0.35);
  box(c, x + 0.2, y + 0.2, w - 0.4, h - 0.4, "#f1f3f2", 0.2);
  box(c, x + 0.55, y + 0.55, w - 1.1, h - 1.1, "#d9dede", 0.1);
  for (let i = 0; i < 2; i++) {
    box(c, x + 2 + i * 2.6, y + 2, 2.2, 2, "#c2caca");
    box(c, x + 1.8 + i * 2.6, y + 1.8, 2.2, 2, "#f4f6f5");
    box(c, x + 2.2 + i * 2.6, y + 2.1, 1.4, 1.4, "#cad2d2", 0.6);
  }
  box(c, x + 1.5, y + h - 3, w * 0.42, 1.2, "#e8eded");
}
function terrain(c: Pen) {
  box(c, -350, -350, 700, 700, "#dae5dc");
  for (const side of [-1, 1])
    for (const v of [-1, 1]) {
      c.save();
      c.scale(side, v);
      box(c, 5, 5, 94, 90, "#d0dbd4", 2);
      box(c, 5.8, 5.8, 94, 90, "#c2d8bd", 2);
      for (let i = 0; i < 5; i++) {
        box(c, 18 + i * 23, 5, 2.2, 75, "#e8e7de");
        box(c, 5, 19 + i * 23, 95, 2.2, "#e8e7de");
      }
      building(c, 22, 8, 14, 8.8);
      building(c, 8, 23, 8, 14);
      building(c, 44, 8, 16, 8);
      building(c, 24, 24, 13, 12);
      building(c, 8, 45, 8, 15);
      building(c, 46, 24, 12, 13);
      for (let i = 0; i < 13; i++) {
        const a = Math.sin(i * 73 + side + v) * 0.7;
        tree(c, 10 + i * 5.6, 7.6 + a, 1.25 + a * 0.3, i);
        tree(c, 7.5 - a, 11 + i * 5.6, 1.4 - a * 0.3, i + 1);
      }
      for (let j = 0; j < 4; j++) {
        tree(c, 11 + j * 1.7, 14 + Math.sin(j * 4 + side) * 1.6, 1.9, j);
        tree(c, 21 + j * 5, 17.9, 1.35, j);
        tree(c, 17.8, 25 + j * 5, 1.5, j + 1);
      }
      c.restore();
    }
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    box(c, -5, -310, 10, 310, "#c0c8c8");
    box(c, -4.8, -310, 9.6, 310, "#e3e5e3");
    for (let y = -6; y > -110; y -= 2) box(c, -4.8, y, 9.6, 0.04, "#cdd1d0");
  }
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    box(c, -3.4, -310, 6.8, 310, "#f8faf9");
    box(c, -3.2, -310, 6.4, 310, "#454d59");
  }
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    for (let y = -10; y > -300; y -= 4)
      box(c, -0.065, y, 0.13, 2.35, "#f4e6b0");
    for (let x = -3; x < 3; x += 0.55) box(c, x, -6.15, 0.29, 1.65, "#edf0ed");
    box(c, -3.14, -7.35, 3.1, 0.23, "white");
    for (let y = -11; y > -120; y -= 23) {
      box(c, -1.7, y - 2, 0.2, 2, "#dce1e6");
      c.fillStyle = "#dce1e6";
      c.beginPath();
      c.moveTo(-2.26, y - 0.6);
      c.lineTo(-1.6, y + 0.52);
      c.lineTo(-0.94, y - 0.6);
      c.fill();
    }
  }
}

const paints = [
  "#e8eef5",
  "#458af6",
  "#f6bd53",
  "#f6f8fc",
  "#7b99bc",
  "#e86b57",
  "#e0e6ea",
  "#53b7aa",
  "#99a6ba",
  "#5180d9",
];
function drawVehicle(c: Pen, v: Vehicle, selected: boolean) {
  c.save();
  c.translate(v.x - 300, 300 - v.y);
  c.rotate((v.angle * Math.PI) / 180);
  const paint =
    paints[
      Array.from(v.id).reduce((r, ch) => r * 31 + ch.charCodeAt(0), 0) %
        paints.length
    ];
  if (selected) box(c, -1.25, -0.25, 2.5, 5.5, "#1670ff", 0.45);
  box(c, -0.87, 0.17, 1.95, 5, "#172234aa", 0.48);
  box(c, -0.9, 0, 1.8, 4.96, paint, 0.36);
  box(c, -0.8, 1.04, 1.6, 3.3, "#26374b", 0.3);
  box(c, -0.71, 1.84, 1.42, 1.9, paint, 0.18);
  for (const x of [-0.74, 0.34]) {
    box(c, x, 0.12, 0.4, 0.16, "#ffffdc");
    box(c, x, 4.67, 0.4, 0.18, v.speed < 0.1 ? "#ff302a" : "#a64442");
  }
  c.restore();
}

function draw(
  canvas: HTMLCanvasElement,
  s: State,
  zoom: number,
  selected?: string,
) {
  const c = canvas.getContext("2d")!;
  const { clientWidth: w, clientHeight: h } = canvas;
  const ratio = window.devicePixelRatio || 1;
  if (
    canvas.width !== Math.round(w * ratio) ||
    canvas.height !== Math.round(h * ratio)
  ) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  const scale = Math.min(h / 58, w / 70) * zoom;
  c.translate(w / 2, h / 2);
  c.scale(scale, scale);
  terrain(c);
  for (const v of s.vehicles || []) drawVehicle(c, v, selected === v.id);
  for (const d of ["N", "E", "S", "W"]) {
    const signal = s.signal?.lights[d];
    c.save();
    c.translate(-4.5, -7.1);
    box(c, -0.75, -1.85, 1.5, 3.7, "#212834", 0.45);
    for (const [i, col] of ["r", "y", "G"].entries()) {
      const light = ["#ff524a", "#ffb324", "#29db83"][i];
      box(
        c,
        -0.46,
        -1.55 + i * 1.1,
        0.92,
        0.92,
        signal === col ? light : "#56606b",
        0.46,
      );
    }
    c.restore();
    c.rotate(Math.PI / 2);
  }
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  for (const d of directions) {
    const x = w / 2 + (d === "E" ? 1 : d === "W" ? -1 : 0) * (w / 2 - 26);
    const y =
      h / 2 +
      (d === "S" ? 1 : d === "N" ? -1 : 0) * (h / 2 - 24) +
      (d === "E" || d === "W" ? -Math.min(50, h / 5) : 0);
    box(c, x - 12, y - 12, 24, 24, "#222c3beb", 5);
    c.font = "600 12px Inter Variable";
    c.textAlign = "center";
    c.fillStyle = "white";
    c.fillText(d, x, y + 4);
  }
}

export function Intersection({
  s,
  live = false,
}: {
  s: State;
  live?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [zoom, set] = useState(1);
  const [full, toggle] = useState(false);
  const [selected, pick] = useState<string>();
  const displayed = useRef(new Map<string, Vehicle>());
  const car = s.vehicles?.find((v) => v.id === selected);
  useEffect(() => {
    const node = canvas.current!;
    const start = performance.now();
    const prior = displayed.current;
    const duration =
      s.status === "running" && prior.size ? 1000 / (s.speed || 1) : 0;
    let frame = 0;
    function paint() {
      const fraction = duration
        ? Math.min(1, (performance.now() - start) / duration)
        : 1;
      // Only interpolate coordinates reported by SUMO for the same ID.
      const vehicles = s.vehicles?.map((v) => {
        const old = prior.get(v.id);
        if (!old || fraction === 1) return v;
        return {
          ...v,
          x: old.x + (v.x - old.x) * fraction,
          y: old.y + (v.y - old.y) * fraction,
        };
      });
      displayed.current = new Map(vehicles?.map((v) => [v.id, v]));
      draw(node, { ...s, vehicles }, zoom, selected);
      if (fraction < 1) frame = requestAnimationFrame(paint);
    }
    paint();
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      paint();
    });
    observer.observe(node);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [s, zoom, selected]);
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape") toggle(false);
    }
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  return (
    <section className={"map panel " + (full ? "fullscreen" : "")}>
      <div className="bar">
        Intersection view{" "}
        <span className="ml-auto text-muted text-xs font-normal">
          Junction 01
        </span>
        <button
          className="plain"
          title="Expand view"
          onClick={() => toggle(!full)}
        >
          {full ? <Minimize /> : <Maximize />}
        </button>
      </div>
      <div className="scene">
        <canvas
          ref={canvas}
          aria-label="SUMO intersection and vehicles"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const scale = Math.min(r.height / 58, r.width / 70) * zoom;
            const x = 300 + (e.clientX - r.left - r.width / 2) / scale,
              y = 300 - (e.clientY - r.top - r.height / 2) / scale;
            pick(
              Array.from(displayed.current.values()).find(
                (v) =>
                  Math.hypot(
                    v.x - 2.5 * Math.sin((v.angle * Math.PI) / 180) - x,
                    v.y - 2.5 * Math.cos((v.angle * Math.PI) / 180) - y,
                  ) < 2.5,
              )?.id,
            );
          }}
        />
        <span className="mapclock">
          <span className="dot" /> {clock(s.time)}
        </span>
        <div className="zoom">
          <button onClick={() => set(Math.min(2, zoom * 1.25))} title="Zoom in">
            <Plus />
          </button>
          <button
            title="Zoom out"
            onClick={() => set(Math.max(0.125, zoom / 1.25))}
          >
            <Minus />
          </button>
          <button title="Reset view" onClick={() => set(1)}>
            <Scan />
          </button>
        </div>
        {car && (
          <div className="vehicle">
            {car.id} · {car.lane} · {(car.speed * 3.6).toFixed(1)} km/h ·{" "}
            {car.wait} s stopped
          </div>
        )}
      </div>
      <div className="legend">
        {[
          ["green", "Green"],
          ["yellow", "Yellow"],
          ["red", "Red"],
        ].map(([col, label]) => (
          <span key={col}>
            <i className={col} />
            {label}
          </span>
        ))}
        <span className="ml-auto">
          {live ? "TraCI · " : ""}
          {s.vehicles?.length ?? 0} vehicles on map
        </span>
      </div>
    </section>
  );
}
