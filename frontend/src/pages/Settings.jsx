import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Calendar,
  CreditCard,
  DatabaseBackup,
  Download,
  Landmark,
  Palette,
  Shield,
  SlidersHorizontal,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import PageHeader from '../components/common/PageHeader';
import EmptyState from '../components/common/EmptyState';
import { settingsService } from '../services/settingsService';
import { authService } from '../services/authService';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { NAV_ITEMS } from '../layouts/Sidebar';
import { formatINR } from '../utils/currency';
import { formatDate, formatDateTime } from '../utils/date';
import { getAvatarFromSettings, getRoleFromSettings, resizeAvatarToDataUrl } from '../utils/profile';

const TABS = [
  { key: 'profile', label: 'Profile', icon: User },
  { key: 'accounts', label: 'Bank Accounts', icon: Landmark },
  { key: 'cards', label: 'Cards', icon: CreditCard },
  { key: 'security', label: 'Security & Devices', icon: Shield },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'weekly', label: 'Weekly Summary', icon: Calendar },
  { key: 'appearance', label: 'Theme & Language', icon: Palette },
  { key: 'customize', label: 'Customization', icon: SlidersHorizontal },
  { key: 'backup', label: 'Backup & Restore', icon: DatabaseBackup },
];

const DASHBOARD_CARDS = [
  ['total_income', 'Total Income'],
  ['total_expenses', 'Total Expenses'],
  ['remaining_balance', 'Remaining Balance'],
  ['total_spent', 'Total Amount Spent'],
  ['actual_savings', 'Actual Savings'],
  ['monthly_target', 'Monthly Savings Target'],
];

export default function Settings() {
  const [activeTab, setActiveTab] = useState('profile');
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user, refreshUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => settingsService.get(),
  });
  const { data: notifPrefs } = useQuery({
    queryKey: ['notif-prefs'],
    queryFn: () => settingsService.getNotifications(),
  });
  const { data: bankAccounts = [] } = useQuery({
    queryKey: ['bank-accounts'],
    queryFn: () => settingsService.listBankAccounts(),
    enabled: activeTab === 'accounts',
  });
  const { data: cards = [] } = useQuery({
    queryKey: ['payment-cards'],
    queryFn: () => settingsService.listCards(),
    enabled: activeTab === 'cards',
  });
  const { data: sessions = [] } = useQuery({
    queryKey: ['sessions'],
    queryFn: () => authService.listSessions(),
    enabled: activeTab === 'security',
  });
  const { data: weekly } = useQuery({
    queryKey: ['weekly-summary'],
    queryFn: () => settingsService.weeklySummary(),
    enabled: activeTab === 'weekly',
  });

  const [profileForm, setProfileForm] = useState({ full_name: '', email: '', mobile_number: '', role_title: '' });
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [notifForm, setNotifForm] = useState(null);
  const [pwForm, setPwForm] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [newCodes, setNewCodes] = useState(null);
  const [regenLoading, setRegenLoading] = useState(false);
  const [acctForm, setAcctForm] = useState({
    bank_name: '',
    account_nickname: '',
    account_type: 'Savings',
    account_number: '',
    ifsc_code: '',
    is_primary: false,
  });
  const [cardForm, setCardForm] = useState({
    card_nickname: '',
    bank_name: '',
    card_type: 'Debit',
    last_four_digits: '',
    expiry_month: '',
    expiry_year: '',
  });

  useEffect(() => {
    if (user) {
      setProfileForm({
        full_name: user.full_name || '',
        email: user.email || '',
        mobile_number: user.mobile_number || '',
        role_title: getRoleFromSettings(settings),
      });
    }
    setAvatarPreview(getAvatarFromSettings(settings));
  }, [user, settings]);

  useEffect(() => {
    if (notifPrefs) setNotifForm(notifPrefs);
  }, [notifPrefs]);

  const updateSettingsMutation = useMutation({
    mutationFn: (payload) => settingsService.update(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(['settings'], updated);
      if (updated.theme) setTheme(updated.theme);
      toast.success('Preferences saved.');
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to save settings.'),
  });

  const handleProfileSave = async (e) => {
    e.preventDefault();
    try {
      await settingsService.updateProfile({
        full_name: profileForm.full_name,
        email: profileForm.email,
        mobile_number: profileForm.mobile_number,
      });
      const nextPrefs = {
        ...(settings?.chart_preferences || {}),
        role_title: profileForm.role_title.trim() || 'Personal Member',
        avatar_data: avatarPreview || null,
      };
      const updatedSettings = await settingsService.update({ chart_preferences: nextPrefs });
      queryClient.setQueryData(['settings'], updatedSettings);
      await refreshUser();
      toast.success('Profile & photo updated.');
    } catch (err) {
      toast.error(err.userMessage || 'Unable to update profile.');
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeAvatarToDataUrl(file, 240);
      setAvatarPreview(dataUrl);
      const nextPrefs = {
        ...(settings?.chart_preferences || {}),
        avatar_data: dataUrl,
      };
      const updatedSettings = await settingsService.update({ chart_preferences: nextPrefs });
      queryClient.setQueryData(['settings'], updatedSettings);
      toast.success('Profile picture updated!');
    } catch (err) {
      toast.error(err.message || 'Unable to upload image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAvatarRemove = async () => {
    setAvatarPreview(null);
    const nextPrefs = { ...(settings?.chart_preferences || {}) };
    delete nextPrefs.avatar_data;
    const updatedSettings = await settingsService.update({ chart_preferences: nextPrefs });
    queryClient.setQueryData(['settings'], updatedSettings);
    toast.success('Profile picture removed.');
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    try {
      await authService.changePassword(pwForm);
      setPwForm({ current_password: '', new_password: '', confirm_password: '' });
      toast.success('Password updated. Other device sessions were signed out.');
      queryClient.invalidateQueries({ queryKey: ['sessions'] });
    } catch (err) {
      toast.error(err.userMessage || 'Unable to update password.');
    }
  };

  const handleAddAccount = async (e) => {
    e.preventDefault();
    try {
      await settingsService.addBankAccount(acctForm);
      queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
      setAcctForm({
        bank_name: '',
        account_nickname: '',
        account_type: 'Savings',
        account_number: '',
        ifsc_code: '',
        is_primary: false,
      });
      toast.success('Bank account saved securely (masked).');
    } catch (err) {
      toast.error(err.userMessage || 'Unable to add bank account.');
    }
  };

  const handleAddCard = async (e) => {
    e.preventDefault();
    try {
      await settingsService.addCard({
        ...cardForm,
        expiry_month: cardForm.expiry_month ? Number(cardForm.expiry_month) : null,
        expiry_year: cardForm.expiry_year ? Number(cardForm.expiry_year) : null,
      });
      queryClient.invalidateQueries({ queryKey: ['payment-cards'] });
      setCardForm({
        card_nickname: '',
        bank_name: '',
        card_type: 'Debit',
        last_four_digits: '',
        expiry_month: '',
        expiry_year: '',
      });
      toast.success('Card added (last 4 digits only).');
    } catch (err) {
      toast.error(err.userMessage || 'Unable to add card.');
    }
  };

  const handleNotifSave = async () => {
    try {
      await settingsService.updateNotifications(notifForm);
      queryClient.invalidateQueries({ queryKey: ['notif-prefs'] });
      toast.success('Notification preferences saved.');
    } catch (err) {
      toast.error(err.userMessage || 'Unable to update preferences.');
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const backup = await settingsService.exportBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `paynest_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Backup exported (credentials excluded).');
    } catch {
      toast.error('Backup export failed.');
    }
  };

  const handleRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await settingsService.restoreBackup(parsed);
      queryClient.invalidateQueries();
      toast.success(`Restored: ${JSON.stringify(res.restored)}`);
    } catch (err) {
      toast.error(err.userMessage || 'Invalid backup file.');
    } finally {
      e.target.value = '';
    }
  };

  const toggleListItem = (field, itemKey) => {
    const current = Array.isArray(settings?.[field]) ? settings[field] : [];
    const next = current.includes(itemKey)
      ? current.filter((k) => k !== itemKey)
      : [...current, itemKey];
    updateSettingsMutation.mutate({ [field]: next });
  };

  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle="Manage profile, accounts, security, notifications, themes, backup, and customization."
      />

      <div className="settings-grid">
        {/* Side tabs */}
        <div className="card" style={{ padding: 10, height: 'fit-content', display: 'flex', flexDirection: 'column', gap: 3 }}>
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`nav-item ${activeTab === key ? 'active' : ''}`}
              style={{ width: '100%', background: activeTab === key ? 'var(--color-primary-soft)' : 'transparent', border: 'none', textAlign: 'left' }}
            >
              <Icon size={16} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Active Panel */}
        <div className="card">
          {activeTab === 'profile' && (
            <form onSubmit={handleProfileSave} style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 540 }}>
              <h3 style={{ fontSize: 16, fontWeight: 600 }}>Profile Settings</h3>

              {/* Profile Picture Uploader */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 16,
                  flexWrap: 'wrap',
                  padding: 16,
                  borderRadius: 'var(--radius-lg)',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <div
                  style={{
                    width: 76,
                    height: 76,
                    borderRadius: '50%',
                    overflow: 'hidden',
                    background: 'var(--color-primary-soft)',
                    color: 'var(--color-primary)',
                    border: '3px solid var(--color-primary)',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 28,
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt="Profile"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    (user?.full_name || 'U').charAt(0).toUpperCase()
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="font-semibold" style={{ fontSize: 14 }}>Profile Picture</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer' }}>
                      <Upload size={14} /> {avatarPreview ? 'Change Photo' : 'Upload Photo'}
                      <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleAvatarChange} />
                    </label>
                    {avatarPreview && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={handleAvatarRemove}>
                        Remove
                      </button>
                    )}
                  </div>
                  <span className="text-muted" style={{ fontSize: 11.5 }}>JPG, PNG, or WebP · Auto-cropped & saved to MySQL</span>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Full Name</label>
                <input className="form-input" value={profileForm.full_name} onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })} required />
              </div>
              <div className="form-group">
                <label className="form-label">Role / Title (Displayed on Dashboard)</label>
                <input
                  className="form-input"
                  placeholder="e.g. Software Engineer, Student, Designer"
                  value={profileForm.role_title}
                  onChange={(e) => setProfileForm({ ...profileForm, role_title: e.target.value })}
                  maxLength={60}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Email Address</label>
                <input type="email" className="form-input" value={profileForm.email} onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })} required />
              </div>
              <div className="form-group">
                <label className="form-label">Mobile Number</label>
                <input className="form-input" value={profileForm.mobile_number} onChange={(e) => setProfileForm({ ...profileForm, mobile_number: e.target.value })} required />
              </div>
              <div>
                <button type="submit" className="btn btn-primary">Save Profile</button>
              </div>
            </form>
          )}

          {activeTab === 'accounts' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 600 }}>Bank Accounts</h3>
                <p className="text-muted" style={{ fontSize: 12.5 }}>Account numbers are masked automatically. Banking passwords and PINs are never stored.</p>
              </div>
              <form onSubmit={handleAddAccount} className="form-grid">
                <div className="form-group">
                  <label className="form-label">Bank Name *</label>
                  <input className="form-input" value={acctForm.bank_name} onChange={(e) => setAcctForm({ ...acctForm, bank_name: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Account Nickname *</label>
                  <input className="form-input" value={acctForm.account_nickname} onChange={(e) => setAcctForm({ ...acctForm, account_nickname: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Account Type</label>
                  <select className="form-select" value={acctForm.account_type} onChange={(e) => setAcctForm({ ...acctForm, account_type: e.target.value })}>
                    <option value="Savings">Savings</option>
                    <option value="Salary">Salary</option>
                    <option value="Current">Current</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Account Number (will be masked) *</label>
                  <input className="form-input" value={acctForm.account_number} onChange={(e) => setAcctForm({ ...acctForm, account_number: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label className="form-label">IFSC Code (Optional)</label>
                  <input className="form-input" value={acctForm.ifsc_code} onChange={(e) => setAcctForm({ ...acctForm, ifsc_code: e.target.value })} />
                </div>
                <div className="form-col-full">
                  <button type="submit" className="btn btn-primary btn-sm">Add Bank Account</button>
                </div>
              </form>
              {bankAccounts.length === 0 ? (
                <EmptyState icon={Landmark} title="No bank accounts saved" />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {bankAccounts.map((a) => (
                    <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                      <div>
                        <div className="font-semibold">{a.account_nickname} · {a.bank_name}</div>
                        <div className="text-muted" style={{ fontSize: 12.5 }}>{a.account_type} · {a.masked_account_number} {a.ifsc_code ? `· ${a.ifsc_code}` : ''}</div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon btn-sm"
                        style={{ color: 'var(--color-expense)' }}
                        onClick={async () => {
                          await settingsService.deleteBankAccount(a.id);
                          queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'cards' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 600 }}>Saved Card Metadata</h3>
                <p className="text-muted" style={{ fontSize: 12.5 }}>Only the nickname, bank, type, and last 4 digits are stored. Never enter full card numbers or CVV.</p>
              </div>
              <form onSubmit={handleAddCard} className="form-grid">
                <div className="form-group">
                  <label className="form-label">Card Nickname *</label>
                  <input className="form-input" value={cardForm.card_nickname} onChange={(e) => setCardForm({ ...cardForm, card_nickname: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Bank Name *</label>
                  <input className="form-input" value={cardForm.bank_name} onChange={(e) => setCardForm({ ...cardForm, bank_name: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Card Type</label>
                  <select className="form-select" value={cardForm.card_type} onChange={(e) => setCardForm({ ...cardForm, card_type: e.target.value })}>
                    <option value="Debit">Debit</option>
                    <option value="Credit">Credit</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Last 4 Digits *</label>
                  <input className="form-input" maxLength={4} pattern="\d{4}" placeholder="4242" value={cardForm.last_four_digits} onChange={(e) => setCardForm({ ...cardForm, last_four_digits: e.target.value.replace(/\D/g, '') })} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Expiry Month (Optional)</label>
                  <input type="number" min="1" max="12" className="form-input" value={cardForm.expiry_month} onChange={(e) => setCardForm({ ...cardForm, expiry_month: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Expiry Year (Optional)</label>
                  <input type="number" min="2024" max="2060" className="form-input" value={cardForm.expiry_year} onChange={(e) => setCardForm({ ...cardForm, expiry_year: e.target.value })} />
                </div>
                <div className="form-col-full">
                  <button type="submit" className="btn btn-primary btn-sm">Add Card</button>
                </div>
              </form>
              {cards.length === 0 ? (
                <EmptyState icon={CreditCard} title="No cards added" />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {cards.map((c) => (
                    <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                      <div>
                        <div className="font-semibold">{c.card_nickname} · {c.bank_name}</div>
                        <div className="text-muted" style={{ fontSize: 12.5 }}>{c.card_type} •••• {c.last_four_digits} {c.expiry_month && c.expiry_year ? `· Exp ${String(c.expiry_month).padStart(2, '0')}/${c.expiry_year}` : ''}</div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon btn-sm"
                        style={{ color: 'var(--color-expense)' }}
                        onClick={async () => {
                          await settingsService.deleteCard(c.id);
                          queryClient.invalidateQueries({ queryKey: ['payment-cards'] });
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'security' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              <form onSubmit={handlePasswordChange} style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 460 }}>
                <h3 style={{ fontSize: 16, fontWeight: 600 }}>Change Password</h3>
                <input type="password" className="form-input" placeholder="Current password" value={pwForm.current_password} onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })} required />
                <input type="password" className="form-input" placeholder="New password" value={pwForm.new_password} onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })} required />
                <input type="password" className="form-input" placeholder="Confirm new password" value={pwForm.confirm_password} onChange={(e) => setPwForm({ ...pwForm, confirm_password: e.target.value })} required />
                <button type="submit" className="btn btn-primary btn-sm" style={{ width: 'fit-content' }}>Update Password</button>
              </form>

              <div>
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Account Recovery Codes</h3>
                <p className="text-muted" style={{ fontSize: 12.5, marginBottom: 10 }}>
                  Generate a fresh set of 8 single-use codes. Previous unused codes will be replaced immediately.
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={regenLoading}
                    onClick={async () => {
                      setRegenLoading(true);
                      try {
                        const res = await authService.regenerateRecoveryCodes();
                        setNewCodes(res.recovery_codes || []);
                        toast.success('New recovery codes generated. Save them safely!');
                      } catch (err) {
                        toast.error(err.userMessage || 'Unable to generate recovery codes.');
                      } finally {
                        setRegenLoading(false);
                      }
                    }}
                  >
                    {regenLoading ? 'Generating...' : 'Regenerate Recovery Codes'}
                  </button>
                  {newCodes?.length > 0 && (
                    <>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(newCodes.join('\n'));
                          toast.success('Recovery codes copied!');
                        }}
                      >
                        Copy All
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          const blob = new Blob(
                            [`PAYNEST Recovery Codes (Single-Use)\n\n${newCodes.join('\n')}\n`],
                            { type: 'text/plain' }
                          );
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = 'paynest_recovery_codes.txt';
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                      >
                        Download .txt
                      </button>
                    </>
                  )}
                </div>
                {newCodes?.length > 0 && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, 1fr)',
                      gap: 10,
                      marginTop: 12,
                      padding: 16,
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-color)',
                      borderRadius: 'var(--radius-md)',
                      fontFamily: 'monospace',
                      fontSize: 14,
                      fontWeight: 600,
                      textAlign: 'center',
                    }}
                  >
                    {newCodes.map((c) => <div key={c}>{c}</div>)}
                  </div>
                )}
              </div>

              <div>
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Authorized Devices & Active Sessions</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {sessions.map((s) => (
                    <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                      <div>
                        <div className="font-semibold" style={{ fontSize: 13.5 }}>
                          {s.device_name} {s.is_current && <span className="badge badge-income" style={{ marginLeft: 6 }}>This device</span>}
                        </div>
                        <div className="text-muted" style={{ fontSize: 12 }}>
                          IP: {s.ip_address || 'Unknown'} · Last active: {formatDateTime(s.last_used_at)}
                        </div>
                      </div>
                      {!s.is_current && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={async () => {
                            await authService.revokeSession(s.id);
                            queryClient.invalidateQueries({ queryKey: ['sessions'] });
                            toast.success('Session revoked.');
                          }}
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <button type="button" className="btn btn-danger btn-sm" onClick={logout}>
                  Sign Out of This Device
                </button>
              </div>
            </div>
          )}

          {activeTab === 'notifications' && notifForm && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 480 }}>
              <h3 style={{ fontSize: 16, fontWeight: 600 }}>Notification Preferences</h3>
              {[
                ['salary_reminders', 'Salary Reminders'],
                ['bill_reminders', 'Bill Reminders'],
                ['emi_reminders', 'EMI Reminders'],
                ['calendar_notifications', 'Calendar Notifications'],
                ['security_alerts', 'Security Alerts'],
                ['weekly_expense_summary', 'Weekly Expense Summary (Saturdays)'],
                ['browser_notifications', 'Browser Notifications'],
              ].map(([key, label]) => (
                <label key={key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border-color)', cursor: 'pointer' }}>
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(notifForm[key])}
                    onChange={(e) => setNotifForm({ ...notifForm, [key]: e.target.checked })}
                  />
                </label>
              ))}
              <div>
                <button type="button" className="btn btn-primary" onClick={handleNotifSave}>Save Notification Settings</button>
              </div>
            </div>
          )}

          {activeTab === 'weekly' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 600 }}>Weekly Expense Summary</h3>
                {weekly && (
                  <p className="text-muted" style={{ fontSize: 12.5 }}>
                    {formatDate(weekly.period_start)} – {formatDate(weekly.period_end)} (generated automatically every Saturday)
                  </p>
                )}
              </div>
              {weekly && (
                <>
                  <div className="grid-cards-2">
                    <div style={{ padding: 14, borderRadius: 'var(--radius-md)', background: 'var(--color-expense-soft)' }}>
                      <div className="text-muted" style={{ fontSize: 12 }}>Total Weekly Expenses</div>
                      <div className="tabular-nums font-bold text-expense" style={{ fontSize: 22 }}>
                        {formatINR(weekly.comparison.current)}
                      </div>
                      <div className="text-muted" style={{ fontSize: 12 }}>
                        Previous week: {formatINR(weekly.comparison.previous)}
                      </div>
                    </div>
                    <div style={{ padding: 14, borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)' }}>
                      <div className="text-muted" style={{ fontSize: 12 }}>Highest Spending Category</div>
                      <div className="font-bold" style={{ fontSize: 18 }}>
                        {weekly.highest_category?.name || 'None'}
                      </div>
                      {weekly.highest_category && (
                        <div className="tabular-nums text-secondary" style={{ fontSize: 13 }}>
                          {formatINR(weekly.highest_category.amount)} ({weekly.highest_category.percentage.toFixed(1)}%)
                        </div>
                      )}
                    </div>
                  </div>
                  <div>
                    <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Spending Observations (Rule-Based)</h4>
                    <ul style={{ paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, color: 'var(--text-secondary)' }}>
                      {weekly.observations.map((obs, idx) => <li key={idx}>{obs}</li>)}
                    </ul>
                  </div>
                </>
              )}
            </div>
          )}

          {activeTab === 'appearance' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 480 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>Theme</h3>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {[
                    ['light', 'Light (Off-Cream & Blue)', '#2563eb'],
                    ['dark', 'Dark (Charcoal · Blue · Purple)', '#7c3aed'],
                  ].map(([mode, label, swatch]) => (
                    <button
                      key={mode}
                      type="button"
                      className={`btn btn-sm ${theme === mode ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ gap: 8 }}
                      onClick={() => {
                        setTheme(mode);
                        updateSettingsMutation.mutate({ theme: mode });
                      }}
                    >
                      <span
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: '50%',
                          background: swatch,
                          border: theme === mode ? '1.5px solid #fff' : 'none',
                        }}
                      />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Language</label>
                <select
                  className="form-select"
                  value={settings?.language || 'en'}
                  onChange={(e) => updateSettingsMutation.mutate({ language: e.target.value })}
                >
                  <option value="en">English (Default)</option>
                  <option value="ta">தமிழ் (Tamil – Ready)</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Currency Display</label>
                <select
                  className="form-select"
                  value={settings?.currency_display || 'INR'}
                  onChange={(e) => updateSettingsMutation.mutate({ currency_display: e.target.value })}
                >
                  <option value="INR">INR (₹)</option>
                </select>
              </div>
            </div>
          )}

          {activeTab === 'customize' && settings && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 10 }}>Dashboard Cards Visibility</h3>
                <div className="grid-cards-2">
                  {DASHBOARD_CARDS.map(([key, label]) => (
                    <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13.5 }}>
                      <input
                        type="checkbox"
                        checked={(settings.visible_dashboard_cards || []).includes(key)}
                        onChange={() => toggleListItem('visible_dashboard_cards', key)}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <h3 style={{ fontSize: 16, fontWeight: 600, marginBottom: 10 }}>Sidebar Modules Visibility</h3>
                <div className="grid-cards-2">
                  {NAV_ITEMS.filter((n) => n.key !== 'settings').map((item) => (
                    <label key={item.key} style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13.5 }}>
                      <input
                        type="checkbox"
                        checked={(settings.visible_sidebar_items || []).includes(item.key)}
                        onChange={() => toggleListItem('visible_sidebar_items', item.key)}
                      />
                      {item.label}
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'backup' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 520 }}>
              <h3 style={{ fontSize: 16, fontWeight: 600 }}>Backup & Restore</h3>
              <p className="text-secondary" style={{ fontSize: 13.5 }}>
                Export your financial records as a JSON backup. Passwords, session tokens, passkeys, and recovery codes are strictly excluded.
              </p>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" onClick={handleDownloadBackup}>
                  <Download size={16} /> Export Backup (JSON)
                </button>
                <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
                  <Upload size={16} /> Restore Backup
                  <input type="file" accept="application/json" style={{ display: 'none' }} onChange={handleRestoreFile} />
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
