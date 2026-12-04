import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// In development the browser talks to the Vite server, which forwards /api/*
// to the FastAPI backend. This avoids CORS entirely while developing.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxy = {
    '/api': {
      target: env.VITE_DEV_PROXY_TARGET || 'http://localhost:8000',
      changeOrigin: true,
      // When the backend is down the proxy would answer a bare HTTP 500. Answer 502 with a
      // JSON body instead so the UI can tell "backend unreachable" from "backend error".
      configure: (proxy) => {
        proxy.on('error', (_err, _req, res) => {
          if (typeof res.writeHead === 'function' && !res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ detail: 'Backend unreachable (dev proxy)' }));
        });
      },
    },
  };
  return {
    plugins: [react()],
    server: { port: 5173, proxy },
    preview: { port: 4173, proxy },
    test: { environment: 'node' },
  };
});
