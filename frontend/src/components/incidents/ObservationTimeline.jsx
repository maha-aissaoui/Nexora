import DetailsList from './DetailsList.jsx';
import { formatFullDateTime, formatRelative } from '../../lib/time.js';

export default function ObservationTimeline({ observations }) {
  if (!observations.length) return <p className="note" style={{ padding: 16 }}>No observations or recovery confirmations were recorded for this incident.</p>;
  return (
    <>
      <ol className="timeline" aria-label="Observations, newest first">
        {observations.map((o, idx) => (
          <li key={`${o.at.toISOString()}-${idx}`} className={idx === 0 ? 'is-latest' : undefined}>
            <div className="timeline__time">
              <time dateTime={o.at.toISOString()}>{formatFullDateTime(o.at)}</time>
              <span className="cell-sub">{formatRelative(o.at)}</span>
              {o.state && <span className="badge tone-neutral mono">{o.state}</span>}
              {idx === 0 && <span className="cell-sub">Latest</span>}
            </div>
            <DetailsList details={o.details} />
            <details className="raw"><summary>Raw payload</summary><pre>{JSON.stringify({ at: o.at.toISOString(), state: o.state, details: o.details }, null, 2)}</pre></details>
          </li>
        ))}
      </ol>
      <p className="note">Recovery confirmations are added to the timeline without replacing earlier incident observations.</p>
    </>
  );
}
