import { RefreshCw } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import { Banner, ErrorState, Skeleton, SkeletonRows } from '../components/ui/States.jsx';
import OverviewStrip from '../components/monitoring/OverviewStrip.jsx';
import ServiceTable from '../components/monitoring/ServiceTable.jsx';
import { ActivityChart, TypeBars } from '../components/monitoring/Charts.jsx';
import RecentIncidents from '../components/monitoring/RecentIncidents.jsx';
import { useMonitoring } from '../context/MonitoringContext.jsx';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { config } from '../config/env.js';
import { formatClock } from '../lib/time.js';

function LoadingView() {
  return (
    <div role="status" aria-label="Loading monitoring data">
      <div className="panel" style={{ padding: 20, display: 'grid', gap: 14 }}><Skeleton width="30%" /><Skeleton height={10} /><Skeleton width="60%" /></div>
      <div className="panel" style={{ marginTop: 20 }}><SkeletonRows rows={3} cols={6} /></div>
      <div className="grid-2"><div className="panel" style={{ height: 220 }} /><div className="panel" style={{ height: 220 }} /></div>
    </div>
  );
}

export default function MonitoringPage() {
  usePageTitle('Monitoring');
  const { incidents, health, list, components, summary, connection, refreshAll } = useMonitoring();
  const busy = incidents.loading || incidents.refreshing || health.refreshing;
  const tone = { online: 'success', offline: 'critical', checking: 'neutral' }[connection];
  const connText = { online: 'Connected', offline: 'Disconnected', checking: 'Connecting' }[connection];

  return (
    <>
      <PageHeader title="Infrastructure Monitoring" subtitle="Real-time visibility into your monitored services and infrastructure health.">
        <span className="meta" aria-live="polite">Last updated {incidents.updatedAt ? formatClock(incidents.updatedAt) : '—'}</span>
        <span className="meta meta--hide-sm">{config.pollMs ? `Auto-refresh every ${config.pollMs / 1000} s` : 'Auto-refresh off'}</span>
        <span className={`meta tone-${tone}`}><span className="dot" aria-hidden="true" />{connText}</span>
        <button type="button" className="btn" onClick={refreshAll} disabled={busy}>
          <RefreshCw size={14} className={busy ? 'spin' : ''} aria-hidden="true" />Refresh
        </button>
      </PageHeader>

      {incidents.error && list && (
        <Banner tone="critical" action={<button type="button" className="btn btn--sm" onClick={refreshAll}>Retry now</button>}>
          Connection lost. Showing data from {formatClock(incidents.updatedAt)}.{config.pollMs ? ` Retrying every ${config.pollMs / 1000} s.` : ''}
        </Banner>
      )}

      {!list && incidents.loading && <LoadingView />}
      {!list && incidents.error && <div className="panel"><ErrorState error={incidents.error} onRetry={refreshAll} retrying={busy} /></div>}
      {list && (
        <>
          <OverviewStrip components={components} summary={summary} />
          <ServiceTable components={components} />
          <div className="grid-2"><ActivityChart incidents={list} /><TypeBars incidents={list} /></div>
          <RecentIncidents incidents={list} />
        </>
      )}
    </>
  );
}
