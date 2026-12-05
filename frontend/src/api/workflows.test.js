import { describe, expect, it } from 'vitest';
import { normalizeSuggestions, normalizeWorkflow } from './workflows.js';

const workflow={workflow_id:'WF-RECOVERY-RH',name:'Recovery RH',version:1,enabled:true,mode:'SUGGESTION',trigger:{service:'rh-service',type:'SERVICE_STOPPED'},steps:[{action:'RESTART_SERVICE',params:{service:'rh-service'}},{action:'CHECK_HEALTH',params:{app:'rh'}}]};
describe('normalizeWorkflow',()=>{
  it('maps the backend workflow schema and its predefined steps',()=>{const value=normalizeWorkflow(workflow);expect(value.id).toBe('WF-RECOVERY-RH');expect(value.executionMode).toBe('approval');expect(value.steps.map(s=>s.label)).toEqual(['RESTART SERVICE','CHECK HEALTH']);});
  it('rejects malformed workflow data',()=>{expect(()=>normalizeWorkflow({...workflow,enabled:'yes'})).toThrow();expect(()=>normalizeWorkflow({...workflow,steps:[{action:42,params:{}}]})).toThrow();});
});
describe('normalizeSuggestions',()=>{
  it('maps the backend suggestion envelope without inventing history',()=>{const [item]=normalizeSuggestions({service:'rh-service',type:'SERVICE_STOPPED',suggestions:[{workflow_id:'WF-RECOVERY-RH',workflow_version:1,name:'Recovery RH',mode:'SUGGESTION',reason:'Matched trigger',requires_approval:true}]});expect(item.workflow.targetService).toBe('rh-service');expect(item.requiresApproval).toBe(true);expect(item.successRate).toBeNull();});
  it('maps the Daily Report service and workflow identity from the backend',()=>{const [item]=normalizeSuggestions({service:'compta-daily-report.service',type:'JOB_FAILED',suggestions:[{workflow_id:'WF-DAILY-REPORT-RECOVERY',workflow_version:1,name:'Daily Report Recovery',mode:'SUGGESTION',reason:'Matched trigger',requires_approval:true}]});expect(item.workflow).toMatchObject({id:'WF-DAILY-REPORT-RECOVERY',name:'Daily Report Recovery',targetService:'compta-daily-report.service',triggerType:'JOB_FAILED',executionMode:'approval'});});
  it('accepts an empty suggestion response for a non-open incident',()=>{expect(normalizeSuggestions({incident_id:'INC-1',incident_mongo_id:'abc',suggestions:[]})).toEqual([]);});
  it('rejects suggestions that do not require explicit approval',()=>{expect(()=>normalizeSuggestions({service:'rh-service',type:'SERVICE_STOPPED',suggestions:[{workflow_id:'WF-RECOVERY-RH',workflow_version:1,name:'Recovery RH',mode:'SUGGESTION',requires_approval:false}]})).toThrow();});
});
