/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useMemo } from 'react';
import { listIncidents } from '../api/incidents.js';
import { getBackendHealth } from '../api/health.js';
import { config } from '../config/env.js';
import { useResource } from '../hooks/useResource.js';
import { deriveAllComponents, summarizeInfrastructure } from '../domain/incidents.js';

const MonitoringContext = createContext(null);

// Shared, polled data used by the top bar, sidebar badge and Monitoring page.
export function MonitoringProvider({ children }) {
  const incidents = useResource(({ signal }) => listIncidents({}, { signal }), [], { pollMs: config.pollMs });
  const health = useResource(({ signal }) => getBackendHealth({ signal }), [], { pollMs: config.pollMs });

  const value = useMemo(() => {
    const list = incidents.data ?? null;
    const components = list ? deriveAllComponents(list) : null;
    const summary = list ? summarizeInfrastructure(components, list) : null;
    const connection = health.error ? 'offline' : health.data ? 'online' : 'checking';
    return {
      incidents,
      health,
      list,
      components,
      summary,
      connection,
      refreshAll: () => { incidents.reload(); health.reload(); },
    };
  }, [incidents, health]);

  return <MonitoringContext.Provider value={value}>{children}</MonitoringContext.Provider>;
}

export function useMonitoring() {
  const ctx = useContext(MonitoringContext);
  if (!ctx) throw new Error('useMonitoring must be used inside <MonitoringProvider>');
  return ctx;
}
