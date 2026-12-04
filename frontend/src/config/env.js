// Single place where environment variables are read.
const env = import.meta.env ?? {};

const pollMs = Number(env.VITE_POLL_INTERVAL_MS ?? 15000);

export const config = {
  apiBaseUrl: (env.VITE_API_BASE_URL ?? '/api').replace(/\/+$/, ''),
  useMocks: env.VITE_USE_MOCKS === 'true',
  useSampleData: env.VITE_USE_MOCKS === 'true' || env.VITE_USE_STUBS === 'true',
  pollMs: Number.isFinite(pollMs) && pollMs > 0 ? pollMs : 0,
};
