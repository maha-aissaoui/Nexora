import { useState } from 'react';
import { Link } from 'react-router-dom';
import IncidentTable from '../incidents/IncidentTable.jsx';
import { EmptyState, NoResults } from '../ui/States.jsx';
import { INCIDENT_STATUS, sortIncidents } from '../../domain/incidents.js';

const TABS = [['', 'All'], ...Object.entries(INCIDENT_STATUS).map(([k, m]) => [k, m.label])];

export default function RecentIncidents({ incidents }) {
  const [status, setStatus] = useState('');
  const rows = sortIncidents(incidents.filter((i) => !status || i.status === status), 'created', 'desc').slice(0, 8);
  return (
    <section className="panel" aria-labelledby="recent-title" style={{ marginTop: 'var(--s-5)' }}>
      <div className="panel__head">
        <h2 className="panel__title" id="recent-title">Recent incidents</h2>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <div className="tabs" role="group" aria-label="Filter by status">
            {TABS.map(([value, label]) => <button key={value || 'all'} type="button" aria-pressed={status === value} onClick={() => setStatus(value)}>{label}</button>)}
          </div>
          <Link to={status ? `/incidents?status=${status}` : '/incidents'} className="btn btn--sm">View all</Link>
        </div>
      </div>
      {incidents.length === 0 ? (
        <EmptyState title="No incidents reported" tone="success">The agent has not reported any incident yet.</EmptyState>
      ) : rows.length === 0 ? (
        <NoResults title="No incidents with this status">Try another status, or view all incidents.</NoResults>
      ) : (
        <IncidentTable incidents={rows} dateLabels={['First detected', 'Last observed']} caption="Most recent incidents" />
      )}
    </section>
  );
}
