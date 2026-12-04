// Local development API stub. It mirrors the currently integrated FastAPI
// workflow, suggestion, and execution response shapes. Sample data is never a
// fallback for a failed live backend request.
import { createServer } from 'node:http';
import { buildSampleIncidents } from '../src/api/sampleData.js';
import * as mock from '../src/api/mock.js';

const PORT = Number(process.env.PORT ?? 8000);
const demoRhIncidentAt = new Date().toISOString().replace('Z', '');
const incidents = [...buildSampleIncidents(), {
  id: '65f0a1b2c3d4e5f6a7b8c999', incident_id: 'INC-DEMO-RH01', host_id: 'nexora-vm-01',
  service: 'rh-service', type: 'SERVICE_STOPPED', observed_status: 'inactive', status: 'OPEN',
  observations: [{ at: demoRhIncidentAt, state: 'inactive', details: { systemd_state: 'inactive' } }],
  created_at: demoRhIncidentAt, last_seen_at: demoRhIncidentAt,
}];
let executions = await mock.listExecutions();

const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
const readBody = (req) => new Promise((resolve, reject) => {
  let body = '';
  req.on('data', (chunk) => { body += chunk; });
  req.on('end', () => { try { resolve(JSON.parse(body || '{}')); } catch (error) { reject(error); } });
  req.on('error', reject);
});

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://stub');
  if (req.method === 'GET' && url.pathname === '/api/health') return send(res, 200, { status: 'ok', service: 'FixOps Backend' });
  if (req.method === 'GET' && url.pathname === '/api/workflows') return send(res, 200, await mock.listWorkflows());

  const workflowMatch = url.pathname.match(/^\/api\/workflows\/([^/]+)$/);
  if (req.method === 'GET' && workflowMatch) {
    try { return send(res, 200, await mock.getWorkflow(decodeURIComponent(workflowMatch[1]))); }
    catch { return send(res, 404, { detail: 'Workflow not found' }); }
  }

  const suggestionMatch = url.pathname.match(/^\/api\/suggestions\/incident\/([^/]+)$/);
  if (req.method === 'GET' && suggestionMatch) {
    const incident = incidents.find((item) => item.id === decodeURIComponent(suggestionMatch[1]));
    if (!incident) return send(res, 404, { detail: 'Incident not found' });
    const workflows = await mock.listWorkflows();
    const suggestions = incident.status === 'OPEN' ? workflows.filter((workflow) => workflow.enabled && workflow.trigger.service === incident.service && workflow.trigger.type === incident.type).filter((workflow) => workflow.workflow_id !== 'WF-CONFIG-RECOVERY' || incident.observations.some((observation) => observation.details?.config_invalid === true)).map((workflow) => ({ workflow_id: workflow.workflow_id, workflow_version: workflow.version, name: workflow.name, description: '', mode: 'SUGGESTION', reason: `Incident ${incident.type} detected on ${incident.service}`, requires_approval: true })) : [];
    const response = { incident_id: incident.incident_id, incident_mongo_id: incident.id, suggestions };
    if (incident.status === 'OPEN') Object.assign(response, { service: incident.service, type: incident.type, status: incident.status });
    return send(res, 200, response);
  }

  if (req.method === 'GET' && url.pathname === '/api/executions') return send(res, 200, executions);
  const executionMatch = url.pathname.match(/^\/api\/executions\/([^/]+)$/);
  if (req.method === 'GET' && executionMatch) {
    const found = executions.find((execution) => execution.execution_id === decodeURIComponent(executionMatch[1]));
    return found ? send(res, 200, found) : send(res, 404, { detail: 'Execution not found' });
  }

  if (req.method === 'POST' && url.pathname === '/api/executions') {
    try {
      const input = await readBody(req);
      const [workflows] = await Promise.all([mock.listWorkflows()]);
      const workflow = workflows.find((item) => item.workflow_id === input.workflow_id && item.enabled);
      const incident = incidents.find((item) => item.incident_id === input.incident_id && item.status === 'OPEN');
      if (!workflow || !incident) return send(res, 404, { detail: 'Active workflow or open incident not found' });
      if (workflow.trigger.service !== incident.service || workflow.trigger.type !== incident.type) return send(res, 400, { detail: 'Workflow incompatible with this incident' });
      if (workflow.trigger.service === 'rh-service' && executions.some((item) => ['PENDING_APPROVAL', 'RUNNING'].includes(item.status) && workflows.some((candidate) => candidate.workflow_id === item.workflow_id && candidate.trigger.service === 'rh-service'))) return send(res, 409, { detail: 'Conflict: another RH workflow is still active.' });
      const execution = { execution_id: `exec-${Date.now()}`, workflow_id: workflow.workflow_id, workflow_version: workflow.version, incident_id: incident.incident_id, status: 'PENDING_APPROVAL', created_at: new Date().toISOString(), started_at: null, finished_at: null, notification: null, steps: [] };
      executions = [execution, ...executions];
      return send(res, 201, execution);
    } catch { return send(res, 400, { detail: 'Invalid execution request' }); }
  }

  const approvalMatch = url.pathname.match(/^\/api\/executions\/([^/]+)\/approve$/);
  if (req.method === 'POST' && approvalMatch) {
    const id = decodeURIComponent(approvalMatch[1]);
    const index = executions.findIndex((execution) => execution.execution_id === id && execution.status === 'PENDING_APPROVAL');
    if (index < 0) return send(res, 409, { detail: 'Execution not found or already processed' });
    const execution = executions[index];
    const workflow = await mock.getWorkflow(execution.workflow_id);
    const now = new Date().toISOString();
    execution.status = 'SUCCEEDED';
    execution.started_at = now;
    execution.finished_at = now;
    execution.steps = workflow.steps.map((step) => ({ ...step, status: 'SUCCEEDED', result: { sample: true }, checked_at: now }));
    return send(res, 200, execution);
  }

  if (req.method !== 'GET') return send(res, 405, { detail: 'Method Not Allowed' });

  if (url.pathname === '/api/health') return send(res, 200, { status: 'ok', service: 'Nexora Backend' });

  if (url.pathname === '/api/incidents') {
    const q = Object.fromEntries(url.searchParams);
    return send(res, 200, incidents.filter((incident) => (!q.service || incident.service === q.service) && (!q.type || incident.type === q.type) && (!q.status || incident.status === q.status)).sort((a, b) => b.created_at.localeCompare(a.created_at)));
  }
  const incidentMatch = url.pathname.match(/^\/api\/incidents\/([^/]+)$/);
  if (incidentMatch) {
    const found = incidents.find((incident) => incident.id === incidentMatch[1]);
    return found ? send(res, 200, found) : send(res, 404, { detail: 'Incident not found' });
  }
  return send(res, 404, { detail: 'Not Found' });
}).listen(PORT, () => console.log(`Nexora stub backend on http://localhost:${PORT}`));
