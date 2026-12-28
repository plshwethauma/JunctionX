export const names: Record<string, string> = {
  normal: "Normal traffic",
  peak: "Peak hour",
  uneven: "Uneven demand",
  surge: "Traffic surge",
  low: "Low traffic",
  fixed: "Fixed-time",
  actuated: "Vehicle-actuated",
  predictive: "Intelligent predictive",
};
export const directions = ["N", "S", "E", "W"];
export const colors = ["#2865e8", "#13a886", "#ed962b", "#8961d6"];
export const clock = (n: number) =>
  [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
export const fmt = (n?: number, dec = 1) =>
  n == null
    ? "—"
    : n.toLocaleString("en-US", {
        maximumFractionDigits: dec,
        minimumFractionDigits: dec,
      });
export type Config = {
  scenario: string;
  controller: string;
  duration: number;
  seed: number;
  speed: number;
  rates?: number[];
  threshold: number;
  excessive: number;
  terminal: number;
  disparity: number;
  uncertainty: number;
  fairness: number;
  speed_limit: number;
  gui: boolean;
  timing?: { cycle: number };
};
export type Metrics = {
  processed: number;
  average_wait: number;
  average_queue: number;
  max_queue: number;
  travel: number;
  throughput: number;
  p95: number;
  disparity: number;
  unfinished: number;
};
export type Result = Metrics & { controller: string };
export type Run = {
  id: string;
  kind: string;
  status: string;
  config: Config;
  created: string;
  metrics?: Metrics;
  results?: Result[];
  time: number;
  error?: string;
};
export type Health = {
  sumo: boolean;
  model?: {
    mae: number;
    rmse: number;
    coverage: number;
    width: number;
    version: string;
  };
  busy: boolean;
  job?: Run;
};
export type Vehicle = {
  id: string;
  x: number;
  y: number;
  angle: number;
  wait: number;
  speed: number;
  lane: string;
  direction: string;
};
type Row = {
  count: number;
  queue: number;
  speed: number;
  wait: number;
  maximum: number;
  light: string;
  red: number;
  departures: number;
  arrivals: number;
};
type Quantiles = Record<
  string,
  { low: number; median: number; high: number; width: number }
>;
type Candidate = {
  ns: number;
  ew: number;
  delay: number;
  overdue_delay: number;
  worst: number;
  penalty: number;
  disparity: number;
  terminal: number;
  score: number;
  eligible: boolean;
};
export type Decision = Candidate & {
  reason: string;
  time: number;
  split: number[];
  runtime: number;
  influenced: boolean;
  relaxed: boolean;
  unrestricted: number;
  overdue: number;
  alternatives?: Candidate[];
  recent?: Record<string, number>;
};
export type State = {
  status: string;
  time: number;
  id?: string;
  config?: Config;
  speed?: number;
  vehicles?: Vehicle[];
  approaches?: Record<string, Row>;
  forecast?: Quantiles;
  predictions?: {
    time: number;
    forecast: Quantiles;
    actual?: Record<string, number>;
  }[];
  timeline?: number[][];
  decision?: Decision;
  signal?: {
    remaining: number;
    axis: string;
    index: number;
    plan: number[];
    lights: Record<string, string>;
  };
  metrics?: Metrics;
  surge?: [string, number];
  error?: string;
};
export type Point = { time: number; metrics: Metrics; queue: number };
export type Context = {
  s: State;
  cfg: Config;
  change: (p: Partial<Config>) => void;
  request: (path: string, body?: unknown, method?: string) => Promise<void>;
  health?: Health;
  history: Run[];
  points: Point[];
  rates: Record<string, number[]>;
  controllers: string[];
  online: boolean;
  active: boolean;
  busy: boolean;
  settings: () => void;
};
