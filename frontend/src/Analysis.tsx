import { useState } from "react";
import { Download, Play, SlidersHorizontal } from "lucide-react";
import type { Context, Result } from "./types";
import { names, fmt, clock, directions } from "./types";
import { Badge, Fields, History, Title, validRun } from "./Control";
import { Chart } from "./Charts";

export function Predictions({ s, health, cfg: next }: Context) {
  const cfg = s.config || next;
  const [dir, select] = useState("N");
  const data = s.predictions || [];
  const m = health?.model;
  const d = s.decision;
  const optimized = d?.reason === "Predictive";
  const current = data.at(-1);
  const rows = data.map((r) => r.forecast[dir]);
  const options = d?.alternatives || [];
  return (
    <>
      <Title title="Predictions & decisions">
        <span className="pill ml-auto">XGBoost · 80 s horizon</span>
      </Title>
      <div className="stats">
        {[
          ["Mean absolute error", fmt(m?.mae, 2), "veh"],
          ["Root mean square error", fmt(m?.rmse, 2), "veh"],
          ["Interval coverage", fmt(m && m.coverage * 100), "%"],
          ["Mean interval width", fmt(m?.width, 2), "veh"],
        ].map(([k, v, u]) => (
          <section className="panel" key={k}>
            {k}
            <div>
              <strong>{v}</strong> <small>{u}</small>
            </div>
          </section>
        ))}
      </div>
      <div className="pair forecast">
        <section className="panel">
          <div className="bar">
            Arrival forecast
            <div className="ml-auto">
              <select
                aria-label="Forecast approach"
                value={dir}
                onChange={(e) => select(e.target.value)}
              >
                {directions.map((v, i) => (
                  <option key={v} value={v}>
                    {["North", "South", "East", "West"][i]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {!current ? (
            <div className="empty">
              Forecasts begin after five seconds of observation.
            </div>
          ) : (
            <Chart
              band
              labels={data.map((r) => r.time + "s")}
              series={[
                { name: "Q10", data: rows.map((r) => r.low), color: "#abc5ff" },
                {
                  name: "Q10–Q90",
                  data: rows.map((r) => r.width),
                  color: "#abc5ff",
                },
                {
                  name: "Q50",
                  data: rows.map((r) => r.median),
                  color: "#245de0",
                },
                {
                  name: "Actual",
                  data: data.map((r) => r.actual?.[dir] ?? null),
                  color: "#0a9d80",
                },
              ]}
            />
          )}
          <p className="foot">
            Each point covers the next 80 seconds from its issue time. Actual
            counts appear once the window closes.
          </p>
        </section>
        <section className="panel">
          <div className="bar">
            Predicted arrivals
            <span className="ml-auto hint">
              {current && clock(current.time)}
            </span>
          </div>
          <table>
            <thead>
              <tr>
                {["From", "Q10", "Q50", "Q90", "Width"].map((l) => (
                  <th key={l}>{l}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {directions.map((k) => {
                const r = current?.forecast[k];
                return (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{fmt(r?.low)}</td>
                    <td>
                      <b>{fmt(r?.median)}</b>
                    </td>
                    <td>{fmt(r?.high)}</td>
                    <td>{fmt(r?.width)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="foot">
            Held-out scores above use five complete SUMO sessions. Counts are
            vehicles per approach.
          </p>
        </section>
      </div>
      <section className="panel">
        <div className="bar">
          Decision inspector
          <span className="ml-auto hint">
            {d ? clock(d.time) + " · " + d.reason : "Awaiting cycle"}
          </span>
        </div>
        {d ? (
          <article>
            <h3>
              North–South {d.split[0]} s &nbsp; / &nbsp; East–West {d.split[1]}{" "}
              s
            </h3>
            {optimized ? (
              <>
                <p>
                  Of {options.length + 1} splits,{" "}
                  {1 + options.filter((x) => x.eligible).length} met the{" "}
                  {d.relaxed
                    ? "relaxed minimum gap"
                    : cfg.disparity + " s wait gap limit"}
                  . The selected split had the lowest eligible score (
                  {fmt(d.score, 4)}).{" "}
                  {d.influenced
                    ? "Fairness moved North–South green from " +
                      d.unrestricted +
                      " s to " +
                      d.ns +
                      " s."
                    : "Fairness retained the lowest delay and queue score."}{" "}
                  {d.overdue} queued vehicles had waited at least{" "}
                  {cfg.threshold} s.
                </p>
                <div className="inspector">
                  {[
                    ["Median delay", fmt(d.delay) + " veh·s"],
                    ["Worst delay", fmt(d.worst) + " veh·s"],
                    ["Wait gap", fmt(d.disparity) + " s"],
                    ["Fairness penalty", fmt(d.penalty, 4)],
                    ["Optimization", fmt(d.runtime, 2) + " ms"],
                  ].map(([k, v]) => (
                    <div key={k}>
                      {k}
                      <h3>{v}</h3>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p>
                {!d.time
                  ? "All controllers start with a balanced split. " +
                    (cfg.controller === "predictive"
                      ? "Optimization starts at the next full cycle."
                      : "")
                  : d.recent
                    ? "Pressure combines queues and recent arrivals. Last 20 s counts (N, S, E, W) were " +
                      directions.map((k) => d.recent?.[k]).join(", ") +
                      "."
                    : d.reason}
              </p>
            )}
          </article>
        ) : (
          <div className="empty">
            Run the predictive controller to inspect its green allocation.
          </div>
        )}
        {optimized && (
          <details>
            <summary>Candidate allocations ({options.length + 1})</summary>
            <div className="scroll candidates">
              <table>
                <thead>
                  <tr>
                    {[
                      "N–S",
                      "E–W",
                      "Median delay",
                      "Worst delay",
                      "Wait gap",
                      "Overdue delay",
                      "Fairness cost",
                      "End queue",
                      "Score",
                      "Status",
                    ].map((l) => (
                      <th key={l}>{l}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[d, ...options].map((r, i) => (
                    <tr key={i}>
                      <td>{r.ns} s</td>
                      <td>{r.ew} s</td>
                      <td>{fmt(r.delay)}</td>
                      <td>{fmt(r.worst)}</td>
                      <td>{fmt(r.disparity)} s</td>
                      <td>{fmt(r.overdue_delay)}</td>
                      <td>{fmt(r.penalty, 4)}</td>
                      <td>{fmt(r.terminal)}</td>
                      <td>{fmt(r.score, 4)}</td>
                      <td>
                        {i === 0
                          ? "Selected"
                          : r.eligible
                            ? "Feasible"
                            : "Excluded"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </section>
    </>
  );
}
const metrics: [keyof Omit<Result, "controller">, string, string][] = [
  ["average_wait", "Mean wait", "s"],
  ["average_queue", "Mean queue", "veh"],
  ["max_queue", "Maximum queue", "veh"],
  ["travel", "Travel time", "s"],
  ["throughput", "Throughput", "veh/h"],
  ["p95", "P95 wait", "s"],
  ["disparity", "Wait gap", "s"],
  ["unfinished", "Unfinished", "veh"],
];
export function Analytics(p: Context) {
  const { health, history, cfg, busy, request } = p;
  const [id, set] = useState("");
  const [metric, choose] = useState(0);
  const recent = history.filter((r) => r.kind === "comparison");
  const job = health?.job;
  const running = job?.status === "running";
  const run = recent.find((r) => r.id === id) || recent[0];
  const rows = run?.results || [];
  const [key, label, unit] = metrics[metric];
  const base = rows[0]?.[key];
  return (
    <>
      <Title title="Analytics">
        {running && <Badge status="running" />}
        <button className="ml-auto" onClick={p.settings}>
          <SlidersHorizontal />
          Settings
        </button>
      </Title>
      <div className="comparison">
        <section className="panel">
          <div className="bar">Controller comparison</div>
          <article className="stack">
            <Fields {...p} compare />
            <button
              className="primary"
              disabled={busy || !health?.model || !validRun(cfg)}
              onClick={() => {
                set("");
                request("compare", { ...cfg, gui: false });
              }}
            >
              <Play fill="currentColor" />
              {running
                ? "Comparing · " + job.results?.length + " / 3"
                : "Run comparison"}
            </button>
            {p.active && (
              <p>Finish the active simulation to run a comparison.</p>
            )}
            {job?.error && <p>{job.error}</p>}
          </article>
        </section>
        <section className="panel">
          <div className="bar">
            {label} ({unit})
            <div className="ml-auto">
              <select
                aria-label="Comparison metric"
                value={metric}
                onChange={(e) => choose(+e.target.value)}
              >
                {metrics.map(([, m], i) => (
                  <option key={m} value={i}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {rows.length ? (
            <Chart
              bar
              labels={rows.map((r) => names[r.controller])}
              series={[
                { name: label, data: rows.map((r) => +r[key].toFixed(2)) },
              ]}
            />
          ) : (
            <div className="empty">
              {running
                ? "Replaying the same arrival schedule for each controller…"
                : "Run a comparison to measure all three controllers on one schedule."}
            </div>
          )}
        </section>
      </div>
      {rows.length > 0 && (
        <section className="panel">
          <div className="bar">
            Comparison results
            <select
              aria-label="Saved comparison"
              className="ml-auto"
              value={run?.id}
              onChange={(e) => set(e.target.value)}
            >
              {recent.map((r) => (
                <option key={r.id} value={r.id}>
                  {names[r.config.scenario]} · {r.config.duration}s · Seed{" "}
                  {r.config.seed} · {r.created.replace("T", " ")}
                </option>
              ))}
            </select>
            {run && run.status === "completed" && (
              <a className="link" href={"/api/export/" + run.id}>
                <Download size={16} />
                CSV
              </a>
            )}
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Metric</th>
                  {rows.map((r) => (
                    <th key={r.controller}>{names[r.controller]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {metrics.map(([k, l, u]) => (
                  <tr key={k}>
                    <td>
                      {l} ({u})
                    </td>
                    {rows.map((r) => (
                      <td key={r.controller}>
                        {fmt(
                          r[k],
                          ["max_queue", "unfinished"].includes(k) ? 0 : 2,
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td>{label} improvement vs. fixed</td>
                  {rows.map((r, i) => {
                    const diff = (kSign(key) * (r[key] - base) * 100) / base;
                    return (
                      <td key={r.controller}>
                        {!base || i === 0
                          ? "—"
                          : (diff > 0 ? "+" : "") + fmt(diff) + "%"}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}
      <History history={history} full />
    </>
  );
}
function kSign(key: string) {
  return key === "throughput" ? 1 : -1;
}
