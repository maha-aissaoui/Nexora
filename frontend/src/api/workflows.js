import { getJson, ApiError } from './client.js';
import { config } from '../config/env.js';
import * as mock from './mock.js';

const invalid = (message) => new ApiError('invalid', message);
const required = (v, field) => { if (typeof v !== 'string' || !v.trim()) throw invalid(`Workflow field "${field}" is invalid.`); return v; };
export function normalizeWorkflow(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw invalid('A workflow is not an object.');
  if (typeof raw.enabled !== 'boolean' || !Array.isArray(raw.steps)) throw invalid('Workflow enabled and steps fields are invalid.');
  return { id: required(raw.id, 'id'), name: required(raw.name, 'name'), version: required(raw.version, 'version'), enabled: raw.enabled, trigger: required(raw.trigger, 'trigger'), executionMode: required(raw.execution_mode, 'execution_mode'), targetService: required(raw.target_service, 'target_service'), steps: raw.steps.map((s, i) => { if (!s || typeof s !== 'object' || !Number.isInteger(s.order) || typeof s.action !== 'string' || typeof s.label !== 'string') throw invalid(`Workflow step ${i + 1} is invalid.`); return { order: s.order, action: s.action, label: s.label, description: typeof s.description === 'string' ? s.description : '' }; }).sort((a,b)=>a.order-b.order) };
}
export async function listWorkflows({ signal } = {}) { const data = config.useMocks ? await mock.listWorkflows() : await getJson('/workflows', { signal }); if (!Array.isArray(data)) throw invalid('Expected workflow list to be an array.'); return data.map(normalizeWorkflow); }
export async function getWorkflow(id, { signal } = {}) { return normalizeWorkflow(config.useMocks ? await mock.getWorkflow(id) : await getJson(`/workflows/${encodeURIComponent(id)}`, { signal })); }
export async function getIncidentSuggestions(id, { signal } = {}) {
  let data;
  if (config.useMocks) data = await mock.getIncidentSuggestions(id);
  else { try { data = await getJson(`/incidents/${encodeURIComponent(id)}/workflow-suggestions`, { signal }); } catch (error) { if (error?.status === 404) throw new ApiError('not_available', 'Workflow suggestions are not available yet.', { status: 404 }); throw error; } }
  if (!Array.isArray(data)) throw invalid('Expected suggestions to be an array.');
  return data.map((s) => { const workflow = normalizeWorkflow(s.workflow); if (!s.compatible || !workflow.enabled || typeof s.compatible !== 'boolean') throw invalid('Suggestion compatibility is invalid.'); const successRate = s.success_rate; if (successRate !== null && (typeof successRate !== 'number' || successRate < 0 || successRate > 1)) throw invalid('Suggestion success rate is invalid.'); return { workflow, compatible: s.compatible, successRate, executionId: typeof s.execution_id === 'string' ? s.execution_id : null }; });
}
