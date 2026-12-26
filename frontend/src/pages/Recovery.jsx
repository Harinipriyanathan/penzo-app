import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { authService } from '../services/authService';
import { useToast } from '../context/ToastContext';
import AuthShowcase, { ServerStatusBadge } from '../components/common/AuthShowcase';
import '../styles/auth.css';

export default function Recovery() {
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({
    email: '',
    recovery_code: '',
    new_password: '',
    confirm_password: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.new_password !== form.confirm_password) {
      setError('New password and confirm password do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await authService.recover(form);
      toast.success('Password reset successfully. Please sign in.');
      navigate('/login');
    } catch (err) {
      setError(err.userMessage || 'Invalid recovery details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <AuthShowcase
        heading="Securely recover access to your account."
        subtitle="Use one of your single-use recovery codes to set a new strong password and revoke old device sessions."
      />
      <div className="auth-form-panel">
        <div className="auth-card modal-animate">
          <ServerStatusBadge />

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 12,
                background: 'var(--color-primary-soft)',
                color: 'var(--color-primary)',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <KeyRound size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 700 }}>Account Recovery</h2>
              <p className="text-muted" style={{ fontSize: 12.5 }}>Reset with a single-use code</p>
            </div>
          </div>

          {error && (
            <div
              style={{
                padding: '11px 13px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--color-expense-soft)',
                color: 'var(--color-expense)',
                fontSize: 13,
                marginBottom: 16,
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-group">
              <label className="form-label">Registered Email</label>
              <input
                type="email"
                className="form-input"
                style={{ height: 42 }}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Recovery Code</label>
              <input
                type="text"
                className="form-input"
                style={{ height: 42, fontFamily: 'monospace' }}
                placeholder="e.g. A1B2-C3D4"
                value={form.recovery_code}
                onChange={(e) => setForm({ ...form, recovery_code: e.target.value.toUpperCase() })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">New Password</label>
              <input
                type="password"
                className="form-input"
                style={{ height: 42 }}
                value={form.new_password}
                onChange={(e) => setForm({ ...form, new_password: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Confirm New Password</label>
              <input
                type="password"
                className="form-input"
                style={{ height: 42 }}
                value={form.confirm_password}
                onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={submitting} style={{ height: 44, marginTop: 4 }}>
              {submitting ? 'Resetting...' : 'Reset Password'}
            </button>
          </form>

          <p className="text-muted" style={{ textAlign: 'center', marginTop: 18, fontSize: 13.5 }}>
            Remembered your password? <Link to="/login" className="font-semibold">Back to Sign In</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
