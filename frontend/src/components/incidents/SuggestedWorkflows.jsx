import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Workflow } from 'lucide-react';
import { getIncidentSuggestions } from '../../api/workflows.js';
import { createExecution, approveExecution } from '../../api/executions.js';
import { useResource } from '../../hooks/useResource.js';
import { modeLabel, workflowAction } from '../../domain/workflows.js';
import { EmptyState, ErrorState, Skeleton } from '../ui/States.jsx';
import { config } from '../../config/env.js';

const unavailable=e=>e?.kind==='not_available'||e?.status===404||e?.status===405;
const formatRate=n=>`${Math.round(n*100)}%`;
export default function SuggestedWorkflows({incident}) {
  const resource=useResource(({signal})=>getIncidentSuggestions(incident.id,{signal}),[incident.id]);
  const [target,setTarget]=useState(null);const [busy,setBusy]=useState(false);const [error,setError]=useState(null);const [notice,setNotice]=useState(null);const [created,setCreated]=useState({});
  const act=async()=>{if(!target)return;setBusy(true);setError(null);setNotice(null);try{const result=target.executionId?await approveExecution(target.executionId):await createExecution({workflowId:target.workflow.id,incidentId:incident.id});setCreated(v=>({...v,[target.workflow.id]:result}));setNotice(target.executionId?'Approval submitted.':target.workflow.executionMode==='approval'?'Approval requested.':'Execution started.');setTarget(null);}catch(e){setError(e);}finally{setBusy(false);}};
  return <section className="panel" aria-labelledby="sw-title"><div className="panel__head"><div><h2 className="panel__title" id="sw-title">Suggested Workflows</h2><div className="panel__sub">Compatible predefined actions for this incident</div></div>{config.useMocks&&<span className="chip tone-warning">Sample data</span>}</div>
    {resource.loading&&!resource.data&&<div className="panel__body" role="status" aria-label="Loading suggestions"><Skeleton/><Skeleton width="80%"/><Skeleton width="65%"/></div>}
    {resource.error&&!resource.data&&(unavailable(resource.error)?<EmptyState title="Suggestions not available yet">The backend workflow suggestion endpoint has not been implemented.</EmptyState>:<ErrorState error={resource.error} onRetry={resource.reload}/>)}
    {resource.error&&resource.data&&<div className="panel__body"><p role="status">Connection lost. Showing the last suggestions.</p></div>}
    {resource.data?.length===0&&<EmptyState icon={Workflow} title="No compatible workflows">No enabled workflow currently matches this incident.</EmptyState>}
    {!!resource.data?.length&&<div className="panel__body" style={{display:'grid',gap:12}}>{resource.data.map(s=>{const w=s.workflow;const pending=s.executionId||created[w.id]?.status==='PENDING_APPROVAL'?s.executionId??created[w.id]?.id:null;const verb=pending?'Approve':workflowAction(w.executionMode);return <article key={w.id} style={{borderBottom:'1px solid var(--border)',paddingBottom:12}}><h3 style={{fontSize:'var(--fs-md)'}}><Link to={`/workflows/${encodeURIComponent(w.id)}`}>{w.name}</Link></h3><p className="muted">v{w.version} · {modeLabel(w.executionMode)} · {w.targetService}</p><p className="muted">Historical success: {s.successRate===null?'Not provided':formatRate(s.successRate)}</p>{created[w.id]&&<p role="status" className="tone-success">{created[w.id].status} · <Link to={`/executions/${encodeURIComponent(created[w.id].id)}`}>View execution</Link></p>}<button type="button" className="btn btn--sm" style={{marginTop:8}} onClick={()=>{setTarget({workflow:w,executionId:pending});setError(null);}}>{verb}</button></article>;})}</div>}
    {notice&&<p role="status" style={{padding:'0 16px 12px'}}>{notice}</p>}{error&&<div className="panel__body" role="alert">{error.status===409?<><h3>Workflow conflict</h3><p>{error.message}</p></>:<p>{unavailable(error)?'This execution endpoint is not available yet.':error.message}</p>}<button type="button" className="btn btn--sm" onClick={()=>setError(null)}>Dismiss</button></div>}
    <div className="panel__body" style={{borderTop:'1px solid var(--border)'}}><Link to="/workflows" className="btn btn--sm">Browse workflows</Link></div>
    {target&&<div role="presentation" style={{position:'fixed',inset:0,zIndex:100,background:'rgba(8,15,30,.55)',display:'grid',placeItems:'center',padding:16}} onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setTarget(null);}}><section role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc" className="panel" style={{width:'min(440px,100%)',padding:20,boxShadow:'0 16px 50px rgba(0,0,0,.25)'}}><h2 id="confirm-title" style={{marginBottom:12}}>{target.executionId?'Approve workflow?':target.workflow.executionMode==='approval'?'Request workflow approval?':'Run workflow?'}</h2><p id="confirm-desc">Workflow: <strong>{target.workflow.name}</strong><br/>Incident: <strong>{incident.incidentId}</strong><br/>Target service: <strong>{target.workflow.targetService}</strong></p><div style={{display:'flex',gap:8,justifyContent:'flex-end',marginTop:20}}><button type="button" className="btn" disabled={busy} onClick={()=>setTarget(null)}>Cancel</button><button type="button" className="btn btn--primary" disabled={busy} onClick={act}>{busy?'Submitting…':'Confirm'}</button></div></section></div>}
  </section>;
}
