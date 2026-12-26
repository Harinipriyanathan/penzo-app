import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, Copy, Eye, EyeOff, Mail, Phone, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import AuthShowcase, { ServerStatusBadge } from '../components/common/AuthShowcase';
import '../styles/auth.css';

function computePasswordStrength(pw) {
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw)) score += 1;
  if (/[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;

  const pct = (score / 5) * 100;
  if (score <= 2) return { score, pct, color: 'var(--color-expense)', label: 'Weak' };
  if (score <= 4) return { score, pct, color: 'var(--color-warning)', label: 'Good' };
  return { score, pct, color: 'var(--color-income)', label: 'Strong' };
}

export default function Register() {
  const navigate = useNavigate();
  const { register, pendingRecoveryCodes, clearPendingRecoveryCodes } = useAuth();
  const toast = useToast();

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    mobile_number: '',
    password: '',
    confirm_password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const strength = useMemo(() => computePasswordStrength(form.password), [form.password]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm_password) {
      setError('Password and confirm password do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await register(form);
      toast.success('Account created! Please save your recovery codes.');
    } catch (err) {
      setError(err.userMessage || 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyCodes = () => {
    if (!pendingRecoveryCodes) return;
    navigator.clipboard?.writeText(pendingRecoveryCodes.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (pendingRecoveryCodes) {
    return (
      <div className="auth-page">
        <AuthShowcase
          heading="Account created — save your recovery codes."
          subtitle="These single-use codes let you securely reset your password anytime without exposing your account."
        />
        <div className="auth-form-panel">
          <div className="auth-card modal-animate">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: 'var(--color-income-soft)',
                  color: 'var(--color-income)',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <ShieldCheck size={22} />
              </div>
              <div>
                <h2 style={{ fontSize: 19, fontWeight: 700 }}>Recovery Codes</h2>
                <p className="text-muted" style={{ fontSize: 12.5 }}>Save these in a safe place now.</p>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: 10,
                padding: 16,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                marginBottom: 18,
                fontFamily: 'monospace',
                fontSize: 14,
                fontWeight: 600,
                textAlign: 'center',
              }}
            >
              {pendingRecoveryCodes.map((code) => (
                <div key={code}>{code}</div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={copyCodes}>
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? 'Copied' : 'Copy Codes'}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={() => {
                  clearPendingRecoveryCodes();
                  navigate('/dashboard');
                }}
              >
                Open Dashboard
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <AuthShowcase
        heading="Build healthier money habits with total clarity."
        subtitle="Create your personal PENZO account in under a minute — complete with salary breakdowns, budgets, EMIs, and savings goals."
      />

      <div className="auth-form-panel">
        <div className="auth-card modal-animate" style={{ maxWidth: 490 }}>
          <ServerStatusBadge />

          <h2 className="auth-card-title">Create your account</h2>
          <p className="text-muted" style={{ fontSize: 13.5, marginTop: 4, marginBottom: 20 }}>
            Start organizing your personal finances securely in MySQL.
          </p>

          {error && (
            <div
              style={{
                padding: '11px 13px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--color-expense-soft)',
                border: '1px solid rgba(217, 83, 79, 0.28)',
                color: 'var(--color-expense)',
                fontSize: 13,
                marginBottom: 16,
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="form-grid">
            <div className="form-group form-col-full">
              <label className="form-label" htmlFor="reg-name">Full Name</label>
              <div style={{ position: 'relative' }}>
                <User size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  id="reg-name"
                  type="text"
                  className="form-input"
                  style={{ paddingLeft: 38, height: 42 }}
                  placeholder="e.g. Arun Kumar"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-email">Email Address</label>
              <div style={{ position: 'relative' }}>
                <Mail size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  id="reg-email"
                  type="email"
                  className="form-input"
                  style={{ paddingLeft: 36, height: 42 }}
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-mobile">Mobile Number</label>
              <div style={{ position: 'relative' }}>
                <Phone size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  id="reg-mobile"
                  type="tel"
                  className="form-input"
                  style={{ paddingLeft: 36, height: 42 }}
                  placeholder="+91 9876543210"
                  value={form.mobile_number}
                  onChange={(e) => setForm({ ...form, mobile_number: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-password">Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  className="form-input"
                  style={{ paddingRight: 38, height: 42 }}
                  placeholder="Abc@1234"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  style={{
                    position: 'absolute',
                    right: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    display: 'flex',
                  }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-confirm">Confirm Password</label>
              <input
                id="reg-confirm"
                type={showPassword ? 'text' : 'password'}
                className="form-input"
                style={{ height: 42 }}
                placeholder="Re-enter password"
                value={form.confirm_password}
                onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                required
              />
            </div>

            {form.password && (
              <div className="form-col-full">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span className="text-muted">Password strength</span>
                  <span style={{ fontWeight: 600, color: strength.color }}>{strength.label}</span>
                </div>
                <div className="pw-meter">
                  <div
                    className="pw-meter-fill"
                    style={{ width: `${strength.pct}%`, backgroundColor: strength.color }}
                  />
                </div>
              </div>
            )}

            <p className="text-muted form-col-full" style={{ fontSize: 12 }}>
              Use 8+ characters with uppercase, lowercase, number, and symbol (e.g., <code>Paynest@123</code>).
            </p>

            <button
              type="submit"
              className="btn btn-primary form-col-full"
              style={{ width: '100%', height: 44, fontSize: 14, marginTop: 2 }}
              disabled={submitting}
            >
              {submitting ? 'Creating Account...' : 'Create PENZO Account'}
            </button>
          </form>

          <p className="text-muted" style={{ textAlign: 'center', marginTop: 20, fontSize: 13.5 }}>
            Already have an account?{' '}
            <Link to="/login" className="font-semibold">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
