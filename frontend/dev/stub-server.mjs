// Minimal stand-in for the FastAPI backend, for working on the UI without MongoDB.
// Mirrors backend/incidents: same routes, filters, field names, naive UTC timestamps,
// newest-first ordering and 404 behaviour. Like the real backend it sends NO CORS headers.
//   npm run stub   (listens on PORT, default 8000)
import { createServer } from 'node:http';
import { buildSampleIncidents } from '../src/api/sampleData.js';

const PORT = Number(process.env.PORT ?? 8000);
const incidents = buildSampleIncidents();

const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

createServer((req, res) => {
  const url = new URL(req.url, 'http://stub');
  if (req.method !== 'GET') return send(res, 405, { detail: 'Method Not Allowed' });

  if (url.pathname === '/api/health') return send(res, 200, { status: 'ok', service: 'FixOps Backend' });

  if (url.pathname === '/api/incidents') {
    const q = Object.fromEntries(url.searchParams);
    const list = incidents
      .filter((i) => (!q.service || i.service === q.service) && (!q.type || i.type === q.type) && (!q.status || i.status === q.status))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return send(res, 200, list);
  }

  const match = url.pathname.match(/^\/api\/incidents\/([^/]+)$/);
  if (match) {
    const found = incidents.find((i) => i.id === match[1]);
    return found ? send(res, 200, found) : send(res, 404, { detail: 'Incident not found' });
  }
  return send(res, 404, { detail: 'Not Found' });
}).listen(PORT, () => console.log(`Nexora stub backend on http://localhost:${PORT}`));
