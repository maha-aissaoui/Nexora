import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import Topbar from './Topbar.jsx';
import { useStoredState } from '../../hooks/useStoredState.js';

export default function AppShell() {
  const [collapsed, setCollapsed] = useStoredState('nexora.sidebar.collapsed', false);
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className={`shell${collapsed ? ' is-collapsed' : ''}${open ? ' is-open' : ''}`}>
      <a className="skip-link" href="#main">Skip to content</a>
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      <div className="scrim" onClick={() => setOpen(false)} aria-hidden="true" />
      <div className="shell__main">
        <Topbar onMenu={() => setOpen(true)} />
        <main id="main" className="page" tabIndex={-1}><Outlet /></main>
      </div>
    </div>
  );
}
