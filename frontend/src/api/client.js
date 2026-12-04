import { config } from '../config/env.js';

// kind: 'network' | 'timeout' | 'auth' | 'not_found' | 'not_available' | 'http' | 'invalid'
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
      if (status === 405) throw new ApiError('not_available', 'This API endpoint is not available yet.', { status });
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

export async function postJson(path, body, { signal, timeoutMs = 15000 } = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  const forwardAbort = () => controller.abort();
  signal?.addEventListener('abort', forwardAbort);
  try {
    let response;
    try { response = await fetch(buildUrl(path), { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal }); }
    catch (err) { if(signal?.aborted)throw err; if(timedOut)throw new ApiError('timeout','The backend did not answer in time.',{cause:err}); throw new ApiError('network','The backend cannot be reached.',{cause:err}); }
    if(!response.ok){const detail=await readDetail(response);if(response.status===404)throw new ApiError('not_found',detail??'Resource not found.',{status:response.status});if(response.status===405)throw new ApiError('not_available',detail??'This API endpoint is not available yet.',{status:response.status});if(response.status===401||response.status===403)throw new ApiError('auth',detail??'Access to the backend was refused.',{status:response.status});if([502,503,504].includes(response.status))throw new ApiError('network','The backend cannot be reached.',{status:response.status});throw new ApiError('http',detail??`The backend answered with HTTP ${response.status}.`,{status:response.status});}
    try{return await response.json();}catch(err){throw new ApiError('invalid','The backend returned a response that is not valid JSON.',{cause:err});}
  } finally { clearTimeout(timer); signal?.removeEventListener('abort',forwardAbort); }
}
