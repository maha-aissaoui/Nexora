import { getJson, ApiError } from './client.js';
import { config } from '../config/env.js';
import { parseUtc, isValidDate } from '../lib/time.js';
import * as mock from './mock.js';

const invalid = (message) => new ApiError('invalid', message);

function text(value, field) {
  if (typeof value !== 'string' || !value) throw invalid(`Incident field "${field}" is missing or is not text.`);
  return value;
}

function date(value, field) {
  const parsed = parseUtc(text(value, field));
  if (!isValidDate(parsed)) throw invalid(`Incident field "${field}" is not a valid date.`);
  return parsed;
}

function normalizeObservation(raw) {
  if (!raw || typeof raw !== 'object') throw invalid('An observation is not an object.');
  return {
    at: date(raw.at, 'observations[].at'),
    state: typeof raw.state === 'string' ? raw.state : null,
    details: raw.details && typeof raw.details === 'object' && !Array.isArray(raw.details) ? raw.details : {},
  };
}

// Maps the raw backend document (snake_case, string dates) to the shape the UI uses.
// Unknown status/type values are kept as-is rather than rejected: the domain layer
// renders them neutrally so a backend addition never blanks the screen.
export function normalizeIncident(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw invalid('An incident is not an object.');
  const id = text(raw.id, 'id');
  const observations = Array.isArray(raw.observations)
    ? raw.observations.map(normalizeObservation).sort((a, b) => b.at - a.at) // newest first
    : [];
  return {
    id, // Mongo ObjectId: the only identifier GET /api/incidents/{id} accepts
    incidentId: typeof raw.incident_id === 'string' && raw.incident_id ? raw.incident_id : id, // display id
    hostId: text(raw.host_id, 'host_id'),
    service: text(raw.service, 'service'),
    type: text(raw.type, 'type'),
    status: text(raw.status, 'status'),
    observedStatus: typeof raw.observed_status === 'string' ? raw.observed_status : null,
    createdAt: date(raw.created_at, 'created_at'),
    lastSeenAt: date(raw.last_seen_at, 'last_seen_at'),
    resolvedAt: raw.resolved_at == null ? null : date(raw.resolved_at, 'resolved_at'),
    resolutionExecutionId: typeof raw.resolution_execution_id === 'string' ? raw.resolution_execution_id : null,
    resolutionSource: typeof raw.resolution_source === 'string' ? raw.resolution_source : null,
    observations,
  };
}

// Server-side filters supported by the backend: service, type, status.
export async function listIncidents({ service, type, status } = {}, { signal } = {}) {
  const data = config.useMocks
    ? await mock.listIncidents({ service, type, status })
    : await getJson('/incidents', { params: { service, type, status }, signal });
  if (!Array.isArray(data)) throw invalid('Expected the incident list to be an array.');
  return data.map(normalizeIncident);
}

export async function getIncident(id, { signal } = {}) {
  const data = config.useMocks ? await mock.getIncident(id) : await getJson(`/incidents/${encodeURIComponent(id)}`, { signal });
  return normalizeIncident(data);
}
