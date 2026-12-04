import { describe, expect, it } from 'vitest';
import { normalizeWorkflow } from './workflows.js';

const workflow={id:'recovery-rh',name:'Recovery RH',version:'1.0',enabled:true,trigger:'SERVICE_STOPPED',execution_mode:'automatic',target_service:'rh-service',steps:[{order:2,action:'verify',label:'Verify'},{order:1,action:'check',label:'Check'}]};
describe('normalizeWorkflow',()=>{
  it('normalizes and orders predefined steps',()=>{expect(normalizeWorkflow(workflow).steps.map(s=>s.order)).toEqual([1,2]);});
  it('rejects malformed workflow data',()=>{expect(()=>normalizeWorkflow({...workflow,enabled:'yes'})).toThrow();expect(()=>normalizeWorkflow({...workflow,steps:[{order:0}]})).toThrow();});
});
