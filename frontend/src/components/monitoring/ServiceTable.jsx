import { Link } from 'react-router-dom';
import { ComponentStateBadge } from '../ui/Badges.jsx';
import Tooltip from '../ui/Tooltip.jsx';
import When from '../ui/When.jsx';

function Reading({ label, note }) {
  return (
    <>
      <div className="cell-main">{note ? <Tooltip text={note}>{label}</Tooltip> : label}</div>
      {note && <div className="cell-sub" style={{ maxWidth: 230 }}>{note}</div>}
    </>
  );
}

export default function ServiceTable({ components }) {
  return (
    <section className="panel" aria-labelledby="svc-title" style={{ marginTop: 'var(--s-5)' }}>
      <div className="panel__head">
        <div><h2 className="panel__title" id="svc-title">Service monitoring</h2><div className="panel__sub">systemd state and application health are tracked separately. State is derived from the latest unresolved incident.</div></div>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr>
            <th scope="col">Component</th><th scope="col">State</th><th scope="col">systemd</th><th scope="col">Health check</th>
            <th scope="col">Host</th><th scope="col">Last report</th><th scope="col">Incident</th>
          </tr></thead>
          <tbody>
            {components.map((c) => (
              <tr key={c.component.id}>
                <td><div className="cell-main">{c.component.name}</div><div className="cell-sub mono">{c.component.id}</div></td>
                <td><ComponentStateBadge state={c.state} /></td>
                <td><Reading {...c.systemd} /></td>
                <td><Reading {...c.health} /></td>
                <td className="mono">{c.host ?? <span className="muted">—</span>}</td>
                <td>{c.lastReport ? <When date={c.lastReport} /> : <span className="muted">Never reported</span>}</td>
                <td>
                  {c.lead ? <Link to={`/incidents/${c.lead.id}`} className="mono cell-main">{c.lead.incidentId}</Link> : <span className="muted">None open</span>}
                  <div className="cell-sub"><Link to={`/incidents?service=${encodeURIComponent(c.component.id)}`}>History</Link></div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
