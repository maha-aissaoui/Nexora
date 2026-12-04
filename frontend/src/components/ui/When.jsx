import Tooltip from './Tooltip.jsx';
import { formatDateTime, formatFullDateTime, formatRelative } from '../../lib/time.js';

// A timestamp with the relative age underneath and the full date on hover.
export default function When({ date }) {
  return (
    <Tooltip text={formatFullDateTime(date)}>
      <time dateTime={date.toISOString()}>
        <div className="cell-main">{formatDateTime(date)}</div>
        <div className="cell-sub">{formatRelative(date)}</div>
      </time>
    </Tooltip>
  );
}
