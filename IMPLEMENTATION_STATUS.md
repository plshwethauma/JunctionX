# Implementation status

The local closed-loop application is implemented and tested on Windows x64. See [README](README.md) for setup, measurements and the portfolio demo.

| Area | Verified outcome |
|---|---|
| Intersection | Built the SUMO network with netconvert, ran the standalone file and verified movement through TraCI. Four induction loops measure upstream arrivals. |
| Signals | Exercised all 51 default green splits with yellow and all-red transitions. All three controllers drove real SUMO runs. |
| Forecasting | Generated 6,400 samples across 25 simulation runs. Saved three quantile models and measured [held-out performance](models/metrics.json). Replayed the held-out peak scenario and matched all 256 labels. |
| Optimization | Checked queue updates, feasibility, waiting disparity, excessive waiting priority, forecast fallback and sensitivity to upper-quantile demand. |
| Workstation | Started both services via [PowerShell](scripts/start.ps1). Exercised start, speed, surge, pause, resume, stop, forecast and decision views, history, comparison and CSV download with headless Chrome. [Screenshots](docs/overview.png) use real sessions. |
| Storage | Verified SQLite history after service restart. Replayed the same 600 s schedule through three controllers and exported [the results](docs/comparison.csv). |
| Checks | 9 Pytest tests passed. A 240-second Chrome session completed and survived a browser reload. All four pages fit a 390 px viewport. ESLint, TypeScript and the Vite production build passed. pip check and Ruff import and correctness checks passed. |

The API test client emitted an HTTPX deprecation warning. The production bundle produced a size advisory for the main JavaScript chunk. The headless SUMO backend and Canvas view were exercised. The optional SUMO-GUI debug window and installation on a separate Windows machine remain unverified.
