import { getJson, ApiError } from './client.js';
import { config } from '../config/env.js';

// GET /api/health -> { status: "ok", service: "..." }
export async function getBackendHealth({ signal } = {}) {
  if (config.useMocks) return { status: 'ok', service: 'mock' };
  const data = await getJson('/health', { signal, timeoutMs: 5000 });
  if (data?.status !== 'ok') throw new ApiError('invalid', 'The backend health check did not report "ok".');
  return { status: data.status, service: typeof data.service === 'string' ? data.service : null };
}
