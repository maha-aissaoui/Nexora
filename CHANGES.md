# Frontend workflows and executions

## Files created or modified

- `frontend/docs/workflows-api.md` — records the proposed workflow, suggestion, execution, and approval contract. Every field and status remains subject to confirmation by Person 2.
- `frontend/src/api/workflows.js` — workflow and incident-suggestion HTTP functions and response normalizers.
- `frontend/src/api/executions.js` — execution list/detail/create/approve functions and strict normalizers.
- `frontend/src/api/client.js` — adds JSON POST support and endpoint-unavailable handling.
- `frontend/src/api/mock.js` — development-only proposed-contract samples; never used as a fallback for live failures.
- `frontend/src/api/workflows.test.js` — workflow normalization tests.
- `frontend/src/api/executions.test.js` — execution normalization and UTC timestamp tests.
- `frontend/src/domain/workflows.js` — workflow mode labels and execution filtering/sorting helpers.
- `frontend/src/domain/workflows.test.js` — execution domain helper tests.
- `frontend/src/pages/ModulePage.jsx` — replaces the module placeholder with workflow and execution list/detail pages.
- `frontend/src/components/incidents/SuggestedWorkflows.jsx` — compatible suggestions, history rate when available, confirmation, approval, conflict, and feedback states.
- `frontend/src/pages/IncidentDetailPage.jsx` — passes incident data to suggestions and links to executions filtered by incident.
- `frontend/src/App.jsx` — adds workflow and execution detail routes.
- `frontend/src/config/env.js` — permits the Node stub server to load config when Vite’s `import.meta.env` is absent.
- `frontend/dev/stub-server.mjs` — adds development workflow/suggestion/execution routes and an RH active-workflow conflict check.
- `backend/main.py` — changes the CORS `allow_methods` list from `GET` to `GET, POST`, allowing the frontend’s execution create and approval requests. This is the only backend logic line changed. The file also drops trailing whitespace at EOF.
- `CHANGES.md` — implementation notes and run instructions.

## API endpoints used

Existing incident reads:

- `GET /api/incidents/{id}`

Proposed endpoints, documented in `frontend/docs/workflows-api.md`:

- `GET /api/workflows`
- `GET /api/workflows/{workflow_id}`
- `GET /api/incidents/{incident_id}/workflow-suggestions`
- `GET /api/executions`
- `GET /api/executions/{execution_id}`
- `POST /api/executions`
- `POST /api/executions/{execution_id}/approve`

The browser calls only the central backend. It never calls the Ubuntu agent or contains its token.

## Still depends on Person 2

The workflow, suggestion, and execution endpoints and their schemas do not exist in the backend yet. Person 2 must confirm the proposed field names, execution-mode and status values, action IDs, and route shapes; implement the endpoints; enforce compatibility, authorization, and RH mutual exclusion; and keep execution result separate from verification. An incident should only become `RESOLVED` after successful verification. Live mode intentionally shows the endpoint-unavailable state until these endpoints are implemented.

## Run locally

In `frontend/`, start the stub server with `npm run stub` (port 8000), then start the frontend with `npm run dev` (port 5173). The Vite proxy uses the stub by default. Stub responses are development samples. To use the built-in mock mode instead, set `VITE_USE_MOCKS=true` before `npm run dev`; the UI displays a “Sample data” label.

Validation run: `npm run lint`, `npm test`, and `npm run build` from `frontend/`. The browser screenshot check was blocked because the computer-use browser host was unavailable.
