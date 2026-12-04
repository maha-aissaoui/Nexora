import { MONITORED_COMPONENTS } from '../config/components.js';
import { dayKey } from '../lib/time.js';

// ---- Backend contract: statuses and types ---------------------------------
export const INCIDENT_STATUS = {
  OPEN: { label: 'Open', tone: 'critical', hint: 'Detected and not yet handled.' },
  NEEDS_HUMAN: { label: 'Needs human', tone: 'warning', hint: 'Automatic handling was not possible; a technician must act.' },
  RESOLVED: { label: 'Resolved', tone: 'success', hint: 'The incident was closed.' },
};

export const INCIDENT_TYPES = {
  SERVICE_STOPPED: { label: 'Service stopped', hint: 'The systemd unit is not running.' },
  HEALTH_CHECK_FAILED: { label: 'Health check failed', hint: 'systemd reports the unit active, but its HTTP health endpoint returned an error.' },
  APP_UNREACHABLE: { label: 'App unreachable', hint: 'The unit is active but its HTTP endpoint did not answer.' },
  JOB_FAILED: { label: 'Job failed', hint: 'The scheduled systemd job ended in a failed state.' },
};

export const statusMeta = (s) => INCIDENT_STATUS[s] ?? { label: s, tone: 'neutral', hint: 'Status not part of the known contract.' };
export const typeMeta = (t) => INCIDENT_TYPES[t] ?? { label: t, hint: 'Type not part of the known contract.' };
export const isUnresolved = (incident) => incident.status !== 'RESOLVED';

// ---- Component state derived from incidents --------------------------------
// There is no monitoring-state endpoint, so state is inferred from the latest
// unresolved incident of each component. The agent probes HTTP only when systemd
// reports the unit active, which is what lets us tell systemd state and
// application health apart.
export const COMPONENT_STATE = {
  clear: { label: 'No open incident', tone: 'success', hint: 'No unresolved incident was reported. This is not a live health probe.' },
  degraded: { label: 'Degraded', tone: 'warning', hint: 'systemd is active but the HTTP health check failed.' },
  unreachable: { label: 'Unreachable', tone: 'serious', hint: 'The unit is active but the application did not answer.' },
  stopped: { label: 'Stopped', tone: 'critical', hint: 'The systemd unit is not running.' },
  failed: { label: 'Failed', tone: 'critical', hint: 'The scheduled job ended in a failed state.' },
  unknown: { label: 'Unclassified', tone: 'neutral', hint: 'The incident type is not part of the known contract.' },
};

const STATE_BY_TYPE = {
  SERVICE_STOPPED: 'stopped',
  HEALTH_CHECK_FAILED: 'degraded',
  APP_UNREACHABLE: 'unreachable',
  JOB_FAILED: 'failed',
};

const latestDetails = (incident) => incident?.observations?.[0]?.details ?? {};

export function describeSystemd(lead) {
  if (!lead) return { label: 'Not reported', note: 'No unresolved incident for this unit.' };
  const d = latestDetails(lead);
  switch (lead.type) {
    case 'SERVICE_STOPPED': return { label: 'Inactive', note: d.systemd_state ? `systemd state: ${d.systemd_state}` : null };
    case 'HEALTH_CHECK_FAILED':
    case 'APP_UNREACHABLE': return { label: 'Active', note: 'Inferred: the agent only probes HTTP when systemd reports the unit active.' };
    case 'JOB_FAILED': return { label: 'Failed', note: [d.result && `result: ${d.result}`, d.exec_main_status && `exit status: ${d.exec_main_status}`].filter(Boolean).join(', ') || null };
    default: return { label: 'Unknown', note: null };
  }
}

export function describeHealth(lead) {
  if (!lead) return { label: 'Not reported', note: 'No unresolved incident for this component.' };
  const d = latestDetails(lead);
  switch (lead.type) {
    case 'SERVICE_STOPPED': return { label: 'Not checked', note: 'The HTTP probe is skipped while the unit is stopped.' };
    case 'HEALTH_CHECK_FAILED': return { label: d.http_status ? `HTTP ${d.http_status}` : 'Error response', note: d.url ?? null };
    case 'APP_UNREACHABLE': return { label: d.http_status ? `HTTP ${d.http_status}` : 'No response', note: d.error ?? d.url ?? null };
    case 'JOB_FAILED': return { label: 'Not applicable', note: 'Scheduled jobs expose no HTTP endpoint.' };
    default: return { label: 'Unknown', note: null };
  }
}

export function deriveComponentStatus(component, incidents) {
  const own = incidents.filter((i) => i.service === component.id).sort((a, b) => b.lastSeenAt - a.lastSeenAt);
  const unresolved = own.filter(isUnresolved);
  const lead = unresolved[0] ?? null;
  const latest = own[0] ?? null;
  return {
    component,
    state: lead ? STATE_BY_TYPE[lead.type] ?? 'unknown' : 'clear',
    lead,
    unresolvedCount: unresolved.length,
    host: (lead ?? latest)?.hostId ?? null,
    lastReport: latest?.lastSeenAt ?? null,
    systemd: describeSystemd(lead),
    health: describeHealth(lead),
  };
}

export const deriveAllComponents = (incidents) => MONITORED_COMPONENTS.map((c) => deriveComponentStatus(c, incidents));

export function summarizeInfrastructure(components, incidents) {
  const attention = components.filter((c) => c.state !== 'clear').length;
  return {
    total: components.length,
    clear: components.length - attention,
    attention,
    openIncidents: incidents.filter((i) => i.status === 'OPEN').length,
    needsHuman: incidents.filter((i) => i.status === 'NEEDS_HUMAN').length,
    severe: components.some((c) => ['stopped', 'failed'].includes(c.state)),
  };
}

// ---- Aggregations (computed from real incidents only) -----------------------
export function countBy(incidents, pick) {
  const counts = new Map();
  incidents.forEach((i) => counts.set(pick(i), (counts.get(pick(i)) ?? 0) + 1));
  return counts;
}

// Incidents first detected per local day over the last `days` days (by created_at).
export function activityByDay(incidents, days = 14, now = new Date()) {
  const buckets = [];
  for (let k = days - 1; k >= 0; k -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - k);
    buckets.push({ key: dayKey(d), date: d, count: 0 });
  }
  const index = new Map(buckets.map((b) => [b.key, b]));
  incidents.forEach((i) => {
    const bucket = index.get(dayKey(i.createdAt));
    if (bucket) bucket.count += 1;
  });
  return buckets;
}

// ---- Client-side filtering, sorting, paging --------------------------------
// The backend filters service/type/status only; the rest happens here.
export function filterIncidents(list, { host, q, from, to } = {}) {
  const needle = q?.trim().toLowerCase();
  const start = from ? new Date(`${from}T00:00:00`) : null;
  const end = to ? new Date(`${to}T23:59:59.999`) : null;
  return list.filter((i) => {
    if (host && i.hostId !== host) return false;
    if (start && i.createdAt < start) return false;
    if (end && i.createdAt > end) return false;
    if (needle) {
      const hay = [i.incidentId, i.id, i.service, i.hostId, i.type, typeMeta(i.type).label].join(' ').toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
}

export const SORT_KEYS = {
  incident: (i) => i.incidentId,
  service: (i) => i.service,
  type: (i) => i.type,
  host: (i) => i.hostId,
  status: (i) => i.status,
  created: (i) => i.createdAt.getTime(),
  lastSeen: (i) => i.lastSeenAt.getTime(),
};

export function sortIncidents(list, key = 'created', dir = 'desc') {
  const pick = SORT_KEYS[key] ?? SORT_KEYS.created;
  const sign = dir === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    const x = pick(a);
    const y = pick(b);
    return (x < y ? -1 : x > y ? 1 : 0) * sign;
  });
}

export function paginate(list, page = 1, size = 15) {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const startIndex = (current - 1) * size;
  return { items: list.slice(startIndex, startIndex + size), total: list.length, pages, page: current, from: list.length ? startIndex + 1 : 0, to: Math.min(startIndex + size, list.length) };
}
