import { CircleCheck, CircleHelp, CircleX, Square, TriangleAlert, WifiOff } from 'lucide-react';
import Tooltip from './Tooltip.jsx';
import { COMPONENT_STATE, statusMeta } from '../../domain/incidents.js';

const STATE_ICON = { clear: CircleCheck, degraded: TriangleAlert, unreachable: WifiOff, stopped: Square, failed: CircleX, unknown: CircleHelp };

// Colour is never the only signal: every component state also has its own icon and label.
export function ComponentStateBadge({ state }) {
  const meta = COMPONENT_STATE[state] ?? COMPONENT_STATE.unknown;
  const Icon = STATE_ICON[state] ?? CircleHelp;
  return (
    <Tooltip text={meta.hint}>
      <span className={`badge tone-${meta.tone}`}><Icon size={13} aria-hidden="true" />{meta.label}</span>
    </Tooltip>
  );
}

export function IncidentStatusBadge({ status }) {
  const meta = statusMeta(status);
  return (
    <Tooltip text={meta.hint}>
      <span className={`badge tone-${meta.tone}`}><span className="dot" aria-hidden="true" />{meta.label}</span>
    </Tooltip>
  );
}
