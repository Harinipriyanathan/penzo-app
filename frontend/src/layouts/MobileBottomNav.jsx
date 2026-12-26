import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  ArrowLeftRight,
  LayoutDashboard,
  Menu,
  Receipt,
  Target,
} from 'lucide-react';

const MOBILE_TABS = [
  { path: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { path: '/expenses', label: 'Expenses', icon: Receipt },
  { path: '/transactions', label: 'Transfers', icon: ArrowLeftRight },
  { path: '/tracking', label: 'Tracking', icon: Target },
];

export default function MobileBottomNav({ onOpenMore }) {
  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile quick navigation">
      {MOBILE_TABS.map(({ path, label, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          className={({ isActive }) => `mobile-tab ${isActive ? 'active' : ''}`}
        >
          <Icon size={20} />
          <span>{label}</span>
        </NavLink>
      ))}
      <button type="button" className="mobile-tab" onClick={onOpenMore}>
        <Menu size={20} />
        <span>More</span>
      </button>
    </nav>
  );
}
