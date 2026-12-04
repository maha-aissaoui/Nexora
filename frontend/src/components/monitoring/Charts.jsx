import { activityByDay, countBy, INCIDENT_TYPES, typeMeta } from '../../domain/incidents.js';

export function ActivityChart({ incidents, days = 14 }) {
  const buckets = activityByDay(incidents, days);
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const total = buckets.reduce((n, b) => n + b.count, 0);
  const label = (b) => b.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return (
    <section className="panel" aria-labelledby="act-title">
      <div className="panel__head"><div><h2 className="panel__title" id="act-title">Incident activity</h2><div className="panel__sub">Incidents first detected per day, last {days} days. {total} in total.</div></div></div>
      <div className="panel__body">
        <div className="columns" role="img" aria-label={`Incidents per day over the last ${days} days: ${buckets.map((b) => `${label(b)} ${b.count}`).join(', ')}`}>
          {buckets.map((b) => (
            <div className="column" key={b.key} title={`${label(b)}: ${b.count} incident${b.count === 1 ? '' : 's'}`}>
              <div className="column__count">{b.count || ''}</div>
              <div className="column__bar" data-zero={b.count === 0} style={{ height: `${(b.count / max) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="axis" aria-hidden="true">{buckets.map((b, i) => <span key={b.key}>{i % 2 === (days - 1) % 2 ? b.date.getDate() : ''}</span>)}</div>
      </div>
    </section>
  );
}

export function TypeBars({ incidents }) {
  const counts = countBy(incidents, (i) => i.type);
  const types = [...new Set([...Object.keys(INCIDENT_TYPES), ...counts.keys()])];
  const rows = types.map((t) => ({ type: t, n: counts.get(t) ?? 0 })).sort((a, b) => b.n - a.n);
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <section className="panel" aria-labelledby="type-title">
      <div className="panel__head"><div><h2 className="panel__title" id="type-title">Incidents by type</h2><div className="panel__sub">All incidents reported by the agent.</div></div></div>
      <div className="panel__body hbars">
        {rows.map((r) => (
          <div key={r.type}>
            <div className="hbar__top"><span>{typeMeta(r.type).label}</span><span className="mono">{r.n}</span></div>
            <div className="hbar__track"><div className="hbar__fill" style={{ width: `${(r.n / max) * 100}%` }} /></div>
          </div>
        ))}
      </div>
    </section>
  );
}
