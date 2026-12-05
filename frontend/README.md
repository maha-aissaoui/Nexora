# Nexora frontend

React console for the Nexora monitoring platform: **Monitoring** and **Incident management**.
Workflows and Executions are navigation placeholders owned by the workflow module.

## Run it

```bash
cd frontend
npm install
cp .env.example .env        # optional, defaults work with a local backend
npm run dev                 # http://localhost:5173
```

The dev server proxies `/api/*` to `VITE_DEV_PROXY_TARGET` (default `http://localhost:8000`), so no CORS
setup is needed while developing. Start the FastAPI backend as described in the root README.

No MongoDB at hand? `npm run stub` starts a small stand-in backend on port 8000 that mirrors the real
contract (routes, filters, field names, naive UTC timestamps, 404s) using the sample data in
`src/api/sampleData.js`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with the `/api` proxy |
| `npm run build` / `npm run preview` | Production build / serve it on port 4173 (proxy included) |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (Vitest) |
| `npm run stub` | Stand-in backend for UI work |

## Configuration (`.env`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api` | API base. Use an absolute URL (e.g. `http://192.168.56.1:8000/api`) when the frontend is not served through the proxy; the backend must then allow that origin via `CORS_ORIGINS`. |
| `VITE_DEV_PROXY_TARGET` | `http://localhost:8000` | Where the dev/preview proxy forwards `/api`. |
| `VITE_USE_MOCKS` | `false` | `true` serves labelled sample data. It is never used as a fallback when a real request fails. |
| `VITE_POLL_INTERVAL_MS` | `15000` | Auto-refresh interval, `0` disables it. |

## API used

`GET /api/health`, `GET /api/incidents` (server-side filters: `service`, `type`, `status`),
`GET /api/incidents/{id}` (takes the Mongo `id`, not the `INC-...` display id).
Host, text search, date range, sorting and pagination run client-side because the backend does not offer them.

## How monitoring state is derived

The backend has no monitoring-state endpoint. Each component's state comes from its latest unresolved
(`OPEN` or `NEEDS_HUMAN`) incident, and the agent only probes HTTP when systemd reports the unit active:

| Incident type | State | systemd | Health check |
| --- | --- | --- | --- |
| `SERVICE_STOPPED` | Stopped | Inactive | Not checked |
| `HEALTH_CHECK_FAILED` | Degraded | Active (inferred) | HTTP error, e.g. 503 |
| `APP_UNREACHABLE` | Unreachable | Active (inferred) | No response |
| `JOB_FAILED` | Failed | Failed | Not applicable |
| none unresolved | No open incident | Not reported | Not reported |

"No open incident" is deliberately not called "Operational": the dashboard does not continuously probe healthy
services. When open service incidents exist, `GET /api/incidents` asks the authenticated Agent for a current systemd
state and HTTP health check; only a positive result resolves the incident. The Agent itself does not report recovery,
so absence of an incident does not prove current health.

## Structure

```
src/api/        HTTP client, typed errors, incident normalizer, mock mode, sample data
src/domain/     status/type metadata, state derivation, aggregation, filter/sort/paginate
src/hooks/      useResource (polling, keeps last good data), useStoredState
src/context/    shared polled incident feed and backend health
src/components/ layout (shell), ui (badges, states, pager), incidents, monitoring
src/pages/      Monitoring, Incidents, IncidentDetail, Settings, module placeholders
```

Integration point for the workflow module: `src/components/incidents/SuggestedWorkflows.jsx`.
