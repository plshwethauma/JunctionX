$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $project
$pythonExe = Join-Path $project '.venv\Scripts\python.exe'

if (!(Test-Path -LiteralPath $pythonExe)) {
    py -3.14 -m venv .venv
    if ($LASTEXITCODE -ne 0) { throw 'Create .venv with Python 3.14 x64 first.' }
}
& $pythonExe -c "import importlib.util as u,sys; sys.exit(int(any(u.find_spec(p) is None for p in ['fastapi','sumo','traci','xgboost','sklearn','pandas','uvicorn','websockets','dotenv'])))"
if ($LASTEXITCODE -ne 0) {
    & $pythonExe -m pip install -r backend\requirements.txt
    if ($LASTEXITCODE -ne 0) { throw 'Python installation failed.' }
}
if (!(Test-Path 'frontend\node_modules\.bin\vite.cmd')) {
    npm.cmd --prefix frontend ci
    if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
}

$server = Start-Process -FilePath $pythonExe -ArgumentList '-m','uvicorn','backend.main:app','--host','127.0.0.1','--port','8000' -WorkingDirectory $project -PassThru -WindowStyle Hidden -RedirectStandardError "$project\backend.log"
try {
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        if ($server.HasExited) { throw 'FastAPI exited. Check backend.log and port 8000.' }
        try {
            $health = Invoke-RestMethod 'http://127.0.0.1:8000/api/health' -TimeoutSec 2
            if ($health.sumo) { break }
        } catch { Start-Sleep -Milliseconds 500 }
    }
    if (!$health.sumo) { throw 'SUMO was unavailable. Check backend.log or SUMO_HOME.' }
    Write-Host 'Open http://127.0.0.1:5173/ in your browser. Ctrl+C ends the session.'
    npm.cmd --prefix frontend run dev -- --host 127.0.0.1
} finally {
    if (!$server.HasExited) {
        # Windows venv launchers can own both the interpreter and a SUMO child.
        taskkill.exe /PID $server.Id /T /F | Out-Null
    }
}
