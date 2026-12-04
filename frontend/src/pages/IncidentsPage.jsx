import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Pager from '../components/ui/Pager.jsx';
import { Banner, EmptyState, ErrorState, NoResults, SkeletonRows } from '../components/ui/States.jsx';
import IncidentFilters from '../components/incidents/IncidentFilters.jsx';
import IncidentTable from '../components/incidents/IncidentTable.jsx';
import { listIncidents } from '../api/incidents.js';
import { useMonitoring } from '../context/MonitoringContext.jsx';
import { useResource } from '../hooks/useResource.js';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { filterIncidents, paginate, sortIncidents } from '../domain/incidents.js';
import { config } from '../config/env.js';
import { formatClock } from '../lib/time.js';

const PAGE_SIZE = 15;
const KEYS = ['q', 'status', 'service', 'type', 'host', 'from', 'to'];

export default function IncidentsPage() {
  usePageTitle('Incidents');
  const [params, setParams] = useSearchParams();
  const { summary } = useMonitoring();

  const values = Object.fromEntries(KEYS.map((k) => [k, params.get(k) ?? '']));
  const sort = { key: params.get('sort') ?? 'created', dir: params.get('dir') ?? 'desc' };
  const active = KEYS.some((k) => values[k]);

  const patch = useCallback((changes) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
      if (!('page' in changes)) next.delete('page');
      return next;
    }, { replace: true });
  }, [setParams]);

  // service / type / status are filtered by the backend; the rest is client-side.
  const resource = useResource(
    ({ signal }) => listIncidents({ service: values.service, type: values.type, status: values.status }, { signal }),
    [values.service, values.type, values.status],
    { pollMs: config.pollMs },
  );
  const all = resource.data;
  const rows = all ? sortIncidents(filterIncidents(all, values), sort.key, sort.dir) : [];
  const pg = paginate(rows, Number(params.get('page')) || 1, PAGE_SIZE);
  const hosts = [...new Set([...(all ?? []).map((i) => i.hostId), values.host].filter(Boolean))].sort();
  const services = [...new Set((all ?? []).map((i) => i.service))];

  const onSort = (key) => {
    const dir = sort.key === key ? (sort.dir === 'asc' ? 'desc' : 'asc') : ['created', 'lastSeen'].includes(key) ? 'desc' : 'asc';
    patch({ sort: key, dir });
  };
  const clear = () => setParams({}, { replace: true });
  const busy = resource.loading || resource.refreshing;

  return (
    <>
      <PageHeader title="Incident Management" subtitle="Investigate infrastructure anomalies and track their lifecycle.">
        {summary && <span className={`chip tone-${summary.openIncidents ? 'critical' : 'success'}`}><span className="dot" aria-hidden="true" />{summary.openIncidents} open</span>}
        {summary?.needsHuman > 0 && <span className="chip tone-warning"><span className="dot" aria-hidden="true" />{summary.needsHuman} need a human</span>}
        <span className="meta meta--hide-sm" aria-live="polite">Updated {resource.updatedAt ? formatClock(resource.updatedAt) : '—'}</span>
        <button type="button" className="btn" onClick={resource.reload} disabled={busy}><RefreshCw size={14} className={busy ? 'spin' : ''} aria-hidden="true" />Refresh</button>
      </PageHeader>

      {resource.error && all && (
        <Banner tone="critical" action={<button type="button" className="btn btn--sm" onClick={resource.reload}>Retry now</button>}>
          Connection lost. Showing data from {formatClock(resource.updatedAt)}.
        </Banner>
      )}

      <section className="panel" aria-label="Incidents">
        <IncidentFilters values={values} hosts={hosts} services={services} onChange={patch} onClear={clear} active={active} />
        {!all && resource.loading && <SkeletonRows rows={6} cols={7} />}
        {!all && resource.error && <ErrorState error={resource.error} onRetry={resource.reload} retrying={busy} />}
        {all && rows.length === 0 && (active
          ? <NoResults title="No incidents match these filters" actions={<button type="button" className="btn" onClick={clear}>Clear filters</button>}>Try removing a filter or widening the date range.</NoResults>
          : <EmptyState title="No incidents reported" tone="success">The agent has not reported any incident yet. New incidents appear here automatically.</EmptyState>)}
        {all && rows.length > 0 && (
          <>
            <IncidentTable incidents={pg.items} sort={sort} onSort={onSort} caption="Incidents" />
            <Pager {...pg} onPage={(p) => patch({ page: p > 1 ? String(p) : '' })} />
          </>
        )}
      </section>
    </>
  );
}
