import { config } from '../config/env.js';

// kind: 'network' | 'timeout' | 'auth' | 'not_found' | 'http' | 'invalid'
export class ApiError extends Error {
  constructor(kind, message, { status = null, cause } = {}) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.cause = cause;
  }
}

export const isAbort = (err) => err?.name === 'AbortError';

function buildUrl(path, params) {
  const query = new URLSearchParams();
  Object.entries(params ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, value);
  });
  const qs = query.toString();
  return `${config.apiBaseUrl}${path}${qs ? `?${qs}` : ''}`;
}

async function readDetail(response) {
  try {
    const body = await response.json();
    return typeof body?.detail === 'string' ? body.detail : null;
  } catch {
    return null;
  }
}

export async function getJson(path, { params, signal, timeoutMs = 8000 } = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  const forwardAbort = () => controller.abort();
  signal?.addEventListener('abort', forwardAbort);

  try {
    let response;
    try {
      response = await fetch(buildUrl(path, params), {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
    } catch (err) {
      if (signal?.aborted) throw err; // cancelled by the caller, not a failure
      if (timedOut) throw new ApiError('timeout', 'The backend did not answer in time.', { cause: err });
      throw new ApiError('network', 'The backend cannot be reached.', { cause: err });
    }

    if (!response.ok) {
      const { status } = response;
      const detail = await readDetail(response);
      if (status === 401 || status === 403) throw new ApiError('auth', detail ?? 'Access to the backend was refused.', { status });
      if (status === 404) throw new ApiError('not_found', detail ?? 'Resource not found.', { status });
      // 502/503/504 come from the dev proxy or a gateway when the backend is down.
      if ([502, 503, 504].includes(status)) throw new ApiError('network', 'The backend cannot be reached.', { status });
      throw new ApiError('http', detail ?? `The backend answered with HTTP ${status}.`, { status });
    }

    try {
      return await response.json();
    } catch (err) {
      throw new ApiError('invalid', 'The backend returned a response that is not valid JSON.', { cause: err });
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', forwardAbort);
  }
}
