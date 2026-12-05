import { useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Pager from '../components/ui/Pager.jsx';
import { Banner, EmptyState, ErrorState, SkeletonRows, Skeleton } from '../components/ui/States.jsx';
import { useResource } from '../hooks/useResource.js';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { listWorkflows, getWorkflow } from '../api/workflows.js';
import { listExecutions, getExecution, createExecution, approveExecution, rejectExecution } from '../api/executions.js';
import { executionMatches, modeLabel, sortExecutions } from '../domain/workflows.js';
import { formatFullDateTime } from '../lib/time.js';
import { runExclusive } from '../lib/async.js';
import { config } from '../config/env.js';

const PAGE_SIZE=10;
const unavailable=(e)=>(e?.kind==='not_available'||e?.status===405||(e?.status===404&&e?.message==='Not Found'));
function DataError({error,retry,retrying}){return unavailable(error)?<EmptyState title="Endpoint not available yet">The workflow API is proposed and awaiting backend implementation.</EmptyState>:<ErrorState error={error} onRetry={retry} retrying={retrying}/>;}
function SampleLabel(){return config.useSampleData?<span className="chip tone-warning">Sample data</span>:null;}

function WorkflowDetail({id}){
  const r=useResource(({signal})=>getWorkflow(id,{signal}),[id]);
  const [execution,setExecution]=useState(null);
  const [busy,setBusy]=useState(false);
  const [actionError,setActionError]=useState(null);
  const [confirmApproval,setConfirmApproval]=useState(false);
  const requestLock=useRef(false);
  usePageTitle(r.data?.name??'Workflow');
  if(!r.data&&r.loading)return <div className="panel panel__body" role="status"><Skeleton width="40%" height={22}/><Skeleton/><Skeleton width="70%"/></div>;
  if(!r.data)return <div className="panel"><DataError error={r.error} retry={r.reload}/></div>;
  const w=r.data;
  const manualRun=w.id==='WF-TEMP-RECOVERY';
  const terminal=execution&&['SUCCEEDED','FAILED','REJECTED'].includes(execution.status);
  const runAction=(action)=>runExclusive(requestLock,async()=>{
    setBusy(true);
    setActionError(null);
    try{setExecution(await action());}
    catch(error){setActionError(error);}
    finally{setBusy(false);}
  });
  const startExecution=()=>runAction(()=>createExecution({workflowId:'WF-TEMP-RECOVERY',incidentId:null}));
  const approve=async()=>{setConfirmApproval(false);await runAction(()=>approveExecution(execution.id));};
  const reject=()=>runAction(()=>rejectExecution(execution.id));
  const statusTone=execution?.status==='SUCCEEDED'?'tone-success':execution?.status==='FAILED'?'tone-critical':execution?.status==='PENDING_APPROVAL'?'tone-warning':'';
  return <>
    <Link to="/workflows" className="btn btn--quiet btn--sm" style={{marginBottom:12}}><ArrowLeft size={14}/>Workflows</Link>
    <PageHeader title={w.name} subtitle={`Version ${w.version} · ${w.enabled?'Enabled':'Disabled'}`}>
      <SampleLabel/>
      {manualRun&&w.enabled&&<button type="button" className="btn btn--primary" disabled={busy||Boolean(execution&&!terminal)} onClick={startExecution}>{execution?'Run Again':'Run Workflow'}</button>}
    </PageHeader>
    {r.error&&<Banner tone="critical">Connection lost. Showing the last available workflow.</Banner>}
    {manualRun&&<section className="panel" aria-label="Manual workflow execution" style={{marginBottom:16}}>
      <div className="panel__head">
        <div><h2 className="panel__title">Temporary Files Recovery</h2><div className="panel__sub">Manual laboratory execution requires human approval.</div></div>
        <Link className="btn btn--quiet btn--sm" to="/executions?workflow=WF-TEMP-RECOVERY">Execution history</Link>
      </div>
      {execution&&<div className="panel__body" aria-live="polite">
        <p><span className={`chip ${statusTone}`}>{execution.status}</span> <Link to={`/executions/${encodeURIComponent(execution.id)}`}>View execution details</Link></p>
        {execution.notification&&<p className={execution.status==='FAILED'?'tone-critical':'muted'}>{execution.notification}</p>}
        {execution.status==='PENDING_APPROVAL'&&<div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:12}}>
          <button type="button" className="btn btn--primary" disabled={busy} onClick={()=>setConfirmApproval(true)}>Approve &amp; Execute</button>
          <button type="button" className="btn" disabled={busy} onClick={reject}>Reject</button>
        </div>}
        {!!execution.steps.length&&<div style={{marginTop:16}}>
          <h3 style={{fontSize:'var(--fs-md)'}}>Step results</h3>
          <ol style={{paddingLeft:20}}>{execution.steps.map((step,index)=><li key={`${step.action}-${index}`} style={{padding:'10px 0',borderBottom:'1px solid var(--border)'}}>
            <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><strong>{index+1}. {step.label}</strong><span className={`chip ${step.status==='SUCCEEDED'?'tone-success':step.status==='FAILED'?'tone-critical':''}`}>{step.status}</span></div>
            <pre className="muted" style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontFamily:'inherit',fontSize:'var(--fs-sm)'}}>{step.result||'No step result provided.'}</pre>
          </li>)}</ol>
        </div>}
      </div>}
      {actionError&&<div className="panel__body"><Banner tone="critical">{actionError.message||'The backend request failed.'}</Banner></div>}
    </section>}
    <div className="detail-grid"><section className="panel"><div className="panel__head"><h2 className="panel__title">Workflow definition</h2></div><dl className="dl"><dt>Trigger</dt><dd>{w.trigger}</dd><dt>Execution mode</dt><dd>{modeLabel(w.executionMode)}</dd><dt>Target service</dt><dd className="mono">{w.targetService}</dd><dt>Steps</dt><dd>{w.steps.length}</dd></dl></section><section className="panel"><div className="panel__head"><h2 className="panel__title">Ordered steps</h2></div><ol className="panel__body">{w.steps.map(s=><li key={s.order} style={{padding:'8px 0'}}><strong>{s.order}. {s.label}</strong><div className="muted mono">{JSON.stringify(s.params)}</div></li>)}</ol></section></div>
    {confirmApproval&&<div role="presentation" style={{position:'fixed',inset:0,zIndex:100,background:'rgba(8,15,30,.55)',display:'grid',placeItems:'center',padding:16}}><section role="alertdialog" aria-modal="true" aria-labelledby="temp-approve-title" aria-describedby="temp-approve-desc" className="panel" style={{width:'min(480px,100%)',padding:20,boxShadow:'0 16px 50px rgba(0,0,0,.25)'}}>
      <h2 id="temp-approve-title" style={{marginBottom:12}}>Approve Temporary Files Recovery?</h2>
      <p id="temp-approve-desc">This approved workflow will delete only <code>.tmp</code> files in <code>/tmp/nexora-lab-temp</code>, then run the predefined Daily Report job.</p>
      <div style={{display:'flex',gap:8,justifyContent:'flex-end',marginTop:20}}>
        <button type="button" className="btn" disabled={busy} onClick={()=>setConfirmApproval(false)}>Cancel</button>
        <button type="button" className="btn btn--primary" disabled={busy} onClick={approve}>{busy?'Submitting…':'Approve & Execute'}</button>
      </div>
    </section></div>}
  </>;
}
function WorkflowsList(){const [q,setQ]=useState('');const r=useResource(({signal})=>listWorkflows({signal}),[]);usePageTitle('Workflows');const items=useMemo(()=>r.data?.filter(w=>`${w.name} ${w.trigger} ${w.targetService}`.toLowerCase().includes(q.toLowerCase()))??[],[r.data,q]);return <><PageHeader title="Workflows" subtitle="Predefined procedures available for compatible incidents."><SampleLabel/></PageHeader><section className="panel" aria-label="Workflows">{r.data&&r.error&&<Banner tone="critical">Connection lost. Showing the last available workflow list.</Banner>}{!r.data&&r.loading&&<SkeletonRows rows={5} cols={6}/ >}{!r.data&&r.error&&<DataError error={r.error} retry={r.reload}/ >}{r.data&&<><div className="filters" style={{padding:12}}><label className="field" style={{maxWidth:360}}><span>Search workflows</span><span style={{display:'flex',alignItems:'center',gap:8}}><Search size={14}/><input className="input" value={q} onChange={e=>setQ(e.target.value)} /></span></label></div>{!items.length?<EmptyState title="No workflows found">No workflows match this search.</EmptyState>:<div className="table-wrap"><table className="table"><caption className="sr-only">Available workflows</caption><thead><tr><th>Name</th><th>Version</th><th>Enabled</th><th>Trigger</th><th>Execution mode</th><th>Steps</th></tr></thead><tbody>{items.map(w=><tr key={w.id}><td><Link to={`/workflows/${encodeURIComponent(w.id)}`}>{w.name}</Link></td><td>{w.version}</td><td>{w.enabled?'Enabled':'Disabled'}</td><td>{w.trigger}</td><td>{modeLabel(w.executionMode)}</td><td>{w.steps.length}</td></tr>)}</tbody></table></div>}</>}</section></>;}
export function WorkflowsPage(){const {id}=useParams();return id?<WorkflowDetail key={id} id={id}/>:<WorkflowsList/>;}

function ExecutionDetail({id}){const r=useResource(({signal})=>getExecution(id,{signal}),[id]);usePageTitle(r.data?.id??'Execution');if(!r.data&&r.loading)return <div className="panel panel__body" role="status"><Skeleton width="45%" height={22}/><Skeleton/><Skeleton width="75%"/></div>;if(!r.data)return <div className="panel"><DataError error={r.error} retry={r.reload}/></div>;const e=r.data;return <><Link to="/executions" className="btn btn--quiet btn--sm" style={{marginBottom:12}}><ArrowLeft size={14}/>Executions</Link>{e.incidentId===null&&<Link to={`/workflows/${encodeURIComponent(e.workflowId)}`} className="btn btn--quiet btn--sm" style={{margin:'0 0 12px 8px'}}>Back to workflow</Link>}<PageHeader title={`Execution ${e.id}`} subtitle={`${e.workflowName} · ${e.status}`}><SampleLabel/></PageHeader>{r.error&&<Banner tone="critical">Connection lost. Showing the last available execution.</Banner>}<div className="detail-grid"><section className="panel"><div className="panel__head"><h2 className="panel__title">Execution steps</h2></div><ol className="panel__body">{e.steps.map((s,i)=><li key={`${s.label}-${i}`} style={{padding:'9px 0',borderBottom:'1px solid var(--border)'}}><strong>{s.label}</strong><span className="chip" style={{marginLeft:8}}>{s.status}</span><div className="muted">{s.result||'No step result provided.'}</div>{s.startedAt&&<small>{formatFullDateTime(s.startedAt)}{s.completedAt?` – ${formatFullDateTime(s.completedAt)}`:''}</small>}</li>)}</ol></section><section className="panel"><div className="panel__head"><h2 className="panel__title">Outcome and verification</h2></div><dl className="dl"><dt>Execution result</dt><dd>{e.status}</dd><dt>Verification outcome</dt><dd>{e.verification?.status??'Not returned by backend'}{e.verification?.message&&<div>{e.verification.message}</div>}</dd><dt>Target service</dt><dd className="mono">{e.targetService}</dd><dt>Created / started</dt><dd>{formatFullDateTime(e.startedAt)}</dd><dt>Incident</dt><dd>{e.incidentId?<Link to={`/incidents?q=${encodeURIComponent(e.incidentId)}`}>{e.incidentId}</Link>:'Manual laboratory run'}</dd></dl></section></div></>;}
function ExecutionsList(){const [params,setParams]=useSearchParams();const filters=useMemo(()=>({q:params.get('q')??'',status:params.get('status')??'',workflow:params.get('workflow')??'',incident:params.get('incident')??''}),[params]);const sort={key:params.get('sort')??'startedAt',dir:params.get('dir')??'desc'};const r=useResource(({signal})=>listExecutions({signal}),[]);usePageTitle('Executions');const rows=useMemo(()=>r.data?sortExecutions(r.data.filter(e=>executionMatches(e,filters)),sort.key,sort.dir):[],[r.data,filters,sort.key,sort.dir]);const page=Number(params.get('page'))||1;const pg={items:rows.slice((page-1)*PAGE_SIZE,page*PAGE_SIZE),page,pages:Math.ceil(rows.length/PAGE_SIZE),total:rows.length};const patch=(k,v)=>setParams(p=>{const n=new URLSearchParams(p);if(v)n.set(k,v);else n.delete(k);n.delete('page');return n;},{replace:true});const sortBy=k=>{const dir=sort.key===k&&sort.dir==='asc'?'desc':'asc';patch('sort',k);setParams(p=>{p.set('sort',k);p.set('dir',dir);return p;},{replace:true});};usePageTitle('Executions');return <><PageHeader title="Executions" subtitle="Review predefined workflow runs, step results and verification outcomes."><SampleLabel/></PageHeader><section className="panel" aria-label="Executions">{r.data&&r.error&&<Banner tone="critical">Connection lost. Showing the last available execution list.</Banner>}{!r.data&&r.loading&&<SkeletonRows rows={6} cols={5}/ >}{!r.data&&r.error&&<DataError error={r.error} retry={r.reload}/ >}{r.data&&<><div className="filters" style={{padding:12,display:'flex',gap:12,flexWrap:'wrap'}}><label className="field"><span>Search</span><input className="input" value={filters.q} onChange={e=>patch('q',e.target.value)} placeholder="ID, workflow, incident" /></label><label className="field"><span>Status</span><select className="select" value={filters.status} onChange={e=>patch('status',e.target.value)}><option value="">All statuses</option>{[...new Set(r.data.map(e=>e.status))].map(x=><option key={x}>{x}</option>)}</select></label><label className="field"><span>Workflow</span><select className="select" value={filters.workflow} onChange={e=>patch('workflow',e.target.value)}><option value="">All workflows</option>{[...new Map(r.data.map(e=>[e.workflowId,e.workflowName]))].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><label className="field"><span>Incident</span><input className="input" value={filters.incident} onChange={e=>patch('incident',e.target.value)} placeholder="Incident ID" /></label></div>{!rows.length?<EmptyState title="No executions found">No workflow executions match these filters.</EmptyState>:<><div className="table-wrap"><table className="table"><caption className="sr-only">Workflow executions</caption><thead><tr><th><button type="button" className="btn btn--quiet btn--sm" onClick={()=>sortBy('workflowName')}>Workflow{sort.key==='workflowName'?(sort.dir==='asc'?' ↑':' ↓'):''}</button></th><th>Status</th><th>Incident</th><th>Service</th><th><button type="button" className="btn btn--quiet btn--sm" onClick={()=>sortBy('startedAt')}>Started{sort.key==='startedAt'?(sort.dir==='asc'?' ↑':' ↓'):''}</button></th></tr></thead><tbody>{pg.items.map(e=><tr key={e.id}><td><Link to={`/executions/${encodeURIComponent(e.id)}`}>{e.workflowName}</Link><div className="cell-sub mono">{e.id}</div></td><td>{e.status}</td><td>{e.incidentId?<Link to={`/incidents?q=${encodeURIComponent(e.incidentId)}`}>{e.incidentId}</Link>:'Manual laboratory run'}</td><td className="mono">{e.targetService}</td><td>{formatFullDateTime(e.startedAt)}</td></tr>)}</tbody></table></div><Pager {...pg} onPage={p=>patch('page',p>1?String(p):'')}/></>}</>}</section></>;}
export function ExecutionsPage(){const {id}=useParams();return id?<ExecutionDetail id={id}/>:<ExecutionsList/>;}
