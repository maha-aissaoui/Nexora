import { getJson, postJson, ApiError } from './client.js';
import { config } from '../config/env.js';
import { parseUtc, isValidDate } from '../lib/time.js';
import { getWorkflow, listWorkflows, normalizeWorkflow } from './workflows.js';
import * as mock from './mock.js';

const invalid = (message) => new ApiError('invalid', message);
const text = (value) => typeof value === 'string' && value.trim();
const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
function date(value, field) {
  if (!text(value)) throw invalid(`Execution ${field} is invalid.`);
  const parsed = parseUtc(value);
  if (!isValidDate(parsed)) throw invalid(`Execution ${field} is invalid.`);
  return parsed;
}

export function normalizeExecution(raw, workflow = null) {
  if (!object(raw) || !text(raw.execution_id) || !text(raw.status) || !text(raw.workflow_id) || !Array.isArray(raw.steps)) throw invalid('Execution data is malformed.');
  if (raw.incident_id !== null && raw.incident_id !== undefined && !text(raw.incident_id)) throw invalid('Execution incident_id is malformed.');
  const createdAt = date(raw.created_at, 'created_at');
  const steps = raw.steps.map((step, index) => {
    if (!object(step) || !text(step.action) || !text(step.status) || !object(step.params ?? {}) || !object(step.result ?? {})) throw invalid(`Execution step ${index + 1} is malformed.`);
    return { label: step.action.replaceAll('_', ' '), action: step.action, status: step.status, startedAt: null, completedAt: step.checked_at ? date(step.checked_at, 'step checked_at') : null, result: JSON.stringify(step.result ?? step.params ?? {}) };
  });
  return {
    id: raw.execution_id, status: raw.status, workflowId: raw.workflow_id,
    workflowName: workflow?.name ?? raw.workflow_name ?? raw.workflow_id,
    workflowVersion: raw.workflow_version ?? workflow?.version ?? null,
    incidentId: raw.incident_id ?? null, targetService: workflow?.targetService ?? raw.target_service ?? '',
    startedAt: raw.started_at ? date(raw.started_at, 'started_at') : createdAt,
    completedAt: raw.finished_at ? date(raw.finished_at, 'finished_at') : null,
    createdAt, verification: null, notification: typeof raw.notification === 'string' ? raw.notification : null, steps,
  };
}

export async function listExecutions({ signal } = {}) {
  const [raw, workflows] = config.useMocks
    ? await Promise.all([mock.listExecutions(), mock.listWorkflows()])
    : await Promise.all([getJson('/executions', { signal }), listWorkflows({ signal })]);
  if (!Array.isArray(raw)) throw invalid('Expected executions to be an array.');
  const byId = new Map(workflows.map((workflow) => [workflow.id, workflow]));
  return raw.map((execution) => normalizeExecution(execution, byId.get(execution.workflow_id)));
}

async function relatedWorkflow(id, signal) {
  try { return config.useMocks ? await mock.getWorkflow(id).then(normalizeWorkflow) : await getWorkflow(id, { signal }); }
  catch (error) { if (error?.status === 404) return null; throw error; }
}

export async function getExecution(id, { signal } = {}) {
  const raw = config.useMocks ? await mock.getExecution(id) : await getJson(`/executions/${encodeURIComponent(id)}`, { signal });
  const workflow = await relatedWorkflow(raw.workflow_id, signal);
  return normalizeExecution(raw, workflow);
}

export async function createExecution({ workflowId, incidentId }, { signal } = {}) {
  const raw = config.useMocks
    ? await mock.createExecution({ workflowId, incidentId })
    : await postJson('/executions', { workflow_id: workflowId, incident_id: incidentId }, { signal });
  return normalizeExecution(raw, await relatedWorkflow(workflowId, signal));
}

export async function approveExecution(id, { signal } = {}) {
  const raw = config.useMocks
    ? await mock.approveExecution(id)
    : await postJson(`/executions/${encodeURIComponent(id)}/approve`, {}, { signal });
  return normalizeExecution(raw, await relatedWorkflow(raw.workflow_id, signal));
}

export async function rejectExecution(id, { signal } = {}) {
  const raw = config.useMocks
    ? await mock.rejectExecution(id)
    : await postJson(`/executions/${encodeURIComponent(id)}/reject`, {}, { signal });
  return normalizeExecution(raw, await relatedWorkflow(raw.workflow_id, signal));
}
