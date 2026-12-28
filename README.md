# JunctionX

A Windows traffic simulation workstation for comparing fixed-time, vehicle-actuated and predictive signals at a four-way junction. A queue on a busy road can justify a longer green, but the extra time also delays the crossing road. This project makes that trade-off visible, from the upstream detector readings to the green times SUMO actually executes.

![Overview during a predictive SUMO session](docs/overview.png)

## Run on Windows

Tested on Windows x64 with Python 3.14.2, Node 24.13, npm 11 and SUMO 1.29. Install 64-bit Python 3.14 with the Python launcher and Node.js 24 with npm. Run commands from the repository root in PowerShell. The network, example schedule, dataset and trained models are included. The first installation needs access to PyPI and npm. Simulation and inference run locally.

```powershell
powershell.exe -NoProfile -File .\scripts\start.ps1
```

Open [the workstation](http://127.0.0.1:5173/) after both services start. The script creates a local environment and installs missing dependencies. Stop the simulation before closing the PowerShell session with Ctrl+C. The server uses ports 8000 and 5173. Check `backend.log` if startup fails.

### A two-minute walkthrough

1. In **Live Control**, select **Peak hour**, **Intelligent predictive** and **10×**. Start the simulation. Select a car to see its SUMO ID, lane, speed and cumulative stopped time. Use zoom or expand the map.
2. Watch **Overview** as the queue grows. The first cycle starts with 35 seconds per axis. In **Live Control**, select an axis and click **Add surge** to request extra vehicles for 30 simulated seconds.
3. After 80 simulated seconds, open **Predictions**. Inspect the chosen split and expand the candidates. Realized detector counts appear 80 seconds after each prediction.
4. Stop the session. Open **Analytics**, choose **Uneven demand**, seed 42 and 600 seconds, then run the comparison. Select a metric and download the CSV. Comparisons use one route schedule across all three controllers and run as fast as SUMO permits.

### Manual installation and verification

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
npm.cmd --prefix frontend ci
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe -c "from backend.config import binary; import subprocess; print(binary()); subprocess.run([binary(), '--version'], check=True)"
.\.venv\Scripts\python.exe -m backend.simulation.engine
```

The last command opens TraCI, prints the four controlled lanes and samples actual traffic over 80 seconds. The `eclipse-sumo` wheel provides SUMO and netconvert. For a separate installation, copy `.env.example` to `.env` and set `SUMO_HOME` to the directory containing `bin` and `data`. Keep SUMO and TraCI versions matched. The settings dialog can launch SUMO-GUI for debugging.

Start one backend worker in the first terminal.

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Open a second terminal at the repository root.

```powershell
npm.cmd --prefix frontend run dev -- --host 127.0.0.1
```

[Health and trained metrics](http://127.0.0.1:8000/api/health) · [Interactive API](http://127.0.0.1:8000/docs) · [Frontend](http://127.0.0.1:5173/)

### Tests and build

```powershell
.\.venv\Scripts\python.exe -m pytest backend\tests -q
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
```

The tests run SUMO, exercise the API and WebSocket, check route reproducibility, all 51 default splits, forecast ordering, detector counts, completed targets, queue evolution, fairness, missing forecasts, comparison export and SQLite persistence. They use temporary storage.

## How the system works

```mermaid
flowchart TD
    UI[React, TypeScript, Vite, Tailwind] <-->|REST and WebSocket| API[FastAPI and Pydantic]
    API --> Worker[Single simulation worker]
    Worker -->|Seeded routes and one-second steps| SUMO[Eclipse SUMO]
    SUMO -->|TraCI subscriptions and induction loops| Obs[Vehicles, arrivals, queues, signals]
    Obs -->|Five-second updates| XGB[XGBoost arrival quantiles]
    XGB --> Cases[Four demand cases]
    Cases --> Opt[NumPy green allocation]
    Obs --> Opt
    Obs --> Baselines[Fixed-time or vehicle-actuated]
    Baselines --> Signal[Six-phase signal executor]
    Opt --> Signal
    Signal -->|TraCI light states| SUMO
    Obs -->|Live frames| API
    Worker --> DB[(SQLite summaries)]
    Worker --> Logs[Routes, observations, predictions and decisions]
```

The background worker owns one TraCI connection. Closing a browser tab leaves the worker running. Reopening the workstation subscribes to its latest snapshot. React draws the 600 × 600 metre coordinate system on Canvas, interpolating between measured positions of matching vehicle IDs. The streetscape is schematic. ECharts renders queue, forecast and comparison data.

### Demand and observation

The four approximately 300 m approaches have one inbound and one outbound lane. Each vehicle continues straight. A seeded Bernoulli draw schedules at most one vehicle per second per entrance. The default speed limit is 13.89 m/s. Settings accepts individual rates in **N, S, E, W** order.

| Scenario | North | South | East | West |
|---|---:|---:|---:|---:|
| Normal traffic | 400 | 400 | 400 | 400 |
| Peak hour | 800 | 800 | 800 | 800 |
| Uneven demand | 900 | 900 | 150 | 150 |
| Traffic surge | 400 | 400 | 400 → 1,300 → 400 | 400 → 1,300 → 400 |
| Low traffic | 150 | 150 | 150 | 150 |

Rates are requested vehicles/hour. The scheduled surge runs from 33% to 66% of the session. A manual surge requests one extra car per selected approach every three seconds. Actual insertions depend on available space. Upstream loops count unique vehicle IDs 15 m from each entrance. A departure from an approach is the first transition off its inbound lane. The collector records lane, SUMO position and angle, speed, approach and cumulative seconds below 0.1 m/s for each vehicle.

![Live controls and observed approach counts](docs/live.png)

### Training and evaluation

The supplied [training CSV](data/training.csv) has 6,400 examples from 25 seeded SUMO runs of 400 seconds each. It covers all five scenarios, using fixed and actuated control. Runs with seeds 101–104 train the models. Seed 105 holds out one complete run per scenario. Overlapping windows stay within their split.

Every five seconds, each approach contributes its direction, speed, queue, vehicle count, current signal, red duration, recent arrival counts, trend and rolling statistics. The target counts detector arrivals during the **following 80 seconds**. The route schedule and future observations are excluded from inference.

Three XGBoost quantile regressors estimate Q10, Q50 and Q90. Inference clamps counts to zero and sorts the quantiles. Width is Q90 minus Q10. The five held-out runs yielded the following [saved evaluation](models/metrics.json).

| Measure | Result |
|---|---:|
| Mean absolute error of Q50 (MAE) | 3.70 vehicles |
| RMSE of Q50 | 5.26 vehicles |
| Q10–Q90 empirical coverage | 79.30% |
| Average interval width | 11.98 vehicles |

![Forecast interval, realized arrivals and optimization decision](docs/predictions.png)

Regenerate the SUMO files, observed dataset and model artifacts in order with the server stopped. These commands replace the corresponding generated files. Restart FastAPI after training.

```powershell
.\.venv\Scripts\python.exe -m backend.simulation.network_builder
.\.venv\Scripts\python.exe -m backend.simulation.scenario_generator
.\.venv\Scripts\python.exe -m backend.prediction.dataset_builder
.\.venv\Scripts\python.exe -m backend.prediction.train
```

### Signal policy

Each cycle runs north–south green, 3 s yellow, 2 s all-red, east–west green, 3 s yellow and 2 s all-red. The 80-second cycle leaves 70 seconds of green. Each axis gets 10–60 seconds. The executor checks each split and always inserts both transitions. Request validation rejects infeasible timings. The continuous red limit defaults to 70 seconds. These are simulation settings.

- **Fixed-time** divides green equally.
- **Vehicle-actuated** uses the current queues and the last 20 seconds of upstream counts to divide green by measured pressure.
- **Intelligent predictive** starts balanced, then evaluates 51 integer splits at each cycle boundary. It uses the preceding observations and most recent forecast. A failed optimization returns a balanced split and records the reason.

The optimizer models median demand, high north–south demand, high east–west demand and high demand everywhere. It spreads each 80-second forecast uniformly and evaluates all splits with NumPy. Each second it updates each queue with `max(0, queue + arrivals − green capacity)`. Estimated capacity is 0.492 vehicles per green second per lane, measured on fully green, queued five-second training observations.

The minimum eligible score combines median cumulative delay, worst scenario delay, predicted approach wait disparity, outstanding service for vehicles already waiting at least 120 seconds, and the end queue. Vehicle counts and cycle length normalize the terms. Settings exposes the weights and wait thresholds. The default predicted wait gap limit is 45 seconds. If every split exceeds it, the optimizer keeps the smallest achievable gap and records the relaxation. The decision inspector shows alternatives, excluded splits, optimization time and the split before fairness adjustments.

## Example comparison

The [CSV downloaded from Analytics](docs/comparison.csv) came from a 600-second uneven-demand replay with seed 42 and the default settings. The actuated controller gave the shortest average wait. The predictive controller reduced the approach wait gap by about 12 seconds relative to fixed-time and had the lowest 95th-percentile wait.

| Metric | Fixed-time | Vehicle-actuated | Predictive |
|---|---:|---:|---:|
| Mean wait (s) | 19.88 | 5.87 | 7.70 |
| Mean total queue (vehicles) | 11.00 | 3.25 | 4.26 |
| Peak total queue | 34 | 22 | 22 |
| Completed-trip time (s) | 73.69 | 54.79 | 57.74 |
| Throughput (veh/h) | 1,842 | 1,920 | 1,926 |
| P95 wait (s) | 49 | 30 | 28 |
| Approach wait gap (s) | 22.54 | 19.22 | 10.51 |
| Unfinished vehicles | 47 | 29 | 31 |

![Controller comparison and saved results](docs/analytics.png)

**Metric definitions.** Wait includes cumulative stopped time for all inserted vehicles through the last observed second, including unfinished vehicles. Wait gap is the range of nonempty origin means. Queue length sums stopped vehicles on incoming lanes. Processed vehicles have reached the end of their route. Throughput uses junction entries per simulated hour. Travel time includes completed trips only. Unfinished counts inserted vehicles still on the network. In oversaturated traffic some scheduled vehicles can remain outside the network.

## Code and storage

- `backend/simulation` owns demand, TraCI, the phase executor, collector and worker. The controller baselines, prediction code and optimizer live under `backend/controllers`, `backend/prediction` and `backend/optimization`.
- `frontend/src` contains four React Router pages, the WebSocket session, typed telemetry, ECharts views and Canvas rendering.
- `sumo/` contains editable network inputs, compiled network, induction loops, example routes and the standalone configuration.
- `results/sessions.sqlite` persists settings, summaries and comparisons across restarts. `results/<id>/` holds the route schedule and per-controller observation, decision and prediction files. Observations include vehicle snapshots and manual surge insertions. These local results can grow with run length.
- `GET /api/history` loads saved summaries. Use `GET /api/export/{id}` for live or comparison CSV. `POST /api/compare` returns a job ID for `GET /api/compare/{id}`. The live stream is `/ws/simulation`.

### Example API session

```powershell
$request = @{scenario='uneven'; controller='predictive'; seed=42; speed=10; duration=400} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/simulation/start -Body $request -ContentType 'application/json'
Invoke-RestMethod http://127.0.0.1:8000/api/simulation/decisions
```

For example, set `rates` to `[900,900,150,150]` to supply custom arrival rates. The API accepts a nested `timing` object with `cycle`, `minimum`, `maximum`, `yellow`, `clearance` and `red_limit`. The trained horizon stays at 80 seconds. The local workstation supports one live session or one comparison at a time. Use a single Uvicorn worker.

## Limitations and next steps

The scenario represents a single straight-through intersection. The 25-run dataset is small and the forecast interval has empirical coverage only. The optimizer approximates queues with constant arrival and discharge rates. The first cycle is balanced, and extreme demand can still produce long individual waits. Results depend on seed, congestion, horizon and stopping time. This is a student simulation for exploring signal control.

Useful extensions include calibrating discharge separately by approach, adding more held-out surge runs and collecting longer observation windows for demand shifts.
