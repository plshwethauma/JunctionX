import { useState } from "react";
import {
  Play,
  Pause,
  Square,
  ArrowUpDown,
  ArrowLeftRight,
  Car,
  Timer,
  ListFilter,
  ArrowRightLeft,
  Download,
  ChevronDown,
  ArrowUpRight,
  SlidersHorizontal,
  Zap,
  RotateCcw,
  Activity,
} from "lucide-react";
import { Link } from "react-router-dom";
import type { Context, Run, State, Point } from "./types";
import { clock, fmt, names, directions } from "./types";
import { Intersection } from "./Intersection";
import { Queues } from "./Charts";

export function Title({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="title">
      <h1>{title}</h1>
      {children}
    </div>
  );
}
export function Badge({ status }: { status: string }) {
  return (
    <span
      className={
        "pill " +
        ({ running: "good", completed: "good", paused: "warn", error: "bad" }[
          status
        ] || "")
      }
    >
      <i />
      {status === "idle"
        ? "Standby"
        : status[0].toUpperCase() + status.slice(1)}
    </span>
  );
}
export function Scenario({ cfg, change, busy, rates }: Context) {
  return (
    <div className="select">
      <select
        aria-label="Traffic scenario"
        disabled={busy}
        value={cfg.scenario}
        onChange={(e) => change({ scenario: e.target.value, rates: undefined })}
      >
        {Object.keys(rates).map((k) => (
          <option value={k} key={k}>
            {names[k]}
          </option>
        ))}
      </select>
      <ChevronDown />
    </div>
  );
}
export function Fields(p: Context & { compare?: boolean }) {
  const { cfg, change, busy, controllers, compare } = p;
  return (
    <>
      <label>
        Traffic scenario
        <Scenario {...p} />
      </label>
      {!compare && (
        <label>
          Controller
          <select
            disabled={busy}
            value={cfg.controller}
            onChange={(e) => change({ controller: e.target.value })}
          >
            {controllers.map((k) => (
              <option value={k} key={k}>
                {names[k]}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label>
          Random seed
          <input
            type="number"
            disabled={busy}
            min={0}
            max={2147483647}
            value={cfg.seed}
            onChange={(e) => change({ seed: +e.target.value })}
          />
        </label>
        <label>
          Duration (s)
          <input
            type="number"
            disabled={busy}
            min={80}
            max={3600}
            value={cfg.duration}
            onChange={(e) => change({ duration: +e.target.value })}
          />
        </label>
      </div>
      {!validRun(cfg) && (
        <p>
          Use a whole seed from 0 to 2147483647 and a duration of 80–3600
          seconds.
        </p>
      )}
    </>
  );
}
export function validRun(cfg: Context["cfg"]) {
  return (
    Number.isInteger(cfg.duration) &&
    cfg.duration >= 80 &&
    cfg.duration <= 3600 &&
    Number.isInteger(cfg.seed) &&
    cfg.seed >= 0 &&
    cfg.seed <= 2147483647
  );
}
function Actions(p: Context) {
  const { s, cfg, active, request, busy, online } = p;
  const paused = s.status === "paused";
  return (
    <div className="actions">
      {active ? (
        <>
          <button
            className="primary"
            disabled={!online || !["running", "paused"].includes(s.status)}
            onClick={() =>
              request("simulation/" + (paused ? "resume" : "pause"))
            }
          >
            {paused ? (
              <Play fill="currentColor" />
            ) : (
              <Pause fill="currentColor" />
            )}
            {paused ? "Resume" : "Pause"}
          </button>
          <button
            disabled={!online || s.status === "stopping"}
            className="stop"
            onClick={() => request("simulation/stop")}
          >
            <Square fill="currentColor" />
            Stop
          </button>
        </>
      ) : (
        <button
          className="primary"
          disabled={
            busy ||
            !validRun(cfg) ||
            (!p.health?.model && cfg.controller === "predictive")
          }
          onClick={() => request("simulation/start", cfg)}
        >
          <Play fill="currentColor" />
          Start simulation
        </button>
      )}
    </div>
  );
}
function Spark({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values),
    min = Math.min(...values);
  const points = values
    .map((n, i) =>
      [
        (i * 88) / (values.length - 1),
        max === min ? 20 : 31 - (26 * (n - min)) / (max - min),
      ].join(","),
    )
    .join(" ");
  return (
    <svg width="88" height="36" className="spark" aria-hidden>
      <polygon
        points={"0,36 " + points + " 88,36"}
        fill={color}
        opacity=".075"
      />
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}
function Indicators({ points }: Context) {
  const cards = [
    [
      "Vehicles processed",
      Car,
      "#2563eb",
      (p: Point) => p.metrics.processed,
      0,
      "veh",
    ],
    [
      "Avg. waiting time",
      Timer,
      "#d78018",
      (p: Point) => p.metrics.average_wait,
      1,
      "s",
    ],
    ["Current queue", ListFilter, "#8654dd", (p: Point) => p.queue, 0, "veh"],
    [
      "Throughput",
      ArrowRightLeft,
      "#0d9d83",
      (p: Point) => p.metrics.throughput,
      0,
      "veh/h",
    ],
  ] as const;
  return (
    <div className="stats">
      {cards.map(([label, Icon, color, value, n, unit]) => (
        <section className="panel" key={label}>
          <div className="flex items-center gap-2">
            <span
              className="icon"
              style={{ color, backgroundColor: color + "12" }}
            >
              <Icon size={17} />
            </span>
            {label}
          </div>
          <strong>
            {fmt(
              points.length ? value(points[points.length - 1]) : undefined,
              n,
            )}
          </strong>{" "}
          <small>{unit}</small>
          <Spark values={points.slice(-60).map(value)} color={color} />
        </section>
      ))}
    </div>
  );
}
function Signals({ s }: { s: State }) {
  const { signal, decision } = s;
  return (
    <section className="panel signals">
      <div className="bar">
        Signal status
        <span className="ml-auto hint">
          Cycle{" "}
          {s.time ? Math.ceil(s.time / (s.config?.timing?.cycle || 80)) : "—"}
        </span>
      </div>
      <div className="phases">
        {["NS", "EW"].map((axis, i) => {
          const light = signal?.lights[axis[0]];
          const color =
            light === "G"
              ? "green"
              : light === "y"
                ? "yellow"
                : light
                  ? "red"
                  : "";
          const left =
            signal &&
            signal.plan.slice(0, signal.index).reduce((a, b) => a + b, 0) +
              signal.plan[signal.index] -
              signal.remaining;
          const seconds =
            signal && left != null
              ? light !== "r"
                ? signal.remaining
                : signal.index === 5 && axis === "EW"
                  ? null
                  : axis === "NS"
                    ? signal.plan.reduce((a, b) => a + b, 0) - left
                    : signal.plan[0] + signal.plan[1] + signal.plan[2] - left
              : null;
          return (
            <div key={axis}>
              {i ? <ArrowLeftRight /> : <ArrowUpDown />}
              <b>{i ? "East–West" : "North–South"}</b>
              <span className={"pill " + color}>
                <i />
                {light === "G"
                  ? "Green"
                  : light === "r"
                    ? "Red"
                    : light === "y"
                      ? "Yellow"
                      : "Off"}
              </span>
              <strong>
                {seconds == null ? (
                  "—"
                ) : (
                  <>
                    {seconds} <small>s</small>
                  </>
                )}
              </strong>
            </div>
          );
        })}
      </div>
      <div className="split">
        <div className="flex justify-between">
          <span>Green allocation</span>
          <b>{decision ? decision.split.join("s / ") + "s" : "—"}</b>
        </div>
        <div className="track">
          {decision && (
            <>
              <div
                style={{
                  width:
                    (decision.split[0] * 100) /
                      (decision.split[0] + decision.split[1]) +
                    "%",
                }}
              />
              <div />
            </>
          )}
        </div>
        <div className="flex justify-between text-xs">
          <span>North–South</span>
          <span>East–West</span>
        </div>
      </div>
    </section>
  );
}
export function History({
  history,
  full = false,
}: {
  history: Run[];
  full?: boolean;
}) {
  const [page, more] = useState(1);
  const list = history.filter((r) => r.kind === "live");
  return (
    <section className="panel">
      <div className="bar">
        Recent simulations
        {list.length > 4 && (
          <button
            className="link ml-auto"
            onClick={() => more(page === 1 ? 25 : 1)}
          >
            {page === 1 ? "View all" : "Show less"}
          </button>
        )}
      </div>
      {!list.length ? (
        <div className="empty">
          Completed and stopped sessions will appear here.
        </div>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Started",
                  "Scenario",
                  "Controller",
                  "Duration",
                  "Processed",
                  "Avg. wait",
                  ...(full ? ["Wait gap"] : []),
                  "Status",
                  "",
                ].map((v) => (
                  <th key={v}>{v}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.slice(0, 4 * page).map((r) => (
                <tr key={r.id}>
                  <td>
                    {new Date(r.created).toLocaleString("en-GB", {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </td>
                  <td>{names[r.config.scenario]}</td>
                  <td>{names[r.config.controller]}</td>
                  <td>{clock(r.time)}</td>
                  <td>{fmt(r.metrics?.processed, 0)}</td>
                  <td>{fmt(r.metrics?.average_wait)} s</td>
                  {full && <td>{fmt(r.metrics?.disparity)} s</td>}
                  <td>
                    <Badge status={r.status} />
                  </td>
                  <td>
                    <a href={"/api/export/" + r.id} title="Export run CSV">
                      <Download size={15} />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
export function Overview(p: Context) {
  const { s, cfg } = p;
  return (
    <>
      <Title title="Overview">
        <Badge status={s.status} />
        <div className="ml-auto flex gap-3">
          <Scenario {...p} />
          <Actions {...p} />
        </div>
      </Title>
      <Indicators {...p} />
      <div className="overview">
        <Intersection s={s} />
        <div className="stack">
          <Signals s={s} />
          <Queues s={s} />
        </div>
      </div>
      <div className="detail">
        <Activity size={16} />{" "}
        <b>
          {
            names[
              p.active ? s.config?.controller || cfg.controller : cfg.controller
            ]
          }
        </b>
        <em />
        Wait disparity <b>{fmt(s.metrics?.disparity)} s</b>
        <em />
        Seed <b>{cfg.seed}</b>
        <Link to="/live" className="link ml-auto">
          Live Control <ArrowUpRight size={15} />
        </Link>
      </div>
      <History history={p.history} />
    </>
  );
}
function Approaches({ s }: { s: State }) {
  return (
    <section className="panel">
      <div className="bar">
        Approach metrics
        <span className="ml-auto hint">
          {fmt(s.metrics?.throughput, 0)} veh/h
        </span>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "Approach",
                "Signal",
                "Vehicles",
                "Queue",
                "Mean wait",
                "Max wait",
                "Mean speed",
                "Red time",
                "Arrivals / s",
                "Crossings / s",
              ].map((l) => (
                <th key={l}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {directions.map((d, i) => {
              const r = s.approaches?.[d];
              return (
                <tr key={d}>
                  <td>{["North", "South", "East", "West"][i]}</td>
                  <td>
                    <i
                      className={
                        r?.light === "G"
                          ? "green"
                          : r?.light === "y"
                            ? "yellow"
                            : r
                              ? "red"
                              : ""
                      }
                    />
                  </td>
                  <td>{r?.count ?? "—"}</td>
                  <td>{r?.queue ?? "—"}</td>
                  <td>{fmt(r?.wait)} s</td>
                  <td>{fmt(r?.maximum, 0)} s</td>
                  <td>{fmt(r && r.speed * 3.6)} km/h</td>
                  <td>{fmt(r?.red, 0)} s</td>
                  <td>{r?.arrivals ?? "—"}</td>
                  <td>{r?.departures ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
export function Live(p: Context) {
  const { s, cfg, change, request, active } = p;
  const [axis, set] = useState("EW");
  return (
    <>
      <Title title="Live Control">
        <Badge status={s.status} />
        <button className="ml-auto" onClick={p.settings}>
          <SlidersHorizontal />
          Settings
        </button>
      </Title>
      <div className="live">
        <Intersection s={s} live />
        <section className="panel">
          <div className="bar">Simulation controls</div>
          <article className="stack">
            <Fields {...p} />
            <label>
              Playback speed
              <div className="speeds">
                {[1, 2, 5, 10, 20].map((speed) => (
                  <button
                    key={speed}
                    className={
                      (active ? s.speed : cfg.speed) === speed ? "sel" : ""
                    }
                    onClick={() => {
                      change({ speed });
                      if (active) request("simulation/speed", { speed }, "PUT");
                    }}
                  >
                    {speed}×
                  </button>
                ))}
              </div>
            </label>
            <Actions {...p} />
            <div className="flex gap-2">
              <select
                aria-label="Surge direction"
                value={axis}
                onChange={(e) => set(e.target.value)}
              >
                <option value="NS">N–S</option>
                <option value="EW">E–W</option>
              </select>
              <button
                className="flex-1"
                disabled={!active || !!s.surge}
                onClick={() => request("simulation/surge", { axis }, "PUT")}
              >
                <Zap />
                {s.surge
                  ? s.surge[0] + " · " + Math.max(0, s.surge[1] - s.time) + " s"
                  : "Add surge"}
              </button>
            </div>
          </article>
        </section>
      </div>
      <section className="panel">
        <div className="bar">
          <RotateCcw />
          Signal timeline
          <span className="ml-auto hint">
            {s.signal
              ? s.signal.axis + " · " + s.signal.remaining + " s remaining"
              : "Waiting for session"}
          </span>
        </div>
        <article>
          {s.signal ? (
            <div className="phaseTrack">
              {s.signal.plan.map((n, i) => (
                <div
                  className={
                    ["green", "yellow", "red"][i % 3] +
                    (i === s.signal?.index ? " current" : "")
                  }
                  key={i}
                  style={{ flex: n }}
                  title={n + " seconds"}
                >
                  {i % 3 === 0 ? (i ? "E–W " : "N–S ") + n + "s" : n}
                </div>
              ))}
            </div>
          ) : (
            "Start to inspect the six signal phases."
          )}
        </article>
      </section>
      <Approaches s={s} />
      <div className="pair">
        <Signals s={s} />
        <Queues s={s} />
      </div>
    </>
  );
}
