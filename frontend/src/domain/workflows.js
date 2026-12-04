export const modeLabel = (mode) => ({ manual: 'Manual', approval: 'Approval required', automatic: 'Authorized automatic' }[mode] ?? mode);
export function workflowAction(mode) { return mode === 'approval' ? 'Request approval' : 'Run workflow'; }
export function executionMatches(execution, filters) {
  return (!filters.status || execution.status === filters.status) && (!filters.workflow || execution.workflowId === filters.workflow) && (!filters.incident || execution.incidentId === filters.incident) && (!filters.q || [execution.id,execution.workflowName,execution.incidentId,execution.targetService].some(v=>v.toLowerCase().includes(filters.q.toLowerCase())));
}
export const sortExecutions = (items,key,dir) => [...items].sort((a,b)=>{const x=key==='startedAt'?a.startedAt.getTime():String(a[key]??'').toLowerCase(), y=key==='startedAt'?b.startedAt.getTime():String(b[key]??'').toLowerCase();return (x<y?-1:x>y?1:0)*(dir==='asc'?1:-1);});
