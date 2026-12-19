# chess-analyzer
Get your chess games from chess.com or lichess, see your stats and find your mistakes with Stockfish

## Run on Windows with Neon

Run these commands in PowerShell from the project root. For first-time setup, run

```powershell
python -m venv backend\.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
npm.cmd ci --prefix frontend
```

In the project root, create a private `.env` file with one line, `DATABASE_URL=` followed
by the full PostgreSQL connection string from Neon. Keep the SSL options. Git ignores
this file. Never put the connection string in the frontend.

Start the backend with `.\start-neon.ps1`. If PowerShell refuses to run scripts on your
machine, run `powershell -ExecutionPolicy Bypass -File .\start-neon.ps1` instead; it allows
this one run only and changes no setting. The first run creates the application tables
and a default profile in the selected database. It leaves local JSON data untouched.
All installations connected to this database share that profile.

In another terminal, run `npm.cmd run dev --prefix frontend -- --host 127.0.0.1`
and open [Chess Analyzer](http://127.0.0.1:5173). Stop each process with Ctrl+C.

To use the local JSON profile instead, leave `DATABASE_URL` unset in your shell and run
`.\backend\.venv\Scripts\python.exe -m uvicorn chess_analyzer.api.app:app --app-dir backend`
instead of the Neon script. Switching modes does not copy or sync data.

See [ROADMAP.md](docs/ROADMAP.md) for the plan.
