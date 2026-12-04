# Workflow and execution API proposal

**PROPOSED, to be confirmed with Person 2.** This document describes the frontend integration contract; these routes are not currently implemented by the backend. JSON uses snake_case. Dates are ISO 8601 UTC (naive UTC timestamps are interpreted as UTC by the frontend). Unknown execution statuses are displayed as received.

## Workflows

- `GET /api/workflows` → array of workflow objects.
- `GET /api/workflows/{workflow_id}` → one workflow object.

Workflow object: `{ id, name, version, enabled, trigger, execution_mode, target_service, steps }`. `enabled` is boolean. `execution_mode` is `manual`, `approval`, or `automatic`. `steps` is ordered by `order`; each step is `{ order, action, label, description }`. Actions are identifiers for predefined backend actions, never commands.

## Suggestions

- `GET /api/incidents/{incident_id}/workflow-suggestions` → array of `{ workflow, compatible, success_rate, execution_id }`.
- `compatible` must be true and the workflow enabled. `success_rate` is null or a fraction from 0 to 1 based on historical executions. `execution_id` is optional and identifies an execution awaiting approval.

## Executions

- `GET /api/executions` → array of executions.
- `GET /api/executions/{execution_id}` → one execution.
- `POST /api/executions` body `{ workflow_id, incident_id }` → created execution.
- `POST /api/executions/{execution_id}/approve` body `{}` → updated execution.

Execution object: `{ id, status, workflow_id, workflow_name, incident_id, target_service, started_at, completed_at, verification, steps }`. Proposed statuses: `PENDING_APPROVAL`, `QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED`, `REJECTED`. Step fields: `{ label, status, started_at, completed_at, result }`. Verification is null or `{ status, message }`; only successful verification may resolve an incident. Execution outcome and verification outcome remain separate.

All fields, route names, status values, action identifiers, and response shapes are **PROPOSED, to be confirmed with Person 2**. The backend must enforce compatibility, RH workflow conflict exclusion, authorization, and verification. The browser never contacts the Ubuntu agent.
