import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Menu, Settings, Wifi, WifiOff } from 'lucide-react';
import { useMonitoring } from '../../context/MonitoringContext.jsx';
import { config } from '../../config/env.js';

const TITLES = { monitoring: 'Monitoring', incidents: 'Incidents', workflows: 'Workflows', executions: 'Executions', settings: 'Settings' };

function useCrumbs() {
  const [, root, id] = useLocation().pathname.split('/');
  const base = [{ label: 'Nexora', to: '/monitoring' }];
  if (!TITLES[root]) return [...base, { label: 'Not found' }];
  if (root === 'incidents' && id) return [...base, { label: 'Incidents', to: '/incidents' }, { label: 'Incident details' }];
  return [...base, { label: TITLES[root] }];
}

function SystemStatus() {
  const { summary, incidents } = useMonitoring();
  if (!summary) return incidents.error ? null : <span className="chip tone-neutral"><span className="dot" />Checking components</span>;
  const tone = summary.attention === 0 ? 'success' : summary.severe ? 'critical' : 'warning';
  const text = summary.attention === 0 ? 'No open incidents' : `${summary.attention} of ${summary.total} components need attention`;
  return <span className={`chip tone-${tone}`} role="status" aria-label={text} title={text}><span className="dot" aria-hidden="true" /><span className="label-long">{text}</span></span>;
}

function Connection() {
  const { connection } = useMonitoring();
  const meta = {
    online: ['success', 'Backend connected', Wifi],
    offline: ['critical', 'Backend offline', WifiOff],
    checking: ['neutral', 'Connecting', Wifi],
  }[connection];
  const [tone, text, Icon] = meta;
  return <span className={`chip tone-${tone}`} role="status"><Icon size={14} aria-hidden="true" /><span className="label-long">{text}</span></span>;
}

function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div className="menu" ref={ref}>
      <button type="button" className="profile-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="avatar" aria-hidden="true">IT</span><span className="meta--hide-sm">Technician</span>
      </button>
      {open && (
        <div className="menu__panel" role="menu">
          <div className="menu__head">
            <div className="cell-main">IT technician</div>
            <div className="cell-sub">Sign-in is not configured: the backend has no authentication yet.</div>
          </div>
          <Link to="/settings" className="menu__item" role="menuitem" onClick={() => setOpen(false)}><Settings size={15} aria-hidden="true" />Settings</Link>
        </div>
      )}
    </div>
  );
}

export default function Topbar({ onMenu }) {
  const crumbs = useCrumbs();
  return (
    <header className="topbar">
      <button type="button" className="btn btn--quiet icon-btn topbar__menu" onClick={onMenu} aria-label="Open navigation"><Menu size={18} /></button>
      <nav className="crumbs" aria-label="Breadcrumb">
        {crumbs.map((c, i) => (
          <span key={c.label} className={i === 0 ? 'crumb crumb-root' : 'crumb'}>
            {c.to ? <Link to={c.to} aria-label={i === 0 ? 'Nexora home' : undefined}>{i === 0 ? <img className="crumb__logo-light" src="/branding/nexora-logo-light.png" alt="Nexora" /> : c.label}</Link> : <span aria-current="page">{c.label}</span>}
            {i < crumbs.length - 1 && <ChevronRight size={14} aria-hidden="true" />}
          </span>
        ))}
      </nav>
      <div className="topbar__right">
        {config.useMocks && <span className="chip tone-warning" title="VITE_USE_MOCKS=true: sample data, not the backend"><span className="label-long">Sample data</span></span>}
        <SystemStatus />
        <Connection />
        <ProfileMenu />
      </div>
    </header>
  );
}
