# Frontend workflows and executions

## Files created or modified

- `frontend/docs/workflows-api.md` — documents the API schema implemented by Person 2's integrated backend.
- `frontend/src/api/workflows.js` — workflow and suggestion HTTP calls with normalizers for the implemented fields.
- `frontend/src/api/executions.js` — execution list/detail/create/approve calls and normalizers.
- `frontend/src/api/client.js` — adds JSON POST support and endpoint-unavailable handling.
- `frontend/src/api/mock.js` — development-only samples matching the implemented response schema.
- `frontend/src/api/workflows.test.js` — workflow normalizer tests.
- `frontend/src/api/executions.test.js` — execution normalization and UTC timestamp tests.
- `frontend/src/domain/workflows.js` — workflow labels and execution filtering/sorting helpers.
- `frontend/src/domain/workflows.test.js` — execution domain helper tests.
- `frontend/src/pages/ModulePage.jsx` — workflow and execution list/detail pages.
- `frontend/src/components/incidents/SuggestedWorkflows.jsx` — compatible suggestions, approval confirmation, conflict and feedback states.
- `frontend/src/pages/IncidentDetailPage.jsx` — passes incident data to suggestions and links to executions filtered by the displayed incident ID.
- `frontend/src/App.jsx` — adds workflow and execution detail routes.
- `frontend/src/config/env.js` — permits the Node stub server to load config when Vite's `import.meta.env` is absent.
- `frontend/dev/stub-server.mjs` — development routes matching the integrated FastAPI endpoints.
- `backend/main.py` — adds `POST` to CORS `allow_methods` for execution creation and approval. The only backend logic line changed; trailing whitespace at EOF was removed.
- `CHANGES.md` — implementation notes and run instructions.

## API endpoints used

- `GET /api/workflows`
- `GET /api/workflows/{workflow_id}`
- `GET /api/suggestions/incident/{incident_mongo_id}`
- `GET /api/executions`
- `GET /api/executions/{execution_id}`
- `POST /api/executions`
- `POST /api/executions/{execution_id}/approve`
- Existing incident reads: `GET /api/incidents` and `GET /api/incidents/{id}`

The browser communicates only with the central backend, never the Ubuntu agent.

## Backend limitations

This frontend follows the integrated Person 2 routes. The backend currently returns no historical success rate and no separate verification outcome, so the UI labels those fields as unavailable from the backend. The engine requires approval for executions. Confirm with Person 2 how RH workflow mutual exclusion is enforced; the UI displays conflicts returned as HTTP 409.

## Run locally

In `frontend/`, start the stub server with `npm run stub` (port 8000). In a second PowerShell window, set `$env:VITE_USE_STUBS='true'`, then run `npm run dev` (port 5173). The frontend labels stub responses as ?Sample data?. For built-in mocks, set `$env:VITE_USE_MOCKS='true'` before `npm run dev`.

Validation: `npm run lint`, `npm test`, and `npm run build` from `frontend/`. The browser screenshot check was blocked because the computer-use browser host was unavailable.
