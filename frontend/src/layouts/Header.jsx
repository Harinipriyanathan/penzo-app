import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Calendar,
  LogOut,
  Menu,
  Settings,
  User,
  CheckCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import ThemeSwitcher from '../components/common/ThemeSwitcher';
import { getAvatarFromSettings } from '../utils/profile';
import { NAV_ITEMS } from './Sidebar';

const EXTRA_TITLES = {
  '/reports': 'Analytics & Reports',
};

export default function Header({ onOpenMobileMenu, unreadCount = 0, notifications = [], onMarkAllRead, settingsData }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const avatarUrl = getAvatarFromSettings(settingsData);

  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const menuRef = useRef(null);
  const notifRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const matched = NAV_ITEMS.find((item) => pathname.startsWith(item.path));
  const pageTitle = matched?.label || EXTRA_TITLES[pathname] || 'Dashboard';

  const todayLabel = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="app-header">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
        <button
          type="button"
          className="btn btn-ghost btn-icon mobile-menu-btn"
          onClick={onOpenMobileMenu}
          aria-label="Open menu"
        >
          <Menu size={20} />
        </button>
        <div style={{ minWidth: 0 }}>
          <h1
            style={{
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: '-0.02em',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {pageTitle}
          </h1>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div
          className="hide-mobile"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 12px',
            borderRadius: 'var(--radius-full)',
            background: 'var(--bg-secondary)',
            color: 'var(--text-secondary)',
            fontSize: 12.5,
            fontWeight: 500,
          }}
        >
          <Calendar size={14} />
          {todayLabel}
        </div>

        <ThemeSwitcher variant="header" />

        {/* Notifications */}
        <div ref={notifRef} style={{ position: 'relative' }}>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label="Notifications"
            style={{ position: 'relative' }}
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 6,
                  minWidth: 16,
                  height: 16,
                  padding: '0 4px',
                  borderRadius: 999,
                  background: 'var(--color-expense)',
                  color: '#fff',
                  fontSize: 10,
                  fontWeight: 700,
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div
              className="modal-animate"
              style={{
                position: 'absolute',
                right: 0,
                top: 44,
                width: 320,
                maxWidth: 'calc(100vw - 24px)',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-lg)',
                overflow: 'hidden',
                zIndex: 300,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 14px',
                  borderBottom: '1px solid var(--border-color)',
                }}
              >
                <span style={{ fontWeight: 600, fontSize: 13.5 }}>Notifications</span>
                {unreadCount > 0 && onMarkAllRead && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={onMarkAllRead}
                    style={{ height: 26, padding: '0 8px', fontSize: 11.5 }}
                  >
                    <CheckCheck size={13} /> Mark read
                  </button>
                )}
              </div>
              <div style={{ maxHeight: 280, overflowY: 'auto' }}>
                {notifications.length === 0 ? (
                  <p className="text-muted" style={{ padding: 20, textAlign: 'center', fontSize: 13 }}>
                    You are all caught up.
                  </p>
                ) : (
                  notifications.slice(0, 6).map((n) => (
                    <div
                      key={n.id}
                      style={{
                        padding: '11px 14px',
                        borderBottom: '1px solid var(--border-color)',
                        background: n.is_read ? 'transparent' : 'var(--color-primary-soft)',
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{n.title}</div>
                      <div className="text-secondary" style={{ fontSize: 12, marginTop: 2 }}>
                        {n.message}
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div style={{ padding: 8, textAlign: 'center', background: 'var(--bg-main)' }}>
                <Link
                  to="/calendar"
                  onClick={() => setNotifOpen(false)}
                  style={{ fontSize: 12.5, fontWeight: 500 }}
                >
                  Open Calendar & Reminders
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* User profile menu */}
        <div ref={menuRef} style={{ position: 'relative' }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setMenuOpen((v) => !v)}
            style={{ padding: '0 8px', gap: 8 }}
          >
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                overflow: 'hidden',
                background: 'var(--color-primary-soft)',
                color: 'var(--color-primary)',
                border: avatarUrl ? '2px solid var(--color-primary)' : 'none',
                display: 'grid',
                placeItems: 'center',
                fontWeight: 700,
                fontSize: 13,
              }}
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                (user?.full_name || 'U').charAt(0).toUpperCase()
              )}
            </div>
            <span className="hide-mobile" style={{ fontWeight: 500, fontSize: 13 }}>
              {user?.full_name?.split(' ')[0] || 'Account'}
            </span>
          </button>

          {menuOpen && (
            <div
              className="modal-animate"
              style={{
                position: 'absolute',
                right: 0,
                top: 44,
                width: 220,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-lg)',
                padding: 6,
                zIndex: 300,
              }}
            >
              <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border-color)', marginBottom: 4 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{user?.full_name}</div>
                <div className="text-muted" style={{ fontSize: 11.5, wordBreak: 'break-all' }}>
                  {user?.email}
                </div>
              </div>
              <Link
                to="/settings"
                onClick={() => setMenuOpen(false)}
                className="nav-item"
                style={{ padding: '8px 10px' }}
              >
                <User size={15} /> Profile
              </Link>
              <Link
                to="/settings"
                onClick={() => setMenuOpen(false)}
                className="nav-item"
                style={{ padding: '8px 10px' }}
              >
                <Settings size={15} /> Settings
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="nav-item"
                style={{
                  width: '100%',
                  background: 'none',
                  border: 'none',
                  padding: '8px 10px',
                  color: 'var(--color-expense)',
                }}
              >
                <LogOut size={15} /> Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
