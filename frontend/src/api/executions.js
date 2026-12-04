import { getJson, postJson, ApiError } from './client.js';
import { config } from '../config/env.js';
import { parseUtc, isValidDate } from '../lib/time.js';
import * as mock from './mock.js';
const invalid = (m) => new ApiError('invalid', m);
function date(v, field) { const d = parseUtc(v); if (!isValidDate(d)) throw invalid(`Execution ${field} is invalid.`); return d; }
export function normalizeExecution(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || typeof raw.id !== 'string' || typeof raw.status !== 'string' || typeof raw.workflow_id !== 'string' || typeof raw.workflow_name !== 'string' || typeof raw.incident_id !== 'string' || typeof raw.target_service !== 'string' || !Array.isArray(raw.steps)) throw invalid('Execution data is malformed.');
  if(raw.verification!==null&&raw.verification!==undefined&&(typeof raw.verification!=='object'||Array.isArray(raw.verification)||typeof raw.verification.status!=='string'||(raw.verification.message!==undefined&&typeof raw.verification.message!=='string')))throw invalid('Execution verification is malformed.');
  return { id: raw.id, status: raw.status, workflowId: raw.workflow_id, workflowName: raw.workflow_name, incidentId: raw.incident_id, targetService: raw.target_service, startedAt: date(raw.started_at, 'started_at'), completedAt: raw.completed_at ? date(raw.completed_at, 'completed_at') : null, verification: raw.verification??null, steps: raw.steps.map((s,i)=>{if(!s||typeof s.label!=='string'||typeof s.status!=='string'||(s.result!==undefined&&typeof s.result!=='string'))throw invalid(`Execution step ${i+1} is malformed.`);return {label:s.label,status:s.status,startedAt:s.started_at?date(s.started_at,'step started_at'):null,completedAt:s.completed_at?date(s.completed_at,'step completed_at'):null,result:s.result??''};}) };
}
export async function listExecutions({ signal } = {}) { const data = config.useMocks ? await mock.listExecutions() : await getJson('/executions', { signal }); if (!Array.isArray(data)) throw invalid('Expected executions to be an array.'); return data.map(normalizeExecution); }
export async function getExecution(id, { signal } = {}) { return normalizeExecution(config.useMocks ? await mock.getExecution(id) : await getJson(`/executions/${encodeURIComponent(id)}`, { signal })); }
export async function createExecution({ workflowId, incidentId }, { signal } = {}) { const raw=config.useMocks?await mock.createExecution({workflowId,incidentId}):await postJson('/executions',{workflow_id:workflowId,incident_id:incidentId},{signal}); return normalizeExecution(raw); }
export async function approveExecution(id, { signal } = {}) { const raw=config.useMocks?await mock.approveExecution(id):await postJson(`/executions/${encodeURIComponent(id)}/approve`,{},{signal}); return normalizeExecution(raw); }
