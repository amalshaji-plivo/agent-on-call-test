# Agent On-Call React Crash Demo

This is a small React app for exercising the Agent On-Call hosted SDK script.

Run it through the root compose stack:

```bash
docker compose up --build
```

Then open:

- Demo UI: http://localhost:5173
- Agent On-Call: http://localhost:8790

Open the demo UI, sign in with `test` / `test`, then click the "Crashing Page" tab to trigger a crash. The SDK script loads from the Agent On-Call backend and ships the crash bundle automatically (no extension required).
