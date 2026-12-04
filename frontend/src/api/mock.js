// Mock mode (VITE_USE_MOCKS=true). Mirrors the real server-side filter semantics
// and returns RAW backend-shaped documents so the same normalizer runs.
import { buildSampleIncidents } from './sampleData.js';
import { ApiError } from './client.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function listIncidents({ service, type, status }) {
  await delay(250);
  return buildSampleIncidents()
    .filter((i) => (!service || i.service === service) && (!type || i.type === type) && (!status || i.status === status))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function getIncident(id) {
  await delay(200);
  const found = buildSampleIncidents().find((i) => i.id === id);
  if (!found) throw new ApiError('not_found', 'Incident not found.', { status: 404 });
  return found;
}
