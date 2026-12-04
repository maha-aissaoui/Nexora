// The three components monitored by the Nexora agent (see agent/monitoring.py).
// There is no "services" endpoint, so this list is static; their live state is
// derived from incidents (see domain/incidents.js).
export const MONITORED_COMPONENTS = [
  { id: 'rh-service', name: 'RH Service', kind: 'service', description: 'Human Resources application' },
  { id: 'compta-service', name: 'Accounting Service', kind: 'service', description: 'Accounting application' },
  { id: 'compta-daily-report.service', name: 'Daily Report Job', kind: 'job', description: 'Scheduled accounting report' },
];

export const componentById = (id) => MONITORED_COMPONENTS.find((c) => c.id === id) ?? null;
