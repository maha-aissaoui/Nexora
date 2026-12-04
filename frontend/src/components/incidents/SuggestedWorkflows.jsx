import { Link } from 'react-router-dom';
import { Workflow } from 'lucide-react';

// Integration point for the workflow module (Person 2).
// The backend does not expose a suggestions endpoint yet, so this renders an
// honest "unavailable" state. When the contract exists, fetch it here and render
// the suggestions in place of the empty state.
export default function SuggestedWorkflows() {
  return (
    <section className="panel" aria-labelledby="sw-title">
      <div className="panel__head"><h2 className="panel__title" id="sw-title">Suggested Workflows</h2></div>
      <div className="state tone-neutral" style={{ padding: '28px 16px' }}>
        <div className="state__icon"><Workflow size={18} aria-hidden="true" /></div>
        <h3 style={{ fontSize: 'var(--fs-md)' }}>Suggestions are not available yet</h3>
        <p style={{ fontSize: 'var(--fs-sm)' }}>The backend does not publish workflow suggestions for incidents. They will appear here once that API exists.</p>
        <div className="state__actions"><Link to="/workflows" className="btn btn--sm">Open Workflows</Link></div>
      </div>
    </section>
  );
}
