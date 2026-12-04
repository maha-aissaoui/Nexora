import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { INCIDENT_STATUS, INCIDENT_TYPES } from '../../domain/incidents.js';
import { MONITORED_COMPONENTS } from '../../config/components.js';

function Select({ id, label, value, onChange, options, allLabel }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{allLabel}</option>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </div>
  );
}

export default function IncidentFilters({ values, hosts, services, onChange, onClear, active }) {
  const [text, setText] = useState(values.q);
  useEffect(() => { setText(values.q); }, [values.q]);
  useEffect(() => {
    if (text === values.q) return undefined;
    const t = setTimeout(() => onChange({ q: text }), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const serviceOptions = [...new Set([...MONITORED_COMPONENTS.map((c) => c.id), ...services])].map((id) => [id, MONITORED_COMPONENTS.find((c) => c.id === id)?.name ?? id]);
  return (
    <div className="filters" role="search" aria-label="Filter incidents">
      <div className="field search">
        <label htmlFor="f-q">Search</label>
        <div className="search"><Search size={14} aria-hidden="true" /><input id="f-q" type="search" className="input" placeholder="ID, service, host or type" value={text} onChange={(e) => setText(e.target.value)} /></div>
      </div>
      <Select id="f-status" label="Status" value={values.status} onChange={(v) => onChange({ status: v })} allLabel="All statuses" options={Object.entries(INCIDENT_STATUS).map(([k, m]) => [k, m.label])} />
      <Select id="f-service" label="Service" value={values.service} onChange={(v) => onChange({ service: v })} allLabel="All services" options={serviceOptions} />
      <Select id="f-type" label="Incident type" value={values.type} onChange={(v) => onChange({ type: v })} allLabel="All types" options={Object.entries(INCIDENT_TYPES).map(([k, m]) => [k, m.label])} />
      <Select id="f-host" label="Host" value={values.host} onChange={(v) => onChange({ host: v })} allLabel="All hosts" options={hosts.map((h) => [h, h])} />
      <div className="filters__row2">
        <div className="field"><label htmlFor="f-from">Detected from</label><input id="f-from" type="date" className="input" value={values.from} max={values.to || undefined} onChange={(e) => onChange({ from: e.target.value })} /></div>
        <div className="field"><label htmlFor="f-to">Detected to</label><input id="f-to" type="date" className="input" value={values.to} min={values.from || undefined} onChange={(e) => onChange({ to: e.target.value })} /></div>
        {active && <button type="button" className="btn btn--quiet" onClick={onClear}><X size={14} aria-hidden="true" />Clear filters</button>}
      </div>
    </div>
  );
}
