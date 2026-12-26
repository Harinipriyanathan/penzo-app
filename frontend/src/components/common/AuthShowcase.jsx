import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck, TrendingUp, Zap } from 'lucide-react';
import api from '../../services/api';
import ThemeSwitcher from './ThemeSwitcher';
import BrandLogo from './BrandLogo';

const PREVIEW_BARS = [
  { label: 'Jul', inc: 72, exp: 44, sav: 28 },
  { label: 'Aug', inc: 78, exp: 48, sav: 32 },
  { label: 'Sep', inc: 75, exp: 39, sav: 38 },
  { label: 'Oct', inc: 86, exp: 46, sav: 42 },
  { label: 'Nov', inc: 90, exp: 41, sav: 52 },
  { label: 'Dec', inc: 96, exp: 45, sav: 56 },
];

export function ServerStatusBadge() {
  const [status, setStatus] = useState('checking'); // checking | online | offline

  useEffect(() => {
    let active = true;
    api
      .get('/health', { timeout: 5000 })
      .then((res) => {
        if (!active) return;
        setStatus(res.data?.database === 'connected' ? 'online' : 'offline');
      })
      .catch(() => {
        if (!active) return;
        setStatus('offline');
      });
    return () => {
      active = false;
    };
  }, []);

  const label =
    status === 'online'
      ? 'API & MySQL Connected'
      : status === 'offline'
      ? 'Backend Offline (Start uvicorn on port 8000)'
      : 'Checking server connection...';

  return (
    <div className={`auth-status-pill ${status}`}>
      <span className="auth-status-dot" />
      {label}
    </div>
  );
}

export default function AuthShowcase({
  heading = 'Master your salary, spending, and savings in one calm workspace.',
  subtitle = 'PENZO connects your monthly income, daily expenses, loans, EMIs, reminders, and six-month targets with exact decimal accounting.',
}) {
  return (
    <div className="auth-showcase">
      <ThemeSwitcher floating variant="header" />
      <div className="auth-showcase-inner">
        <div className="auth-brand">
          <BrandLogo size={46} inverted />
          <div>
            <div className="auth-brand-name">PENZO</div>
            <div style={{ fontSize: 12, color: 'rgba(226,232,240,0.75)' }}>
              Personal Finance & Saving Goals
            </div>
          </div>
        </div>
      </div>

      <div className="auth-showcase-inner" style={{ margin: '36px 0' }}>
        <h1 className="auth-hero-title">{heading}</h1>
        <p className="auth-hero-sub">{subtitle}</p>

        {/* Decorative UI preview card (explicitly labeled as layout preview) */}
        <div className="auth-preview-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 11.5, color: 'rgba(226,232,240,0.7)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Workspace Preview
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>6-Month Cash Flow Tracking</div>
            </div>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '4px 10px',
                borderRadius: 999,
                background: 'rgba(52,211,153,0.18)',
                color: '#6ee7b7',
                fontSize: 11.5,
                fontWeight: 600,
              }}
            >
              <TrendingUp size={13} /> Live Charts
            </span>
          </div>

          <div className="auth-preview-bars" aria-hidden="true">
            {PREVIEW_BARS.map((m) => (
              <div className="auth-bar-group" key={m.label}>
                <div className="auth-bar" style={{ height: `${m.inc}%`, background: '#4ade80' }} />
                <div className="auth-bar" style={{ height: `${m.exp}%`, background: '#f87171' }} />
                <div className="auth-bar" style={{ height: `${m.sav}%`, background: '#facc15' }} />
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: 11, color: 'rgba(226,232,240,0.72)' }}>
            {PREVIEW_BARS.map((m) => (
              <span key={m.label}>{m.label}</span>
            ))}
          </div>
        </div>

        <div className="auth-feature-row">
          <span className="auth-feature-pill"><ShieldCheck size={14} /> Secure Sessions</span>
          <span className="auth-feature-pill"><CheckCircle2 size={14} /> Decimal Accuracy</span>
          <span className="auth-feature-pill"><Zap size={14} /> Rule-Based (Zero AI)</span>
        </div>
      </div>

      <div className="auth-showcase-inner" style={{ fontSize: 12.5, color: 'rgba(226,232,240,0.68)' }}>
        100% private · Stored locally in your MySQL database (`paynest_db`) · INR Ready
      </div>
    </div>
  );
}
