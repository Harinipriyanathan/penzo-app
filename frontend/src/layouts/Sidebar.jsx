import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Briefcase,
  TrendingUp,
  Receipt,
  ArrowLeftRight,
  Landmark,
  CalendarDays,
  BarChart3,
  PiggyBank,
  Target,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import BrandLogo from '../components/common/BrandLogo';

export const NAV_ITEMS = [
  { key: 'dashboard', path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'salary', path: '/salary', label: 'Salary Details', icon: Briefcase },
  { key: 'income', path: '/income', label: 'Income', icon: TrendingUp },
  { key: 'expenses', path: '/expenses', label: 'Expenses', icon: Receipt },
  { key: 'transactions', path: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { key: 'loans', path: '/loans', label: 'Loans & EMI', icon: Landmark },
  { key: 'calendar', path: '/calendar', label: 'Calendar & Reminders', icon: CalendarDays },
  { key: 'analytics', path: '/analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { key: 'savings', path: '/savings', label: 'Saving Goals', icon: PiggyBank },
  { key: 'tracking', path: '/tracking', label: 'Tracking', icon: Target },
  { key: 'settings', path: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  visibleItems,
}) {
  const allowed =
    Array.isArray(visibleItems) && visibleItems.length > 0
      ? NAV_ITEMS.filter((item) => item.key === 'settings' || visibleItems.includes(item.key))
      : NAV_ITEMS;

  return (
    <>
      <div
        className={`sidebar-overlay ${mobileOpen ? 'visible' : ''}`}
        onClick={onCloseMobile}
      />
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-brand">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, overflow: 'hidden' }}>
            <BrandLogo size={36} />
            {!collapsed && (
              <span
                style={{
                  fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
                  fontSize: 18,
                  fontWeight: 800,
                  letterSpacing: '-0.025em',
                }}
              >
                PENZO
              </span>
            )}
          </div>
          {mobileOpen && (
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {allowed.map(({ key, path, label, icon: Icon }) => (
            <NavLink
              key={key}
              to={path}
              onClick={onCloseMobile}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              title={collapsed ? label : undefined}
            >
              <Icon size={18} style={{ flexShrink: 0 }} />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer collapse-btn-desktop">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onToggleCollapse}
            style={{ width: '100%', justifyContent: collapsed ? 'center' : 'flex-start' }}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
