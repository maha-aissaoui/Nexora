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
  { workflow_id:'WF-RECOVERY-RH', name:'Recovery RH', version:1, enabled:true, mode:'SUGGESTION', trigger:{service:'rh-service',type:'SERVICE_STOPPED'}, steps:[{action:'RESTART_SERVICE',params:{service:'rh-service'}},{action:'CHECK_HEALTH',params:{app:'rh'}}] },
  { workflow_id:'WF-DAILY-REPORT-RECOVERY', name:'Retry Compta Job', version:1, enabled:true, mode:'SUGGESTION', trigger:{service:'compta-daily-report.service',type:'JOB_FAILED'}, steps:[{action:'CHECK_JOB_RESULT',params:{job:'daily-report'}},{action:'GET_LOGS',params:{job:'daily-report'}},{action:'REQUEST_APPROVAL',params:{}},{action:'RUN_PREDEFINED_JOB',params:{job:'daily-report'}},{action:'VERIFY_REPORT',params:{job:'daily-report'}}] },
  { workflow_id:'WF-CONFIG-RECOVERY', name:'Recovery RH Configuration', version:1, enabled:true, mode:'SUGGESTION', trigger:{service:'rh-service',type:'HEALTH_CHECK_FAILED'}, steps:[{action:'CHECK_CONFIG',params:{service:'rh'}},{action:'BACKUP_CURRENT_CONFIG',params:{service:'rh'}},{action:'REQUEST_APPROVAL',params:{}},{action:'RESTORE_CONFIG',params:{service:'rh'}},{action:'RESTART_SERVICE',params:{service:'rh-service'}},{action:'CHECK_HEALTH',params:{app:'rh'}}] },
  { workflow_id:'WF-TEMP-RECOVERY', name:'Temporary Files Recovery', version:1, enabled:true, mode:'SUGGESTION', trigger:{service:'compta-daily-report.service',type:'JOB_FAILED'}, steps:[{action:'CHECK_DIRECTORY',params:{}},{action:'REQUEST_APPROVAL',params:{}},{action:'CLEAN_TEMP',params:{}},{action:'VERIFY_DIRECTORY',params:{}},{action:'RUN_PREDEFINED_JOB',params:{job:'daily-report'}}] },
];
export async function listWorkflows(){await delay(180);return workflows;}
export async function getWorkflow(id){await delay(120);const w=workflows.find(x=>x.workflow_id===id);if(!w)throw new ApiError('not_found','Workflow not found.',{status:404});return w;}
export async function getIncidentSuggestions(id){await delay(180);const incident=buildSampleIncidents().find(x=>x.id===id);if(!incident)throw new ApiError('not_found','Incident not found.',{status:404});let matching=workflows.filter(w=>w.enabled&&w.trigger.service===incident.service&&w.trigger.type===incident.type);if(incident.service==='rh-service'&&matching.some(w=>w.workflow_id==='WF-CONFIG-RECOVERY')&&!incident.observations.some(o=>o.details?.config_invalid===true))matching=matching.filter(w=>w.workflow_id!=='WF-CONFIG-RECOVERY');return {incident_id:incident.incident_id,incident_mongo_id:incident.id,service:incident.service,type:incident.type,status:incident.status,suggestions:incident.status==='OPEN'?matching.map(w=>({workflow_id:w.workflow_id,workflow_version:w.version,name:w.name,description:'',mode:'SUGGESTION',reason:`Incident ${incident.type} detected on ${incident.service}`,requires_approval:true})):[]};}
const executionSamples=()=>{const incident=buildSampleIncidents().find(x=>x.service==='rh-service'&&x.type==='SERVICE_STOPPED'&&x.status==='RESOLVED');const at=incident.created_at;return [{execution_id:'exec-sample-001',workflow_id:'WF-RECOVERY-RH',workflow_version:1,incident_id:incident.incident_id,status:'SUCCEEDED',created_at:at,started_at:at,finished_at:at,notification:null,steps:[{action:'RESTART_SERVICE',params:{service:'rh-service'},status:'SUCCEEDED',result:{success:true},checked_at:at},{action:'CHECK_HEALTH',params:{app:'rh'},status:'SUCCEEDED',result:{healthy:true},checked_at:at}]}];};
let executions=executionSamples();
export async function listExecutions(){await delay(180);return executions;}
export async function getExecution(id){await delay(120);const execution=executions.find(x=>x.execution_id===id);if(!execution)throw new ApiError('not_found','Execution not found.',{status:404});return execution;}
export async function createExecution({workflowId,incidentId}){await delay(180);const workflow=workflows.find(w=>w.workflow_id===workflowId);if(!workflow||!workflow.enabled)throw new ApiError('http','Workflow is not enabled.',{status:400});if(incidentId===null){if(workflowId!=='WF-TEMP-RECOVERY')throw new ApiError('http','Manual executions are limited to Temporary Files Recovery.',{status:400});}else{const incident=buildSampleIncidents().find(i=>i.incident_id===incidentId&&i.status==='OPEN');if(!incident||workflow.trigger.service!==incident.service||workflow.trigger.type!==incident.type)throw new ApiError('http','Workflow incompatible with this incident.',{status:400});}if(workflow.trigger.service==='rh-service'&&executions.some(e=>workflows.find(w=>w.workflow_id===e.workflow_id)?.trigger.service==='rh-service'&&['PENDING_APPROVAL','RUNNING'].includes(e.status)))throw new ApiError('http','Conflict: another RH workflow is still active.',{status:409});const execution={execution_id:`exec-${Date.now()}`,workflow_id:workflowId,workflow_version:workflow.version,incident_id:incidentId,status:'PENDING_APPROVAL',created_at:new Date().toISOString(),started_at:null,finished_at:null,notification:null,steps:[]};executions=[execution,...executions];return execution;}
export async function approveExecution(id){await delay(180);const index=executions.findIndex(e=>e.execution_id===id&&e.status==='PENDING_APPROVAL');if(index<0)throw new ApiError('http','Execution is not awaiting approval.',{status:409});const execution=executions[index];const workflow=workflows.find(w=>w.workflow_id===execution.workflow_id);const now=new Date().toISOString();executions[index]={...execution,status:'SUCCEEDED',started_at:now,finished_at:now,steps:workflow.steps.map(step=>({...step,status:'SUCCEEDED',result:{sample:true},checked_at:now}))};return executions[index];}
export async function rejectExecution(id){await delay(150);const index=executions.findIndex(e=>e.execution_id===id&&e.status==='PENDING_APPROVAL');if(index<0)throw new ApiError('http','Execution is not awaiting approval.',{status:409});executions[index]={...executions[index],status:'REJECTED',finished_at:new Date().toISOString()};return executions[index];}
