import { getJson, ApiError } from './client.js';
import { config } from '../config/env.js';
import * as mock from './mock.js';

const invalid = (message) => new ApiError('invalid', message);
const text = (value, field) => {
  if (typeof value !== 'string' || !value.trim()) throw invalid(`Workflow field "${field}" is invalid.`);
  return value;
};
const object = (value) => value && typeof value === 'object' && !Array.isArray(value);

export function normalizeWorkflow(raw) {
  if (!object(raw) || typeof raw.enabled !== 'boolean' || !Array.isArray(raw.steps) || raw.steps.length < 1 || !object(raw.trigger)) throw invalid('Workflow data is malformed.');
  if (!Number.isInteger(raw.version) || raw.version < 1 || raw.mode !== 'SUGGESTION') throw invalid('Workflow version or mode is invalid.');
  const steps = raw.steps.map((step, index) => {
    if (!object(step) || typeof step.action !== 'string' || !object(step.params ?? {})) throw invalid(`Workflow step ${index + 1} is malformed.`);
    return { order: index + 1, action: step.action, label: step.action.replaceAll('_', ' '), description: '', params: step.params ?? {} };
  });
  return {
    id: text(raw.workflow_id, 'workflow_id'), name: text(raw.name, 'name'), version: String(raw.version), enabled: raw.enabled,
    mode: raw.mode, trigger: `${text(raw.trigger.type, 'trigger.type')} · ${text(raw.trigger.service, 'trigger.service')}`,
    triggerType: raw.trigger.type, targetService: raw.trigger.service, executionMode: 'approval', steps,
  };
}

export async function listWorkflows({ signal } = {}) {
  const data = config.useMocks ? await mock.listWorkflows() : await getJson('/workflows', { signal });
  if (!Array.isArray(data)) throw invalid('Expected workflow list to be an array.');
  return data.map(normalizeWorkflow);
}

export async function getWorkflow(id, { signal } = {}) {
  return normalizeWorkflow(config.useMocks ? await mock.getWorkflow(id) : await getJson(`/workflows/${encodeURIComponent(id)}`, { signal }));
}

export async function getIncidentSuggestions(incidentMongoId, { signal } = {}) {
  let data;
  if (config.useMocks) data = await mock.getIncidentSuggestions(incidentMongoId);
  else {
    try { data = await getJson(`/suggestions/incident/${encodeURIComponent(incidentMongoId)}`, { signal }); }
    catch (error) { if (error?.status === 404 && error.message === 'Not Found') throw new ApiError('not_available', 'The incident suggestion endpoint is not available yet.', { status: 404 }); throw error; }
  }
  return normalizeSuggestions(data);
}

export function normalizeSuggestions(data) {
  if (!object(data) || !Array.isArray(data.suggestions)) throw invalid('Suggestion response is malformed.');
  if (data.suggestions.length === 0 && data.service === undefined && data.type === undefined) return [];
  const service = text(data.service, 'service');
  const triggerType = text(data.type, 'type');
  return data.suggestions.map((suggestion) => {
    if (!object(suggestion) || suggestion.mode !== 'SUGGESTION' || suggestion.requires_approval !== true || !Number.isInteger(suggestion.workflow_version) || suggestion.workflow_version < 1) throw invalid('Suggestion authorization data is malformed.');
    const workflow = { id: text(suggestion.workflow_id, 'suggestions[].workflow_id'), name: text(suggestion.name, 'suggestions[].name'), version: String(suggestion.workflow_version), enabled: true, mode: 'SUGGESTION', trigger: `${triggerType} · ${service}`, triggerType, targetService: service, executionMode: 'approval', steps: [] };
    return { workflow, compatible: true, successRate: null, executionId: null, reason: typeof suggestion.reason === 'string' ? suggestion.reason : '', requiresApproval: true };
  });
}
