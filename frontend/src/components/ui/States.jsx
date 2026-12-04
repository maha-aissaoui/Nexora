import { Inbox, RefreshCw, SearchX, ServerCrash, TriangleAlert, WifiOff } from 'lucide-react';

export function Skeleton({ width = '100%', height = 14, style }) {
  return <div className="skeleton" style={{ width, height, ...style }} aria-hidden="true" />;
}

export function SkeletonRows({ rows = 5, cols = 6 }) {
  return (
    <div className="panel__body" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 16, padding: '10px 0' }}>
          {Array.from({ length: cols }, (_, c) => <Skeleton key={c} width={c === 0 ? '70%' : '85%'} />)}
        </div>
      ))}
    </div>
  );
}

function State({ icon: Icon, tone = 'neutral', title, children, actions }) {
  return (
    <div className={`state tone-${tone}`} role="status">
      <div className="state__icon"><Icon size={20} aria-hidden="true" /></div>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {actions && <div className="state__actions">{actions}</div>}
    </div>
  );
}

export const EmptyState = ({ icon = Inbox, ...props }) => <State icon={icon} {...props} />;
export const NoResults = (props) => <State icon={SearchX} {...props} />;

// Explains exactly what went wrong, by error kind, and offers a retry.
export function ErrorState({ error, onRetry, retrying }) {
  const kind = error?.kind;
  const copy = {
    network: ['Backend unreachable', 'Nexora cannot reach the API. Check that the backend is running and that the API URL in Settings is correct.', WifiOff],
    timeout: ['Backend is not answering', 'The request timed out. The backend may be overloaded or the network is down.', WifiOff],
    auth: ['Access refused', error?.message, TriangleAlert],
    not_found: ['Not found', error?.message, SearchX],
    invalid: ['Unexpected response', `${error?.message ?? ''} The backend contract may have changed.`, ServerCrash],
    http: ['Backend error', error?.message, ServerCrash],
  }[kind] ?? ['Something went wrong', error?.message ?? 'An unknown error occurred.', ServerCrash];
  return (
    <State icon={copy[2]} tone="critical" title={copy[0]}
      actions={onRetry && (
        <button type="button" className="btn" onClick={onRetry} disabled={retrying}>
          <RefreshCw size={14} className={retrying ? 'spin' : ''} aria-hidden="true" />Try again
        </button>
      )}>
      {copy[1]}
    </State>
  );
}

export function Banner({ tone = 'warning', icon: Icon = TriangleAlert, children, action }) {
  return (
    <div className={`banner tone-${tone}`} role="status">
      <Icon size={16} aria-hidden="true" /><span>{children}</span>{action}
    </div>
  );
}
