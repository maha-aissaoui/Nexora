// Minimal stand-in for the FastAPI backend, for working on the UI without MongoDB.
// Mirrors backend/incidents: same routes, filters, field names, naive UTC timestamps,
// newest-first ordering and 404 behaviour. Like the real backend it sends NO CORS headers.
//   npm run stub   (listens on PORT, default 8000)
import { createServer } from 'node:http';
import { buildSampleIncidents } from '../src/api/sampleData.js';
import * as mock from '../src/api/mock.js';

const PORT = Number(process.env.PORT ?? 8000);
const incidents = buildSampleIncidents();
let executions = await mock.listExecutions();

const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

createServer((req, res) => {
  const url = new URL(req.url, 'http://stub');
  if (req.method === 'GET' && url.pathname === '/api/workflows') return mock.listWorkflows().then(data=>send(res,200,data));
  if (req.method === 'GET' && url.pathname.startsWith('/api/workflows/')) return mock.getWorkflow(decodeURIComponent(url.pathname.split('/').at(-1))).then(data=>send(res,200,data)).catch(()=>send(res,404,{detail:'Workflow not found'}));
  const suggestions=url.pathname.match(/^\/api\/incidents\/([^/]+)\/workflow-suggestions$/);
  if (req.method === 'GET' && suggestions) return mock.getIncidentSuggestions(decodeURIComponent(suggestions[1])).then(data=>send(res,200,data)).catch(()=>send(res,404,{detail:'Incident not found'}));
  if (req.method === 'GET' && url.pathname === '/api/executions') return send(res,200,executions);
  const executionDetail=url.pathname.match(/^\/api\/executions\/([^/]+)$/);
  if (req.method === 'GET' && executionDetail) {const found=executions.find(e=>e.id===decodeURIComponent(executionDetail[1]));return found?send(res,200,found):send(res,404,{detail:'Execution not found'});}
  if(req.method==='POST'&&url.pathname==='/api/executions'){let body='';req.on('data',chunk=>body+=chunk);req.on('end',async()=>{try{const input=JSON.parse(body);const workflows=await mock.listWorkflows();const workflow=workflows.find(w=>w.id===input.workflow_id);const incident=incidents.find(i=>i.id===input.incident_id);if(!workflow||!incident)return send(res,404,{detail:'Workflow or incident not found'});if(!workflow.enabled||workflow.target_service!==incident.service||workflow.trigger!==incident.type)return send(res,409,{detail:'Workflow is not compatible with this incident'});if(workflow.target_service==='rh-service'&&executions.some(e=>e.target_service==='rh-service'&&['PENDING_APPROVAL','QUEUED','RUNNING'].includes(e.status)))return send(res,409,{detail:'Conflict: another RH workflow is still active.'});const now=new Date().toISOString();const execution={id:`exec-${Date.now()}`,status:workflow.execution_mode==='approval'?'PENDING_APPROVAL':'RUNNING',workflow_id:workflow.id,workflow_name:workflow.name,incident_id:incident.id,target_service:workflow.target_service,started_at:now,completed_at:null,verification:null,steps:[]};executions=[execution,...executions];return send(res,201,execution);}catch{return send(res,400,{detail:'Invalid execution request'});}});return;}
  const approval=url.pathname.match(/^\/api\/executions\/([^/]+)\/approve$/);
  if(req.method==='POST'&&approval){const id=decodeURIComponent(approval[1]);const i=executions.findIndex(e=>e.id===id);if(i<0)return send(res,404,{detail:'Execution not found'});if(executions[i].status!=='PENDING_APPROVAL')return send(res,409,{detail:'Execution is not awaiting approval'});executions[i]={...executions[i],status:'RUNNING'};return send(res,200,executions[i]);}
  if (req.method !== 'GET') return send(res, 405, { detail: 'Method Not Allowed' });

  if (url.pathname === '/api/health') return send(res, 200, { status: 'ok', service: 'Nexora Backend' });

  if (url.pathname === '/api/incidents') {
    const q = Object.fromEntries(url.searchParams);
    const list = incidents
      .filter((i) => (!q.service || i.service === q.service) && (!q.type || i.type === q.type) && (!q.status || i.status === q.status))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return send(res, 200, list);
  }

  const match = url.pathname.match(/^\/api\/incidents\/([^/]+)$/);
  if (match) {
    const found = incidents.find((i) => i.id === match[1]);
    return found ? send(res, 200, found) : send(res, 404, { detail: 'Incident not found' });
  }
  return send(res, 404, { detail: 'Not Found' });
}).listen(PORT, () => console.log(`Nexora stub backend on http://localhost:${PORT}`));
