import PageHeader from '../components/ui/PageHeader.jsx';
import { useMonitoring } from '../context/MonitoringContext.jsx';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { config } from '../config/env.js';
import { MONITORED_COMPONENTS } from '../config/components.js';

export default function SettingsPage() {
  usePageTitle('Settings');
  const { connection, health } = useMonitoring();
  const status = { online: 'Connected', offline: 'Offline', checking: 'Connecting' }[connection];
  return (
    <>
      <PageHeader title="Settings" subtitle="How this console is connected. These values are read from the environment at build time." />
      <section className="panel" style={{ maxWidth: 760 }}>
        <div className="panel__head"><h2 className="panel__title">Connection</h2></div>
        <dl className="dl">
          <dt>Data source</dt><dd>{config.useMocks ? 'Sample data (VITE_USE_MOCKS=true)' : 'Live backend API'}</dd>
          <dt>API base URL</dt><dd className="mono">{config.apiBaseUrl}</dd>
          <dt>Backend status</dt><dd>{status}{health.data?.service ? ` (${health.data.service})` : ''}</dd>
          <dt>Auto-refresh</dt><dd>{config.pollMs ? `Every ${config.pollMs / 1000} seconds` : 'Off'}</dd>
        </dl>
      </section>
      <section className="panel" style={{ maxWidth: 760 }}>
        <div className="panel__head"><h2 className="panel__title">Monitored components</h2></div>
        <dl className="dl">
          {MONITORED_COMPONENTS.map((c) => (<div key={c.id} style={{ display: 'contents' }}><dt>{c.name}</dt><dd><span className="mono">{c.id}</span><div className="cell-sub">{c.description}</div></dd></div>))}
        </dl>
      </section>
    </>
  );
}
