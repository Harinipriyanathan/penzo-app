import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  EyeOff,
  Lightbulb,
  Pencil,
  PiggyBank,
  Plus,
  Receipt,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import PageHeader from '../components/common/PageHeader';
import SummaryCard from '../components/common/SummaryCard';
import ChartContainer from '../components/common/ChartContainer';
import DataTable from '../components/common/DataTable';
import Modal from '../components/common/Modal';
import ConfirmDialog from '../components/common/ConfirmDialog';
import CurrencyInput from '../components/common/CurrencyInput';
import ProgressBar from '../components/common/ProgressBar';
import EmptyState from '../components/common/EmptyState';
import { trackingService } from '../services/trackingService';
import { useToast } from '../context/ToastContext';
import { formatCompactINR, formatINR, formatPercent } from '../utils/currency';
import { MONTHS } from '../utils/date';

export default function Tracking() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const now = new Date();

  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());

  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState(null);
  const [deletingTarget, setDeletingTarget] = useState(null);
  const [detailMonth, setDetailMonth] = useState(null);

  const [targetForm, setTargetForm] = useState({
    target_month: now.getMonth() + 1,
    target_year: now.getFullYear(),
    expected_income: '',
    max_expense_budget: '',
    desired_savings: '',
    notes: '',
  });

  const periodParams = { month: selectedMonth, year: selectedYear };

  const { data: overview } = useQuery({
    queryKey: ['tracking', 'overview', periodParams],
    queryFn: () => trackingService.overview(periodParams),
  });

  const { data: sixMonthData = [] } = useQuery({
    queryKey: ['tracking', 'six-month'],
    queryFn: () => trackingService.sixMonthSummary(),
  });

  const { data: comparison } = useQuery({
    queryKey: ['tracking', 'comparison', periodParams],
    queryFn: () => trackingService.monthlyComparison(periodParams),
  });

  const { data: targets = [] } = useQuery({
    queryKey: ['tracking', 'targets'],
    queryFn: () => trackingService.listTargets(),
  });

  const { data: suggestions = [] } = useQuery({
    queryKey: ['tracking', 'suggestions', periodParams],
    queryFn: () => trackingService.suggestions(periodParams),
  });

  const { data: history = [] } = useQuery({
    queryKey: ['tracking', 'history'],
    queryFn: () => trackingService.history(12),
  });

  const invalidateAll = () => {
    ['tracking', 'dashboard'].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
  };

  const saveTargetMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      id ? trackingService.updateTarget(id, payload) : trackingService.saveTarget(payload),
    onSuccess: () => {
      invalidateAll();
      toast.success('Monthly target saved.');
      setTargetModalOpen(false);
      setEditingTarget(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to save target.'),
  });

  const deleteTargetMutation = useMutation({
    mutationFn: (id) => trackingService.deleteTarget(id),
    onSuccess: () => {
      invalidateAll();
      toast.success('Monthly target deleted.');
      setDeletingTarget(null);
    },
  });

  const suggestionStatusMutation = useMutation({
    mutationFn: ({ id, status, category }) =>
      trackingService.updateSuggestionStatus(id, {
        status,
        month: selectedMonth,
        year: selectedYear,
        category_name: category,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tracking', 'suggestions'] });
      toast.success('Suggestion status updated.');
    },
  });

  const openSetTarget = (existing = null) => {
    if (existing) {
      setEditingTarget(existing);
      setTargetForm({
        target_month: existing.target_month,
        target_year: existing.target_year,
        expected_income: existing.expected_income,
        max_expense_budget: existing.max_expense_budget,
        desired_savings: existing.desired_savings,
        notes: existing.notes || '',
      });
    } else {
      const nextDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      setEditingTarget(null);
      setTargetForm({
        target_month: nextDate.getMonth() + 1,
        target_year: nextDate.getFullYear(),
        expected_income: '',
        max_expense_budget: '',
        desired_savings: '',
        notes: '',
      });
    }
    setTargetModalOpen(true);
  };

  const handleTargetSubmit = (e) => {
    e.preventDefault();
    saveTargetMutation.mutate({
      id: editingTarget?.id,
      payload: {
        target_month: Number(targetForm.target_month),
        target_year: Number(targetForm.target_year),
        expected_income: Number(targetForm.expected_income || 0),
        max_expense_budget: Number(targetForm.max_expense_budget || 0),
        desired_savings: Number(targetForm.desired_savings || 0),
        notes: targetForm.notes.trim() || null,
      },
    });
  };

  const cards = overview?.cards || {};
  const years = Array.from({ length: 6 }, (_, i) => now.getFullYear() + 1 - i);

  const historyColumns = [
    { key: 'label', label: 'Month', render: (r) => <span className="font-semibold">{r.label}</span> },
    { key: 'income', label: 'Income', align: 'right', render: (r) => <span className="tabular-nums text-income font-semibold">{formatINR(r.income)}</span> },
    { key: 'expenses', label: 'Expenses', align: 'right', render: (r) => <span className="tabular-nums text-expense font-semibold">{formatINR(r.expenses)}</span> },
    { key: 'savings', label: 'Actual Savings', align: 'right', render: (r) => <span className="tabular-nums font-bold">{formatINR(r.savings)}</span> },
    { key: 'target', label: 'Savings Target', align: 'right', render: (r) => <span className="tabular-nums text-target">{formatINR(r.target)}</span> },
    { key: 'target_achievement', label: 'Achievement', align: 'right', render: (r) => <span className="tabular-nums">{r.target_achievement.toFixed(1)}%</span> },
    {
      key: 'action',
      label: '',
      align: 'right',
      render: (r) => (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDetailMonth(r)}>
          Details →
        </button>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Financial Tracking"
        subtitle="Six-month performance tracking, monthly comparison, expense reduction targets, and rule-based suggestions."
        actions={
          <>
            <select
              className="form-select"
              style={{ width: 'auto', minWidth: 130 }}
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
            >
              {MONTHS.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
            <select
              className="form-select"
              style={{ width: 'auto', minWidth: 96 }}
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
            >
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <button type="button" className="btn btn-primary" onClick={() => openSetTarget()}>
              <Plus size={16} /> Set Monthly Target
            </button>
          </>
        }
      />

      {/* 15.1 Four Summary Cards */}
      <div className="grid-cards-4" style={{ marginBottom: 20 }}>
        <SummaryCard
          title="Monthly Income"
          value={cards.monthly_income?.current}
          previousValue={cards.monthly_income?.previous}
          percentChange={cards.monthly_income?.percent_change}
          accent="income"
          icon={TrendingUp}
        />
        <SummaryCard
          title="Monthly Expenses"
          value={cards.monthly_expenses?.current}
          previousValue={cards.monthly_expenses?.previous}
          percentChange={cards.monthly_expenses?.percent_change}
          accent="expense"
          invertTrend
          icon={Receipt}
        />
        <SummaryCard
          title="Monthly Savings"
          value={cards.monthly_savings?.current}
          previousValue={cards.monthly_savings?.previous}
          percentChange={cards.monthly_savings?.percent_change}
          accent="savings"
          icon={PiggyBank}
        />
        <SummaryCard
          title="Monthly Savings Target"
          value={cards.monthly_target?.current}
          previousValue={cards.monthly_target?.previous}
          percentChange={cards.monthly_target?.percent_change}
          accent="target"
          icon={Target}
        />
      </div>

      {/* 15.2 Main Six-Month Grouped Bar Chart */}
      <div style={{ marginBottom: 20 }}>
        <ChartContainer
          title="Six-Month Financial Performance"
          subtitle="Income (Green) · Expenses (Red) · Savings (Yellow) · Savings Target (Pink)"
          height={390}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={sixMonthData}
              margin={{ top: 14, right: 20, left: 6, bottom: 10 }}
              barGap={4}
              barCategoryGap="22%"
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
              <XAxis dataKey="month" stroke="var(--text-muted)" fontSize={12.5} tickLine={false} />
              <YAxis
                tickFormatter={formatCompactINR}
                stroke="var(--text-muted)"
                fontSize={12}
                tickLine={false}
                width={66}
              />
              <Tooltip
                formatter={(value, name) => [formatINR(value), name]}
                contentStyle={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 10,
                  boxShadow: 'var(--shadow-md)',
                }}
              />
              <Legend
                align="right"
                verticalAlign="bottom"
                wrapperStyle={{ paddingTop: 12, fontSize: 12.5 }}
              />
              <Bar dataKey="income" name="Income" fill="#4caf7d" radius={[5, 5, 0, 0]} maxBarSize={28} />
              <Bar dataKey="expenses" name="Expenses / Spent" fill="#e06c65" radius={[5, 5, 0, 0]} maxBarSize={28} />
              <Bar dataKey="savings" name="Savings" fill="#f0c94d" radius={[5, 5, 0, 0]} maxBarSize={28} />
              <Bar dataKey="target" name="Savings Target" fill="#ec8cb0" radius={[5, 5, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>
      </div>

      {/* 15.3 Monthly Comparison */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h3 style={{ fontSize: 15.5, fontWeight: 600 }}>Monthly Comparison</h3>
            <p className="text-muted" style={{ fontSize: 12.5 }}>
              {comparison?.current_label} vs {comparison?.previous_label}
            </p>
          </div>
        </div>
        <div className="grid-cards-4">
          {(comparison?.metrics || []).map((m) => {
            const good = m.invert ? m.difference <= 0 : m.difference >= 0;
            const TrendIcon = m.difference >= 0 ? TrendingUp : TrendingDown;
            return (
              <div
                key={m.label}
                style={{
                  padding: 14,
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-main)',
                }}
              >
                <div className="text-muted" style={{ fontSize: 12 }}>{m.label}</div>
                <div className="tabular-nums font-bold" style={{ fontSize: 18, marginTop: 4 }}>{formatINR(m.current)}</div>
                <div className="text-muted tabular-nums" style={{ fontSize: 12, marginTop: 2 }}>
                  Previous: {formatINR(m.previous)}
                </div>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    marginTop: 6,
                    fontSize: 12,
                    fontWeight: 600,
                    color: m.difference === 0 ? 'var(--text-muted)' : good ? 'var(--color-income)' : 'var(--color-expense)',
                  }}
                >
                  <TrendIcon size={14} />
                  {formatINR(m.difference, { showSign: true })} ({formatPercent(m.percent_change, true)})
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 15.4 Monthly Expense Reduction Targets + 15.5 Rule-Based Suggestions */}
      <div className="grid-cards-2" style={{ marginBottom: 20 }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ fontSize: 15.5, fontWeight: 600 }}>Monthly Expense Reduction Targets</h3>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => openSetTarget()}>
              <Plus size={14} /> Add Target
            </button>
          </div>
          {targets.length === 0 ? (
            <EmptyState
              icon={Target}
              title="No monthly targets set"
              description="Set next month's maximum expense budget and desired savings goal."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {targets.map((t) => {
                const badgeClass =
                  t.status === 'Target Achieved'
                    ? 'badge-income'
                    : t.status === 'Needs Attention'
                    ? 'badge-expense'
                    : 'badge-info';
                const barColor =
                  t.status === 'Needs Attention' ? 'var(--color-expense)' : 'var(--color-income)';
                return (
                  <div
                    key={t.id}
                    style={{
                      padding: 14,
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-color)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="font-semibold">{t.month_label}</span>
                        <span className={`badge ${badgeClass}`}>{t.status}</span>
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => openSetTarget(t)}>
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon btn-sm"
                          style={{ color: 'var(--color-expense)' }}
                          onClick={() => setDeletingTarget(t)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="grid-cards-3" style={{ fontSize: 12 }}>
                      <div>
                        <span className="text-muted">Prev Exp: </span>
                        <strong className="tabular-nums">{formatINR(t.previous_month_expenses)}</strong>
                      </div>
                      <div>
                        <span className="text-muted">Current Exp: </span>
                        <strong className="tabular-nums">{formatINR(t.current_month_expenses)}</strong>
                      </div>
                      <div>
                        <span className="text-muted">Budget: </span>
                        <strong className="tabular-nums">{formatINR(t.max_expense_budget)}</strong>
                      </div>
                    </div>

                    <ProgressBar value={t.target_achievement_percentage} color={barColor} height={8} />

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }} className="text-muted">
                      <span>Remaining Budget: <strong className="tabular-nums">{formatINR(t.remaining_budget)}</strong></span>
                      <span>Reduced: <strong className="tabular-nums">{formatINR(t.amount_reduced, { showSign: true })}</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 15.5 Rule-Based Saving Suggestions (Zero AI) */}
        <div className="card">
          <div style={{ marginBottom: 14 }}>
            <h3 style={{ fontSize: 15.5, fontWeight: 600 }}>Saving Suggestions</h3>
            <p className="text-muted" style={{ fontSize: 12.5 }}>
              Deterministic rule-based comparison against the previous month (never modifies records automatically).
            </p>
          </div>
          {suggestions.length === 0 ? (
            <EmptyState
              icon={Lightbulb}
              title="No spending spikes detected"
              description="Categories that increase compared to last month will appear here with actionable suggestions."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {suggestions.map((s) => (
                <div
                  key={s.id}
                  style={{
                    padding: 13,
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)',
                    opacity: s.status === 'Not Relevant' ? 0.55 : 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span className="font-semibold">{s.category}</span>
                    <span className="badge badge-expense tabular-nums">+{formatINR(s.difference)}</span>
                  </div>
                  <div className="text-muted tabular-nums" style={{ fontSize: 12 }}>
                    Previous: {formatINR(s.previous_amount)} → Current: {formatINR(s.current_amount)}
                  </div>
                  <p className="text-secondary" style={{ fontSize: 13 }}>{s.suggested_action}</p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span className={`badge ${s.status === 'Reviewed' ? 'badge-income' : 'badge-neutral'}`}>
                      {s.status}
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ height: 28, fontSize: 11.5 }}
                        onClick={() =>
                          suggestionStatusMutation.mutate({
                            id: s.id,
                            status: 'Reviewed',
                            category: s.category,
                          })
                        }
                      >
                        <CheckCircle2 size={13} /> Reviewed
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ height: 28, fontSize: 11.5 }}
                        onClick={() =>
                          suggestionStatusMutation.mutate({
                            id: s.id,
                            status: 'Not Relevant',
                            category: s.category,
                          })
                        }
                      >
                        <EyeOff size={13} /> Not Relevant
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 15.6 Tracking History */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-color)' }}>
          <h3 style={{ fontSize: 15.5, fontWeight: 600 }}>Tracking History (Last 12 Months)</h3>
        </div>
        <DataTable columns={historyColumns} data={history} keyField="label" />
      </div>

      {/* Set Monthly Target Modal */}
      <Modal
        isOpen={targetModalOpen}
        onClose={() => setTargetModalOpen(false)}
        title={editingTarget ? 'Edit Monthly Target' : 'Set Monthly Target'}
        subtitle="Plan expected income, maximum expense budget, and desired savings."
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setTargetModalOpen(false)}>Cancel</button>
            <button type="submit" form="target-form" className="btn btn-primary" disabled={saveTargetMutation.isPending}>
              {saveTargetMutation.isPending ? 'Saving...' : 'Save Target'}
            </button>
          </>
        }
      >
        <form id="target-form" onSubmit={handleTargetSubmit} className="form-grid">
          <div className="form-group">
            <label className="form-label">Target Month *</label>
            <select
              className="form-select"
              value={targetForm.target_month}
              onChange={(e) => setTargetForm({ ...targetForm, target_month: Number(e.target.value) })}
            >
              {MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Target Year *</label>
            <input
              type="number"
              min="2000"
              max="2100"
              className="form-input"
              value={targetForm.target_year}
              onChange={(e) => setTargetForm({ ...targetForm, target_year: Number(e.target.value) })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Expected Income</label>
            <CurrencyInput
              value={targetForm.expected_income}
              onChange={(e) => setTargetForm({ ...targetForm, expected_income: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Maximum Expense Budget *</label>
            <CurrencyInput
              value={targetForm.max_expense_budget}
              onChange={(e) => setTargetForm({ ...targetForm, max_expense_budget: e.target.value })}
              required
            />
          </div>
          <div className="form-group form-col-full">
            <label className="form-label">Desired Savings</label>
            <CurrencyInput
              value={targetForm.desired_savings}
              onChange={(e) => setTargetForm({ ...targetForm, desired_savings: e.target.value })}
            />
          </div>
          <div className="form-group form-col-full">
            <label className="form-label">Notes (Optional)</label>
            <textarea
              className="form-textarea"
              value={targetForm.notes}
              onChange={(e) => setTargetForm({ ...targetForm, notes: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* History Month Detail Modal */}
      <Modal
        isOpen={Boolean(detailMonth)}
        onClose={() => setDetailMonth(null)}
        title={detailMonth ? `${detailMonth.label} – Analysis` : ''}
        width={480}
      >
        {detailMonth && (
          <div className="grid-cards-2" style={{ gap: 12 }}>
            <Stat label="Salary Income (Net)" value={formatINR(detailMonth.salary_income)} />
            <Stat label="Additional Income" value={formatINR(detailMonth.additional_income)} />
            <Stat label="Total Income" value={formatINR(detailMonth.income)} color="var(--color-income)" />
            <Stat label="Total Expenses" value={formatINR(detailMonth.expenses)} color="var(--color-expense)" />
            <Stat label="Actual Savings" value={formatINR(detailMonth.savings)} color="var(--color-savings)" />
            <Stat label="Savings Target" value={formatINR(detailMonth.target)} color="var(--color-target)" />
            <Stat label="Savings %" value={`${detailMonth.savings_percentage.toFixed(1)}%`} />
            <Stat label="EMI Payments" value={formatINR(detailMonth.loan_payments)} />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deletingTarget)}
        onClose={() => setDeletingTarget(null)}
        onConfirm={() => deleteTargetMutation.mutate(deletingTarget.id)}
        title="Delete Monthly Target"
        message={deletingTarget ? `Delete target for ${deletingTarget.month_label}?` : ''}
        confirmLabel="Delete"
        loading={deleteTargetMutation.isPending}
      />
    </div>
  );
}

function Stat({ label, value, color }) {
  return (
    <div style={{ padding: 12, borderRadius: 'var(--radius-md)', background: 'var(--bg-main)', border: '1px solid var(--border-color)' }}>
      <div className="text-muted" style={{ fontSize: 11.5 }}>{label}</div>
      <div className="tabular-nums font-bold" style={{ fontSize: 16, marginTop: 2, color: color || 'var(--text-primary)' }}>
        {value}
      </div>
    </div>
  );
}
