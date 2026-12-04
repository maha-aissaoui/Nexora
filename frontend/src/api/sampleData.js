// Sample incidents in the exact raw shape returned by GET /api/incidents
// (naive UTC timestamps, Mongo-style ids). Used ONLY by mock mode and by
// dev/stub-server.mjs. Never used as a fallback for a failed real request.
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const naive = (now, ago) => new Date(now - ago).toISOString().replace('Z', '');

const URLS = { 'rh-service': 'http://127.0.0.1:8101/health', 'compta-service': 'http://127.0.0.1:8102/health' };

function detailsFor(type, service) {
  switch (type) {
    case 'SERVICE_STOPPED': return { observed: 'inactive', details: { systemd_state: 'inactive' } };
    case 'HEALTH_CHECK_FAILED':
      return { observed: 'http_503', details: { http_status: 503, url: URLS[service], error: 'Health endpoint returned HTTP 503' } };
    case 'APP_UNREACHABLE':
      return { observed: 'unreachable', details: { http_status: null, url: URLS[service], error: '<urlopen error [Errno 111] Connection refused>' } };
    default:
      return { observed: 'failed', details: { active_state: 'failed', result: 'exit-code', exec_main_status: '1' } };
  }
}

export function buildSampleIncidents(now = Date.now()) {
  let n = 0;
  const make = (service, type, status, host, ago, code) => {
    n += 1;
    const { observed, details } = detailsFor(type, service);
    const at = naive(now, ago);
    return {
      id: `65f0a1b2c3d4e5f6a7b8c9${String(n).padStart(2, '0')}`,
      incident_id: `INC-${code}`,
      host_id: host,
      service,
      type,
      observed_status: observed,
      status,
      observations: [{ at, state: observed, details }],
      created_at: at,
      last_seen_at: at,
    };
  };

  const A = 'nexora-vm-01';
  const B = 'nexora-vm-02';
  const history = [
    ['rh-service', 'SERVICE_STOPPED', A, 20 * HOUR, '4C1E07A9'],
    ['compta-service', 'HEALTH_CHECK_FAILED', A, 1.4 * DAY, '9B2D5E10'],
    ['rh-service', 'APP_UNREACHABLE', B, 2.1 * DAY, 'A7F30C44'],
    ['compta-daily-report.service', 'JOB_FAILED', A, 2.6 * DAY, '31D8B6F2'],
    ['compta-service', 'SERVICE_STOPPED', A, 3.2 * DAY, 'E50A9C7B'],
    ['rh-service', 'HEALTH_CHECK_FAILED', B, 3.9 * DAY, '6F42D1A8'],
    ['compta-service', 'APP_UNREACHABLE', A, 4.5 * DAY, '08C7E3B5'],
    ['compta-daily-report.service', 'JOB_FAILED', B, 5.1 * DAY, 'D93B20F6'],
    ['rh-service', 'SERVICE_STOPPED', A, 6.0 * DAY, '5A8E4C17'],
    ['compta-service', 'HEALTH_CHECK_FAILED', B, 6.8 * DAY, 'BC10F7D3'],
    ['rh-service', 'HEALTH_CHECK_FAILED', A, 8.3 * DAY, '27E9A64C'],
    ['compta-daily-report.service', 'JOB_FAILED', A, 9.4 * DAY, 'F4C6182E'],
    ['compta-service', 'SERVICE_STOPPED', B, 11.2 * DAY, '73B5D90A'],
    ['rh-service', 'APP_UNREACHABLE', A, 12.5 * DAY, '1D07CE82'],
  ];

  return [
    make('compta-service', 'HEALTH_CHECK_FAILED', 'OPEN', A, 12 * MIN, '7F3A91C2'),
    make('compta-daily-report.service', 'JOB_FAILED', 'NEEDS_HUMAN', A, 5 * HOUR, 'C2E84B05'),
    ...history.map(([s, t, h, ago, code]) => make(s, t, 'RESOLVED', h, ago, code)),
  ];
}
