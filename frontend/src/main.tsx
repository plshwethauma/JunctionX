import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  NavLink,
  Routes,
  Route,
  useLocation,
} from "react-router-dom";
import {
  LayoutDashboard,
  Activity,
  ChartNoAxesCombined,
  ChartColumn,
  Settings2,
  Clock3,
  PanelLeft,
  ChevronRight,
  X,
  Server,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import type { Context, Config, State, Point, Health, Run } from "./types";
import { directions, names } from "./types";
import { Overview, Live } from "./Control";
import { Predictions, Analytics } from "./Analysis";

const pages = [
  ["/", "Overview", LayoutDashboard],
  ["/live", "Live Control", Activity],
  ["/predictions", "Predictions", ChartNoAxesCombined],
  ["/analytics", "Analytics", ChartColumn],
] as const;
const initial: Config = {
  scenario: "normal",
  controller: "predictive",
  duration: 600,
  seed: 42,
  speed: 1,
  threshold: 120,
  excessive: 1,
  terminal: 0.3,
  disparity: 45,
  uncertainty: 0.45,
  fairness: 0.25,
  speed_limit: 13.89,
  gui: false,
};
async function api(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
) {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw Error(
      Array.isArray(e.detail)
        ? e.detail[0].msg
        : e.detail || "Backend unavailable",
    );
  }
  return res.json();
}

function useSession() {
  const [s, set] = useState<State>({ status: "idle", time: 0 });
  const [cfg, config] = useState(initial);
  const [history, save] = useState<Run[]>([]);
  const [health, check] = useState<Health>();
  const [rates, scenarios] = useState<Record<string, number[]>>({});
  const [controllers, options] = useState<string[]>([]);
  const [online, connect] = useState(false);
  const [error, alert] = useState("");
  const [points, track] = useState<Point[]>([]);
  const previous = useRef("");
  const change = (p: Partial<Config>) => config((c) => ({ ...c, ...p }));
  async function refresh() {
    const [health, history] = await Promise.all([
      api("health"),
      api("history"),
    ]);
    check(health);
    save(history);
  }
  useEffect(() => {
    let closed = false,
      socket: WebSocket,
      timer: number;
    function open() {
      socket = new WebSocket(
        (location.protocol === "https:" ? "wss://" : "ws://") +
          location.host +
          "/ws/simulation",
      );
      socket.onopen = () => {
        connect(true);
        Promise.all([api("scenarios"), api("controllers"), refresh()])
          .then(([r, c]) => {
            scenarios(r);
            options(c);
            alert("");
          })
          .catch((e) => alert(e.message));
      };
      socket.onmessage = (event) => {
        const frame: State = JSON.parse(event.data);
        if (frame.id && previous.current !== frame.id) {
          previous.current = frame.id;
          track([]);
          if (
            frame.config &&
            ["starting", "running", "paused"].includes(frame.status)
          )
            config({ ...frame.config, speed: frame.speed || 1 });
        }
        if (frame.metrics && frame.approaches) {
          const point = {
            time: frame.time,
            metrics: frame.metrics,
            queue: Object.values(frame.approaches).reduce(
              (a, b) => a + b.queue,
              0,
            ),
          };
          track((list) =>
            list.at(-1)?.time === point.time
              ? list
              : [...list.slice(-99), point],
          );
        }
        set(frame);
      };
      socket.onclose = () => {
        connect(false);
        if (!closed) timer = window.setTimeout(open, 1500);
      };
    }
    open();
    const tick = window.setInterval(
      () => refresh().catch(() => check(undefined)),
      2500,
    );
    return () => {
      closed = true;
      socket.close();
      clearInterval(tick);
      clearTimeout(timer);
    };
  }, []);
  const request = async (path: string, body: unknown = {}, method = "POST") => {
    try {
      alert("");
      await api(path, body, method);
      await refresh();
    } catch (e) {
      alert((e as Error).message);
    }
  };
  const active = ["starting", "running", "paused", "stopping"].includes(
    s.status,
  );
  return {
    s,
    cfg,
    change,
    history,
    health,
    online,
    error,
    alert,
    request,
    active,
    points,
    rates,
    controllers,
    busy: active || !!health?.busy || !online || !health?.sumo,
  };
}

function Time() {
  const [now, set] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => set(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="flex items-center gap-2">
      <Clock3 size={15} />
      {now.toLocaleTimeString("en-GB")}
    </span>
  );
}

function App() {
  const session = useSession();
  const { health, online, error, alert, s } = session;
  const [compact, toggle] = useState(false);
  const [settings, edit] = useState(false);
  const url = useLocation().pathname;
  const ctx = { ...session, settings: () => edit(true) };
  const linked = online && health?.sumo;
  return (
    <div className={compact ? "shell compact" : "shell"}>
      <aside>
        <div className="brand">
          <svg
            viewBox="0 0 36 36"
            width="34"
            height="34"
            aria-label="JunctionX logo"
          >
            <rect width="36" height="36" rx="8" fill="#245fec" />
            <path
              d="M13 5v8H5M23 5v8h8M13 31v-8H5M23 31v-8h8"
              fill="none"
              stroke="white"
              strokeWidth="3.3"
            />
            <circle cx="18" cy="18" r="2.3" fill="white" />
          </svg>
          <strong>JunctionX</strong>
        </div>
        <nav>
          <small>Workspace</small>
          {pages.map(([path, name, Icon]) => (
            <NavLink key={path} to={path} title={name}>
              <Icon size={18} />
              <span>{name}</span>
            </NavLink>
          ))}
        </nav>
        <div className="system mt-auto">
          <Server size={17} />
          <div>
            <b>Local server</b>
            <span>
              <i className={online ? "green" : ""} />
              {online ? "Connected" : "Reconnecting"}
            </span>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <button
            className="plain"
            aria-label="Toggle sidebar"
            onClick={() => toggle(!compact)}
          >
            <PanelLeft />
          </button>
          <em /> Workspace <ChevronRight size={14} />
          <b>{pages.find((p) => p[0] === url)?.[1] || "Overview"}</b>
          <div className="ml-auto flex items-center gap-4">
            <span className={"pill " + (linked ? "good" : "")}>
              <i />
              {!online
                ? "Disconnected"
                : linked
                  ? "SUMO " + (session.active ? "connected" : "ready")
                  : "SUMO unavailable"}
            </span>
            <em />
            <Time />
            <em />
            <button
              className="plain"
              title="Simulation settings"
              onClick={() => edit(true)}
            >
              <Settings2 />
            </button>
          </div>
        </header>
        <div className="workspace">
          {health && !health.sumo && (
            <div className="notice">
              SUMO unavailable. Install eclipse-sumo in .venv or set SUMO_HOME,
              then restart the server.
            </div>
          )}
          {(error || s.error || (health && !health.model)) && (
            <div className="notice">
              {error ||
                s.error ||
                "Forecast models unavailable. Train the models and restart FastAPI."}
              {error && (
                <button onClick={() => alert("")}>
                  <X />
                </button>
              )}
            </div>
          )}
          <Routes>
            <Route path="/live" element={<Live {...ctx} />} />
            <Route path="/analytics" element={<Analytics {...ctx} />} />
            <Route path="/predictions" element={<Predictions {...ctx} />} />
            <Route path="*" element={<Overview {...ctx} />} />
          </Routes>
        </div>
      </main>
      {settings && <Settings {...ctx} close={() => edit(false)} />}
    </div>
  );
}
function Settings({
  cfg,
  change,
  rates,
  close,
  busy,
}: Context & { close: () => void }) {
  const [draft, set] = useState({
    ...cfg,
    rates: cfg.rates || rates[cfg.scenario],
  });
  return (
    <dialog open>
      <div className="bar">
        Simulation settings
        <button onClick={close}>
          <X />
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          change(draft);
          close();
        }}
      >
        <article>
          <h3>{names[draft.scenario]} · Arrivals per hour</h3>
          <div className="grid grid-cols-4 gap-3">
            {directions.map((d, i) => (
              <label key={d}>
                {d}
                <input
                  type="number"
                  min={0}
                  max={2400}
                  required
                  value={draft.rates?.[i] ?? 0}
                  onChange={(e) =>
                    set({
                      ...draft,
                      rates: draft.rates?.map((v, j) =>
                        j === i ? +e.target.value : v,
                      ),
                    })
                  }
                />
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4 mt-4">
            {(
              [
                ["speed_limit", "Speed limit (m/s)", 5, 30],
                ["threshold", "Long wait (s)", 1, 3600],
                ["disparity", "Wait gap limit (s)", 0, 3600],
                ["uncertainty", "Uncertainty weight", 0, 100],
                ["fairness", "Fairness weight", 0, 100],
                ["excessive", "Long wait weight", 0, 100],
                ["terminal", "End queue weight", 0, 100],
              ] as const
            ).map(([k, label, min, max]) => (
              <label key={k}>
                {label}
                <input
                  type="number"
                  step={k === "threshold" ? 1 : 0.01}
                  min={min}
                  max={max}
                  required
                  value={draft[k]}
                  onChange={(e) => set({ ...draft, [k]: +e.target.value })}
                />
              </label>
            ))}
          </div>
          <label className="flex items-center gap-2 my-4">
            <input
              type="checkbox"
              checked={draft.gui}
              onChange={(e) => set({ ...draft, gui: e.target.checked })}
            />
            Open SUMO-GUI for debugging
          </label>
          <button className="primary w-full" disabled={busy}>
            {busy ? "Finish session to apply settings" : "Apply to next run"}
          </button>
        </article>
      </form>
    </dialog>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
