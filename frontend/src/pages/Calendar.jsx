import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import PageHeader from '../components/common/PageHeader';
import Modal from '../components/common/Modal';
import ConfirmDialog from '../components/common/ConfirmDialog';
import CurrencyInput from '../components/common/CurrencyInput';
import EmptyState from '../components/common/EmptyState';
import { ReceiptGallery, ReceiptUploadField } from '../components/common/ReceiptUpload';
import { attachmentService } from '../services/attachmentService';
import { calendarService } from '../services/calendarService';
import { useToast } from '../context/ToastContext';
import { formatINR } from '../utils/currency';
import { MONTHS, formatDate, formatTime, todayISO } from '../utils/date';

const EVENT_CATEGORIES = [
  'Bill Payments',
  'EMI Payments',
  'Salary Dates',
  'Personal Reminders',
  'Other Financial Events',
];

const SCHEDULES = [
  { value: '7_days_before', label: '7 Days Before' },
  { value: '3_days_before', label: '3 Days Before' },
  { value: '1_day_before', label: '1 Day Before' },
  { value: 'on_due_date', label: 'On Due Date' },
];

const CAT_COLORS = {
  'Bill Payments': 'var(--color-expense)',
  'EMI Payments': 'var(--color-warning)',
  'Salary Dates': 'var(--color-income)',
  'Personal Reminders': 'var(--color-primary)',
  'Other Financial Events': 'var(--color-target)',
};

const EMPTY_FORM = (defaultDate = todayISO()) => ({
  title: '',
  category: 'Bill Payments',
  event_date: defaultDate,
  event_time: '09:00',
  amount: '',
  description: '',
  reminder_schedule: '1_day_before',
  status: 'Upcoming',
});

export default function CalendarPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [viewMode, setViewMode] = useState('month'); // month | week | day
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [receiptFile, setReceiptFile] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM());

  const { data: events = [] } = useQuery({
    queryKey: ['calendar-events'],
    queryFn: () => calendarService.listEvents(),
  });

  const invalidateAll = () => {
    ['calendar-events', 'notifications', 'dashboard'].forEach((k) =>
      queryClient.invalidateQueries({ queryKey: [k] })
    );
  };

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      id ? calendarService.updateEvent(id, payload) : calendarService.createEvent(payload),
    onSuccess: async (saved) => {
      if (receiptFile && saved?.id) {
        try {
          await attachmentService.upload('calendar', saved.id, receiptFile);
        } catch {
          toast.error('Reminder saved, but bill scan upload failed.');
        }
      }
      setReceiptFile(null);
      invalidateAll();
      toast.success(editing ? 'Reminder updated.' : 'Reminder added.');
      setFormOpen(false);
      setEditing(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to save reminder.'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }) => calendarService.setStatus(id, status),
    onSuccess: () => {
      invalidateAll();
      toast.success('Reminder status updated.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => calendarService.deleteEvent(id),
    onSuccess: () => {
      invalidateAll();
      toast.success('Reminder deleted.');
      setDeleting(null);
    },
  });

  const requestBrowserNotifications = async () => {
    if (!('Notification' in window)) {
      toast.info('Browser notifications are not supported in this browser.');
      return;
    }
    const permission = await window.Notification.requestPermission();
    if (permission === 'granted') {
      toast.success('Browser notifications enabled.');
    } else {
      toast.info('Notification permission was not granted.');
    }
  };

  const openAdd = (dateStr) => {
    setEditing(null);
    setForm(EMPTY_FORM(dateStr || todayISO()));
    setFormOpen(true);
  };

  const openEdit = (ev) => {
    setEditing(ev);
    setForm({
      title: ev.title,
      category: ev.category,
      event_date: ev.event_date,
      event_time: ev.event_time ? String(ev.event_time).slice(0, 5) : '',
      amount: ev.amount ?? '',
      description: ev.description || '',
      reminder_schedule: ev.reminder_schedule,
      status: ev.status,
    });
    setFormOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {
      title: form.title.trim(),
      category: form.category,
      event_date: form.event_date,
      event_time: form.event_time ? `${form.event_time}:00` : null,
      amount: form.amount !== '' && Number(form.amount) > 0 ? Number(form.amount) : null,
      description: form.description.trim() || null,
      reminder_schedule: form.reminder_schedule,
      status: form.status,
    };
    saveMutation.mutate({ id: editing?.id, payload });
  };

  const toISO = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const shiftPeriod = (dir) => {
    const next = new Date(cursorDate);
    if (viewMode === 'month') next.setMonth(next.getMonth() + dir);
    else if (viewMode === 'week') next.setDate(next.getDate() + dir * 7);
    else next.setDate(next.getDate() + dir);
    setCursorDate(next);
  };

  const eventsByDate = useMemo(() => {
    const map = {};
    for (const ev of events) {
      if (!map[ev.event_date]) map[ev.event_date] = [];
      map[ev.event_date].push(ev);
    }
    return map;
  }, [events]);

  const monthCells = useMemo(() => {
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    return cells;
  }, [cursorDate]);

  const weekDays = useMemo(() => {
    const start = new Date(cursorDate);
    start.setDate(start.getDate() - start.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursorDate]);

  const upcoming = events.filter((e) => e.status === 'Upcoming');
  const overdue = events.filter((e) => e.status === 'Overdue');
  const dayISO = toISO(cursorDate);

  return (
    <div>
      <PageHeader
        title="Calendar & Reminders"
        subtitle="Manage bill payments, EMIs, salary dates, and scheduled financial reminders."
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={requestBrowserNotifications}>
              <Bell size={15} /> Enable Alerts
            </button>
            <button type="button" className="btn btn-primary" onClick={() => openAdd()}>
              <Plus size={16} /> Add Reminder
            </button>
          </>
        }
      />

      <div className="card" style={{ marginBottom: 20 }}>
        {/* Calendar Toolbar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            marginBottom: 18,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-icon btn-sm" onClick={() => shiftPeriod(-1)}>
              <ChevronLeft size={16} />
            </button>
            <h3 style={{ fontSize: 16, fontWeight: 700, minWidth: 165, textAlign: 'center' }}>
              {viewMode === 'month' && `${MONTHS[cursorDate.getMonth()]?.label || ''} ${cursorDate.getFullYear()}`}
              {viewMode === 'week' && `${formatDate(toISO(weekDays[0]))} – ${formatDate(toISO(weekDays[6]))}`}
              {viewMode === 'day' && formatDate(dayISO)}
            </h3>
            <button type="button" className="btn btn-secondary btn-icon btn-sm" onClick={() => shiftPeriod(1)}>
              <ChevronRight size={16} />
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCursorDate(new Date())}>
              Today
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            {[['month', 'Monthly'], ['week', 'Weekly'], ['day', 'Daily']].map(([m, label]) => (
              <button
                key={m}
                type="button"
                className={`btn btn-sm ${viewMode === m ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setViewMode(m)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Monthly Grid */}
        {viewMode === 'month' && (
          <div className="table-responsive">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(95px, 1fr))', gap: 6 }}>
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="text-muted" style={{ fontSize: 12, fontWeight: 600, textAlign: 'center', paddingBottom: 6 }}>
                  {d}
                </div>
              ))}
              {monthCells.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} />;
                const iso = toISO(cell);
                const isToday = iso === todayISO();
                const dayEvents = eventsByDate[iso] || [];
                return (
                  <div
                    key={iso}
                    onClick={() => openAdd(iso)}
                    style={{
                      minHeight: 86,
                      padding: 6,
                      borderRadius: 'var(--radius-md)',
                      border: isToday ? '1.5px solid var(--color-primary)' : '1px solid var(--border-color)',
                      background: isToday ? 'var(--color-primary-soft)' : 'var(--bg-main)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <span style={{ fontSize: 12, fontWeight: isToday ? 700 : 500 }}>{cell.getDate()}</span>
                    {dayEvents.slice(0, 2).map((ev) => (
                      <div
                        key={ev.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(ev);
                        }}
                        style={{
                          fontSize: 10.5,
                          padding: '2px 6px',
                          borderRadius: 5,
                          background: 'var(--bg-surface)',
                          borderLeft: `3px solid ${CAT_COLORS[ev.category] || 'var(--color-primary)'}`,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={ev.amount ? `${ev.title} (${formatINR(ev.amount)})` : ev.title}
                      >
                        {ev.title} {ev.amount ? `· ${formatINR(ev.amount)}` : ''}
                      </div>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className="text-muted" style={{ fontSize: 10 }}>+{dayEvents.length - 2} more</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Weekly View */}
        {viewMode === 'week' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(110px, 1fr))', gap: 10, overflowX: 'auto' }}>
            {weekDays.map((d) => {
              const iso = toISO(d);
              const list = eventsByDate[iso] || [];
              return (
                <div
                  key={iso}
                  style={{
                    minHeight: 160,
                    padding: 10,
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)',
                    background: iso === todayISO() ? 'var(--color-primary-soft)' : 'var(--bg-main)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="font-semibold" style={{ fontSize: 12.5 }}>
                      {d.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit' })}
                    </span>
                    <button type="button" className="btn-ghost" style={{ border: 'none', padding: 2 }} onClick={() => openAdd(iso)}>
                      <Plus size={14} />
                    </button>
                  </div>
                  {list.map((ev) => (
                    <div
                      key={ev.id}
                      onClick={() => openEdit(ev)}
                      style={{
                        padding: 6,
                        borderRadius: 6,
                        background: 'var(--bg-surface)',
                        borderLeft: `3px solid ${CAT_COLORS[ev.category] || 'var(--color-primary)'}`,
                        fontSize: 11.5,
                        cursor: 'pointer',
                      }}
                    >
                      <div className="font-semibold">{ev.title}</div>
                      {ev.amount && (
                        <div className="tabular-nums font-semibold text-expense" style={{ fontSize: 11 }}>
                          {formatINR(ev.amount)}
                        </div>
                      )}
                      <div className="text-muted" style={{ fontSize: 10.5 }}>{formatTime(ev.event_time)}</div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}

        {/* Daily View */}
        {viewMode === 'day' && (
          <div>
            {(eventsByDate[dayISO] || []).length === 0 ? (
              <EmptyState
                title={`No reminders for ${formatDate(dayISO)}`}
                action={<button type="button" className="btn btn-primary btn-sm" onClick={() => openAdd(dayISO)}>Add Reminder</button>}
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {(eventsByDate[dayISO] || []).map((ev) => (
                  <ReminderRow
                    key={ev.id}
                    ev={ev}
                    onEdit={() => openEdit(ev)}
                    onComplete={() => statusMutation.mutate({ id: ev.id, status: 'Completed' })}
                    onDismiss={() => statusMutation.mutate({ id: ev.id, status: 'Dismissed' })}
                    onDelete={() => setDeleting(ev)}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Upcoming & Overdue Lists */}
      <div className="grid-cards-2">
        <div className="card">
          <h3 style={{ fontSize: 15.5, fontWeight: 600, marginBottom: 14 }}>Upcoming Reminders ({upcoming.length})</h3>
          {upcoming.length === 0 ? (
            <EmptyState title="No upcoming reminders" description="Add bill payments, EMI dates, or salary reminders." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {upcoming.map((ev) => (
                <ReminderRow
                  key={ev.id}
                  ev={ev}
                  onEdit={() => openEdit(ev)}
                  onComplete={() => statusMutation.mutate({ id: ev.id, status: 'Completed' })}
                  onDismiss={() => statusMutation.mutate({ id: ev.id, status: 'Dismissed' })}
                  onDelete={() => setDeleting(ev)}
                />
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h3 style={{ fontSize: 15.5, fontWeight: 600, marginBottom: 14, color: 'var(--color-expense)' }}>
            Overdue Reminders ({overdue.length})
          </h3>
          {overdue.length === 0 ? (
            <EmptyState title="Nothing overdue" description="Great job staying on top of your financial schedule." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {overdue.map((ev) => (
                <ReminderRow
                  key={ev.id}
                  ev={ev}
                  onEdit={() => openEdit(ev)}
                  onComplete={() => statusMutation.mutate({ id: ev.id, status: 'Completed' })}
                  onDismiss={() => statusMutation.mutate({ id: ev.id, status: 'Dismissed' })}
                  onDelete={() => setDeleting(ev)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Reminder' : 'Add Financial Reminder'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>Cancel</button>
            <button type="submit" form="cal-form" className="btn btn-primary" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : 'Save Reminder'}
            </button>
          </>
        }
      >
        <form id="cal-form" onSubmit={handleSubmit} className="form-grid">
          <div className="form-group form-col-full">
            <label className="form-label">Reminder Title *</label>
            <input
              className="form-input"
              placeholder="e.g. Electricity Bill Payment"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Category</label>
            <select
              className="form-select"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Reminder Schedule</label>
            <select
              className="form-select"
              value={form.reminder_schedule}
              onChange={(e) => setForm({ ...form, reminder_schedule: e.target.value })}
            >
              {SCHEDULES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Date *</label>
            <input
              type="date"
              className="form-input"
              value={form.event_date}
              onChange={(e) => setForm({ ...form, event_date: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Time</label>
            <input
              type="time"
              className="form-input"
              value={form.event_time}
              onChange={(e) => setForm({ ...form, event_time: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Amount (₹ – Optional)</label>
            <CurrencyInput
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              placeholder="e.g. 2500"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Status</label>
            <select
              className="form-select"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              {['Upcoming', 'Completed', 'Dismissed', 'Overdue'].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="form-group form-col-full">
            <label className="form-label">Description (Optional)</label>
            <textarea
              className="form-textarea"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <ReceiptUploadField
            file={receiptFile}
            onChange={setReceiptFile}
            label="Bill / Notice Scan (Optional)"
          />
          {editing?.id && (
            <div className="form-col-full">
              <ReceiptGallery entityType="calendar" entityId={editing.id} title="Attached Bill Scans" />
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleteMutation.mutate(deleting.id)}
        title="Delete Reminder"
        message={deleting ? `Delete reminder "${deleting.title}"?` : ''}
        confirmLabel="Delete"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}

function ReminderRow({ ev, onEdit, onComplete, onDismiss, onDelete }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
        padding: '10px 12px',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border-color)',
        borderLeft: `4px solid ${CAT_COLORS[ev.category] || 'var(--color-primary)'}`,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="font-semibold" style={{ fontSize: 13.5 }}>{ev.title}</span>
          {ev.amount > 0 && (
            <span className="badge badge-info tabular-nums" style={{ fontSize: 11.5, padding: '2px 8px' }}>
              {formatINR(ev.amount)}
            </span>
          )}
        </div>
        <div className="text-muted" style={{ fontSize: 12 }}>
          {ev.category} · {formatDate(ev.event_date)} {ev.event_time ? `at ${formatTime(ev.event_time)}` : ''}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Complete" onClick={onComplete} style={{ color: 'var(--color-income)' }}>
          <Check size={15} />
        </button>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Dismiss" onClick={onDismiss}>
          <X size={15} />
        </button>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Edit" onClick={onEdit}>
          <Pencil size={14} />
        </button>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Delete" onClick={onDelete} style={{ color: 'var(--color-expense)' }}>
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}
