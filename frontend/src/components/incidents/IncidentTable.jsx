import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp, ChevronsUpDown } from 'lucide-react';
import { IncidentStatusBadge } from '../ui/Badges.jsx';
import Tooltip from '../ui/Tooltip.jsx';
import When from '../ui/When.jsx';
import { typeMeta } from '../../domain/incidents.js';
import { componentById } from '../../config/components.js';

const columns = (dateLabels) => [
  { key: 'incident', label: 'Incident ID' },
  { key: 'service', label: 'Service' },
  { key: 'type', label: 'Type' },
  { key: 'host', label: 'Host' },
  { key: 'status', label: 'Status' },
  { key: 'created', label: dateLabels[0] },
  { key: 'lastSeen', label: dateLabels[1] },
];

export default function IncidentTable({ incidents, sort, onSort, dateLabels = ['Created at', 'Last seen'], caption }) {
  const navigate = useNavigate();
  const open = (incident) => navigate(`/incidents/${incident.id}`);
  return (
    <div className="table-wrap">
      <table className="table table--rows">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns(dateLabels).map((c) => {
              const active = sort?.key === c.key;
              const Icon = !active ? ChevronsUpDown : sort.dir === 'asc' ? ChevronUp : ChevronDown;
              return (
                <th key={c.key} scope="col" aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : onSort ? 'none' : undefined}>
                  {onSort ? (
                    <button type="button" className="th-btn" data-active={active} onClick={() => onSort(c.key)}>{c.label}<Icon size={12} aria-hidden="true" /></button>
                  ) : c.label}
                </th>
              );
            })}
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {incidents.map((i) => {
            const known = componentById(i.service);
            return (
              <tr key={i.id} onClick={() => open(i)}>
                <td><Link to={`/incidents/${i.id}`} className="mono cell-main" onClick={(e) => e.stopPropagation()}>{i.incidentId}</Link></td>
                <td><div className="cell-main">{known?.name ?? i.service}</div>{known && <div className="cell-sub mono">{i.service}</div>}</td>
                <td><Tooltip text={typeMeta(i.type).hint}>{typeMeta(i.type).label}</Tooltip></td>
                <td className="mono">{i.hostId}</td>
                <td><IncidentStatusBadge status={i.status} /></td>
                <td><When date={i.createdAt} /></td>
                <td><When date={i.lastSeenAt} /></td>
                <td><Link to={`/incidents/${i.id}`} className="btn btn--sm" aria-label={`View incident ${i.incidentId}`} onClick={(e) => e.stopPropagation()}>View</Link></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
