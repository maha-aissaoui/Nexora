// The backend stores UTC datetimes but PyMongo returns them naive, so FastAPI
// serialises them WITHOUT a timezone suffix ("2026-11-30T10:00:00"). Parsing
// that string directly would treat it as local time, so we force UTC.
const TZ_SUFFIX = /(Z|[+-]\d{2}:?\d{2})$/i;

export function parseUtc(value) {
  if (value instanceof Date) return value;
  if (typeof value !== 'string' || !value) return new Date(NaN);
  return new Date(TZ_SUFFIX.test(value) ? value : `${value}Z`);
}

export const isValidDate = (d) => d instanceof Date && !Number.isNaN(d.getTime());

const short = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const full = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

export const formatDateTime = (d) => (isValidDate(d) ? short.format(d) : '—');
export const formatFullDateTime = (d) => (isValidDate(d) ? full.format(d) : '—');
export const formatClock = (d) => (isValidDate(d) ? clock.format(d) : '—');

export function formatRelative(d, now = new Date()) {
  if (!isValidDate(d)) return '—';
  const s = Math.max(0, Math.round((now - d) / 1000));
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

// Local calendar day key, e.g. "2026-11-30".
export const dayKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
