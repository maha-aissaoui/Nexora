import { COMPONENT_STATE } from '../../domain/incidents.js';

function Metric({ value, label, tone, sub }) {
  return (
    <div className="strip__metric">
      <div className="metric__value">{value}</div>
      <div className={`metric__label tone-${tone}`}>{tone !== 'neutral' && <span className="dot" aria-hidden="true" />}{label}</div>
      {sub && <div className="cell-sub">{sub}</div>}
    </div>
  );
}

export default function OverviewStrip({ components, summary }) {
  const counts = components.reduce((m, c) => m.set(c.state, (m.get(c.state) ?? 0) + 1), new Map());
  return (
    <section className="panel strip" aria-label="Infrastructure overview">
      <div className="strip__health">
        <div className="panel__title">Component health</div>
        <div className="segbar" role="img" aria-label={`${summary.clear} of ${summary.total} components have no open incident`}>
          {components.map((c) => <span key={c.component.id} className={`tone-${COMPONENT_STATE[c.state].tone}`} title={`${c.component.name}: ${COMPONENT_STATE[c.state].label}`} />)}
        </div>
        <div className="legend">
          {[...counts].map(([state, n]) => (
            <span key={state} className={`tone-${COMPONENT_STATE[state].tone}`}><span className="dot" aria-hidden="true" />{n} {COMPONENT_STATE[state].label.toLowerCase()}</span>
          ))}
        </div>
      </div>
      <Metric value={summary.total} label="Monitored components" tone="neutral" />
      <Metric value={summary.clear} label="No open incident" tone="success" />
      <Metric value={summary.attention} label="Need attention" tone={summary.attention ? (summary.severe ? 'critical' : 'warning') : 'neutral'} />
      <Metric value={summary.openIncidents} label="Open incidents" tone={summary.openIncidents ? 'critical' : 'neutral'} sub={summary.needsHuman ? `${summary.needsHuman} more need a human` : undefined} />
    </section>
  );
}
