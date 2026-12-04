import { NavLink } from 'react-router-dom';
import { Activity, PanelLeftClose, PanelLeftOpen, Play, Settings, Siren, Workflow } from 'lucide-react';
import { useMonitoring } from '../../context/MonitoringContext.jsx';

const GROUPS = [
  { title: 'Operate', items: [
    { to: '/monitoring', label: 'Monitoring', icon: Activity },
    { to: '/incidents', label: 'Incidents', icon: Siren, badge: true },
  ] },
  { title: 'Automate', items: [
    { to: '/workflows', label: 'Workflows', icon: Workflow },
    { to: '/executions', label: 'Executions', icon: Play },
  ] },
];

function Item({ to, label, icon: Icon, badge }) {
  const { summary } = useMonitoring();
  const count = badge ? summary?.openIncidents : 0;
  return (
    <NavLink to={to} className={({ isActive }) => `nav__item${isActive ? ' is-active' : ''}`} title={label}>
      <Icon size={17} aria-hidden="true" />
      <span className="label">{label}</span>
      {count > 0 && <span className="nav__count" aria-label={`${count} open incidents`}>{count}</span>}
    </NavLink>
  );
}

export default function Sidebar({ collapsed, onToggle }) {
  return (
    <aside className="sidebar" aria-label="Primary">
      <div className="brand">
        {collapsed
          ? <img className="brand__app-icon" src="/branding/nexora-app-icon.png" alt="Nexora" />
          : <img className="brand__logo brand__logo--dark" src="/branding/nexora-logo-dark.png" alt="Nexora" />}
      </div>
      <nav className="nav" aria-label="Main navigation">
        {GROUPS.map((g) => (
          <div key={g.title} style={{ display: 'contents' }}>
            <div className="nav__group">{g.title}</div>
            {g.items.map((item) => <Item key={item.to} {...item} />)}
          </div>
        ))}
      </nav>
      <div className="sidebar__foot">
        <Item to="/settings" label="Settings" icon={Settings} />
        <button type="button" className="nav__item collapse-btn" onClick={onToggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} style={{ background: 'none', border: 0, font: 'inherit', cursor: 'pointer', width: '100%' }}>
          {collapsed ? <PanelLeftOpen size={17} aria-hidden="true" /> : <PanelLeftClose size={17} aria-hidden="true" />}
          <span className="label">Collapse</span>
        </button>
        <div className="profile">
          <span className="avatar" aria-hidden="true">IT</span>
          <span className="profile__text"><div className="profile__name">IT technician</div><div className="profile__role">Local session</div></span>
        </div>
      </div>
    </aside>
  );
}
