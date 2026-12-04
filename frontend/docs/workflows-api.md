# Integrated workflow API contract

This frontend follows the Person 2 FastAPI implementation currently integrated in `backend/`. It does not use the earlier proposed route shapes.

## Workflows

- `GET /api/workflows` → array of workflow documents.
- `GET /api/workflows/{workflow_id}` → one workflow document.

Workflow fields are `workflow_id`, `name`, integer `version`, boolean `enabled`, `mode` (`SUGGESTION`), `trigger` (`service`, `type`), and ordered `steps` (`action`, `params`). Step actions are the backend's predefined action identifiers. Workflow records have no separate execution-mode field; executions created by this API require approval.

## Incident suggestions

- `GET /api/suggestions/incident/{incident_mongo_id}` → an envelope with `incident_id`, `incident_mongo_id`, and `suggestions`. For an open incident it also returns `service`, `type`, and `status`.
- Each suggestion has `workflow_id`, `workflow_version`, `name`, `description`, `mode`, `reason`, and `requires_approval`.

The backend returns an empty `suggestions` array for incidents that are not open. It does not currently return historical success rates or an execution ID to approve from the suggestion itself.

## Executions

- `GET /api/executions` → array of execution documents.
- `GET /api/executions/{execution_id}` → one execution document.
- `POST /api/executions` body `{ workflow_id, incident_id }` → an execution in `PENDING_APPROVAL`. `incident_id` is the displayed incident identifier such as `INC-…`; it may be null for a manual backend invocation.
- `POST /api/executions/{execution_id}/approve` body `{}` → the approved execution after its workflow steps run.

Execution fields are `execution_id`, `workflow_id`, `workflow_version`, `incident_id`, `status`, `steps`, `notification`, `created_at`, `started_at`, and `finished_at`. Step fields are `action`, `params`, `status`, `result`, and `checked_at`. Statuses implemented by the engine are `PENDING_APPROVAL`, `RUNNING`, `SUCCEEDED`, `FAILED`, and `REJECTED`.

The current execution response has no separate verification outcome or historical success-rate field. The UI keeps verification distinct and labels it as not returned by the backend. Dates without a timezone suffix are parsed as UTC. The browser communicates only with the central backend, never the Ubuntu agent.
