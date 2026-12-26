import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import api, { getStoredToken } from '../../services/api';

/**
 * Instant 1-click Light (Off-Cream & Blue) / Dark (Charcoal, Blue & Purple) toggle.
 */
export default function ThemeSwitcher({ floating = false }) {
  const { theme, setTheme } = useTheme();

  const applyMode = async (mode) => {
    setTheme(mode);
    if (getStoredToken()) {
      try {
        await api.put('/settings', { theme: mode });
      } catch {
        // Keep instant local toggle even if offline
      }
    }
  };

  return (
    <div
      role="group"
      aria-label="Theme switcher"
      style={{
        position: floating ? 'fixed' : 'relative',
        top: floating ? 16 : undefined,
        right: floating ? 16 : undefined,
        zIndex: floating ? 400 : undefined,
        display: 'inline-flex',
        alignItems: 'center',
        padding: 3,
        borderRadius: 999,
        background: 'var(--bg-secondary)',
        border: '1px solid var(--border-color)',
        boxShadow: floating ? 'var(--shadow-sm)' : 'none',
        gap: 2,
      }}
    >
      <button
        type="button"
        onClick={() => applyMode('light')}
        aria-pressed={theme === 'light'}
        title="Light Theme (Off-Cream & Blue)"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          height: 30,
          padding: '0 10px',
          borderRadius: 999,
          border: 'none',
          fontSize: 12,
          fontWeight: 600,
          background: theme === 'light' ? '#2563eb' : 'transparent',
          color: theme === 'light' ? '#ffffff' : 'var(--text-secondary)',
          transition: 'all 200ms ease',
        }}
      >
        <Sun size={14} />
        <span className="hide-mobile">Light</span>
      </button>

      <button
        type="button"
        onClick={() => applyMode('dark')}
        aria-pressed={theme === 'dark'}
        title="Dark Theme (Charcoal, Blue & Purple)"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          height: 30,
          padding: '0 10px',
          borderRadius: 999,
          border: 'none',
          fontSize: 12,
          fontWeight: 600,
          background:
            theme === 'dark' ? 'linear-gradient(135deg, #3b82f6 0%, #7c3aed 100%)' : 'transparent',
          color: theme === 'dark' ? '#ffffff' : 'var(--text-secondary)',
          transition: 'all 200ms ease',
        }}
      >
        <Moon size={14} />
        <span className="hide-mobile">Dark</span>
      </button>
    </div>
  );
}
