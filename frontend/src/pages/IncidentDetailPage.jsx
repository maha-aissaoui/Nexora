import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, RefreshCw } from 'lucide-react';
import { IncidentStatusBadge } from '../components/ui/Badges.jsx';
import { Banner, ErrorState, NoResults, Skeleton } from '../components/ui/States.jsx';
import ObservationTimeline from '../components/incidents/ObservationTimeline.jsx';
import DetailsList from '../components/incidents/DetailsList.jsx';
import SuggestedWorkflows from '../components/incidents/SuggestedWorkflows.jsx';
import { getIncident } from '../api/incidents.js';
import { useResource } from '../hooks/useResource.js';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { typeMeta } from '../domain/incidents.js';
import { componentById } from '../config/components.js';
import { config } from '../config/env.js';
import { formatClock, formatFullDateTime, formatRelative } from '../lib/time.js';

function CopyButton({ value, label }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1800); } catch { /* clipboard unavailable */ }
  };
  return (
    <button type="button" className="btn btn--sm" onClick={copy} aria-label={label}>
      {done ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}<span aria-live="polite">{done ? 'Copied' : 'Copy ID'}</span>
    </button>
  );
}

function Row({ term, children }) { return (<><dt>{term}</dt><dd>{children}</dd></>); }

function Detail({ id }) {
  const r = useResource(({ signal }) => getIncident(id, { signal }), [id], { pollMs: config.pollMs });
  const i = r.data;
  usePageTitle(i ? i.incidentId : 'Incident');
  const busy = r.loading || r.refreshing;
  const back = <Link to="/incidents" className="btn btn--quiet btn--sm" style={{ marginBottom: 12 }}><ArrowLeft size={14} aria-hidden="true" />Incidents</Link>;

  if (!i && r.loading) return (<>{back}<div className="panel" style={{ padding: 20, display: 'grid', gap: 12 }} role="status" aria-label="Loading incident"><Skeleton width="25%" height={22} /><Skeleton width="45%" /><Skeleton /><Skeleton width="80%" /></div></>);
  if (!i && r.error?.kind === 'not_found') return (<>{back}<div className="panel"><NoResults title="Incident not found" actions={<Link to="/incidents" className="btn">Back to incidents</Link>}>No incident matches this link. It may have been removed, or the address is incorrect.</NoResults></div></>);
  if (!i) return (<>{back}<div className="panel"><ErrorState error={r.error} onRetry={r.reload} retrying={busy} /></div></>);

  const known = componentById(i.service);
  const latest = i.observations[0];
  return (
    <>
      {back}
      <div className="detail-head">
        <div>
          <h1><span className="mono">{i.incidentId}</span><IncidentStatusBadge status={i.status} /></h1>
          <p style={{ color: 'var(--text-2)', marginTop: 4 }}>{typeMeta(i.type).label} on {known?.name ?? i.service}, host {i.hostId}</p>
        </div>
        <div className="page-header__actions">
          <CopyButton value={i.incidentId} label={`Copy incident ID ${i.incidentId}`} />
          <button type="button" className="btn btn--sm" onClick={r.reload} disabled={busy}><RefreshCw size={14} className={busy ? 'spin' : ''} aria-hidden="true" />Refresh</button>
        </div>
      </div>

      {r.error && <Banner tone="critical" action={<button type="button" className="btn btn--sm" onClick={r.reload}>Retry now</button>}>Connection lost. Showing data from {formatClock(r.updatedAt)}.</Banner>}

      <div className="detail-grid">
        <div className="stack">
          <section className="panel" aria-labelledby="ov-title">
            <div className="panel__head"><h2 className="panel__title" id="ov-title">Incident overview</h2></div>
            <dl className="dl">
              <Row term="Service"><span className="cell-main">{known?.name ?? i.service}</span>{known && <div className="cell-sub mono">{i.service}</div>}</Row>
              <Row term="Host"><span className="mono">{i.hostId}</span></Row>
              <Row term="Incident type">{typeMeta(i.type).label}<div className="cell-sub">{typeMeta(i.type).hint}</div></Row>
              <Row term="Status"><IncidentStatusBadge status={i.status} /></Row>
              <Row term="First detected">{formatFullDateTime(i.createdAt)}<div className="cell-sub">{formatRelative(i.createdAt)}</div></Row>
              <Row term="Last observed">{formatFullDateTime(i.lastSeenAt)}<div className="cell-sub">{formatRelative(i.lastSeenAt)}</div></Row>
              {i.resolvedAt && <Row term="Resolved at">{formatFullDateTime(i.resolvedAt)}<div className="cell-sub">{formatRelative(i.resolvedAt)}</div></Row>}
              {i.resolutionSource && <Row term="Resolution source">{i.resolutionSource === 'manual_health_check' ? 'Manual health check' : i.resolutionSource === 'workflow' ? 'Workflow' : i.resolutionSource}</Row>}
              {i.resolutionExecutionId && <Row term="Resolution execution"><Link to={`/executions/${encodeURIComponent(i.resolutionExecutionId)}`} className="mono">{i.resolutionExecutionId}</Link></Row>}
              <Row term="Observed status"><span className="mono">{i.observedStatus ?? '—'}</span></Row>
              <Row term="Internal ID"><span className="mono">{i.id}</span></Row>
            </dl>
          </section>
          <section className="panel" aria-labelledby="obs-title">
            <div className="panel__head"><div><h2 className="panel__title" id="obs-title">Observations timeline</h2><div className="panel__sub">{i.observations.length} observation{i.observations.length === 1 ? '' : 's'} reported by the agent</div></div></div>
            <ObservationTimeline observations={i.observations} />
          </section>
        </div>
        <div className="stack">
          <SuggestedWorkflows incident={i} />
          <section className="panel" aria-labelledby="tech-title">
            <div className="panel__head"><div><h2 className="panel__title" id="tech-title">Technical details</h2><div className="panel__sub">From the latest observation</div></div></div>
            <div className="panel__body" style={{ paddingTop: 4 }}><DetailsList details={latest?.details} /></div>
          </section>
          <section className="panel">
            <div className="panel__body" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link to={`/incidents?service=${encodeURIComponent(i.service)}`} className="btn btn--sm">Incidents for this service</Link>
              <Link to="/monitoring" className="btn btn--sm">Open Monitoring</Link>
              <Link to={`/executions?incident=${encodeURIComponent(i.incidentId)}`} className="btn btn--sm">Executions for this incident</Link>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

export default function IncidentDetailPage() {
  const { id } = useParams();
  return <Detail key={id} id={id} />;
}
