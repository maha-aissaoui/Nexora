// Mock mode (VITE_USE_MOCKS=true). Mirrors the real server-side filter semantics
// and returns RAW backend-shaped documents so the same normalizer runs.
import { buildSampleIncidents } from './sampleData.js';
import { ApiError } from './client.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function listIncidents({ service, type, status }) {
  await delay(250);
  return buildSampleIncidents()
    .filter((i) => (!service || i.service === service) && (!type || i.type === type) && (!status || i.status === status))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function getIncident(id) {
  await delay(200);
  const found = buildSampleIncidents().find((i) => i.id === id);
  if (!found) throw new ApiError('not_found', 'Incident not found.', { status: 404 });
  return found;
}

const workflows = [
  ['recovery-rh','Recovery RH','SERVICE_STOPPED','automatic','rh-service',['Check service status','Restart RH service','Verify application health']],
  ['diagnostic-compta','Diagnostic Compta','HEALTH_CHECK_FAILED','manual','compta-service',['Check application health','Inspect service status','Verify incident state']],
  ['retry-compta-job','Retry Compta Job','JOB_FAILED','approval','compta-daily-report.service',['Check job status','Run report job','Verify job result']],
  ['restart-rh-approval','Restart RH with Approval','SERVICE_STOPPED','approval','rh-service',['Check service status','Restart RH service','Verify application health']],
  ['investigation-compta','Investigation Compta','APP_UNREACHABLE','manual','compta-service',['Check service status','Check application health','Verify incident state']],
].map(([id,name,trigger,execution_mode,target_service,labels])=>({id,name,version:'1.0.0',enabled:true,trigger,execution_mode,target_service,steps:labels.map((label,i)=>({order:i+1,action:`predefined_${i+1}`,label,description:'Predefined, controlled workflow action.'}))}));
export async function listWorkflows(){await delay(180);return workflows;}
export async function getWorkflow(id){await delay(120);const w=workflows.find(x=>x.id===id);if(!w)throw new ApiError('not_found','Workflow not found.',{status:404});return w;}
export async function getIncidentSuggestions(id){await delay(180);const inc=buildSampleIncidents().find(x=>x.id===id);if(!inc)throw new ApiError('not_found','Incident not found.',{status:404});return workflows.filter(w=>w.trigger===inc.type&&w.target_service===inc.service).map((workflow)=>({workflow,compatible:true,success_rate:null,execution_id:null}));}
const executionSamples=()=>{const incidents=buildSampleIncidents();return [{id:'exec-sample-001',status:'SUCCEEDED',workflow_id:'recovery-rh',workflow_name:'Recovery RH',incident_id:incidents[0].id,target_service:'rh-service',started_at:incidents[0].created_at,completed_at:incidents[0].created_at,verification:{status:'VERIFIED',message:'Service health check passed.'},steps:[{label:'Check service status',status:'SUCCEEDED',started_at:incidents[0].created_at,completed_at:incidents[0].created_at,result:'Service was inactive.'},{label:'Restart RH service',status:'SUCCEEDED',started_at:incidents[0].created_at,completed_at:incidents[0].created_at,result:'Service active.'},{label:'Verify application health',status:'SUCCEEDED',started_at:incidents[0].created_at,completed_at:incidents[0].created_at,result:'Health check passed.'}]}];};
export async function listExecutions(){await delay(180);return executionSamples();}
export async function getExecution(id){await delay(120);const e=executionSamples().find(x=>x.id===id);if(!e)throw new ApiError('not_found','Execution not found.',{status:404});return e;}
export async function createExecution({workflowId,incidentId}){await delay(180);return {id:`exec-${Date.now()}`,status:'PENDING_APPROVAL',workflow_id:workflowId,workflow_name:workflows.find(w=>w.id===workflowId)?.name??workflowId,incident_id:incidentId,target_service:'service',started_at:new Date().toISOString(),completed_at:null,verification:null,steps:[]};}
export async function approveExecution(id){await delay(180);const e=executionSamples()[0];return {...e,id,status:'RUNNING'};}
