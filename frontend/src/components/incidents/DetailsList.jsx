const LABELS = { http_status: 'HTTP status', url: 'URL', systemd_state: 'systemd state', active_state: 'Active state', exec_main_status: 'Exit status', result: 'Result', error: 'Error' };
const humanize = (key) => LABELS[key] ?? key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const show = (v) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

// Renders an observation's `details` object as readable key/value pairs.
export default function DetailsList({ details }) {
  const entries = Object.entries(details ?? {});
  if (!entries.length) return <p className="cell-sub" style={{ marginTop: 8 }}>No technical details were reported.</p>;
  return (
    <dl className="kv">
      {entries.map(([k, v]) => (<div key={k} style={{ display: 'contents' }}><dt>{humanize(k)}</dt><dd>{show(v)}</dd></div>))}
    </dl>
  );
}
