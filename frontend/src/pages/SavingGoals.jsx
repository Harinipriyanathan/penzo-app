import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Pencil, PiggyBank, Plus, PlusCircle, Trash2 } from 'lucide-react';
import PageHeader from '../components/common/PageHeader';
import SummaryCard from '../components/common/SummaryCard';
import Modal from '../components/common/Modal';
import ConfirmDialog from '../components/common/ConfirmDialog';
import CurrencyInput from '../components/common/CurrencyInput';
import ProgressBar from '../components/common/ProgressBar';
import EmptyState from '../components/common/EmptyState';
import { savingsService } from '../services/savingsService';
import { useToast } from '../context/ToastContext';
import { formatINR } from '../utils/currency';
import { formatDate, todayISO } from '../utils/date';

const GOAL_CATEGORIES = ['Emergency Fund', 'Education', 'Personal Purchase', 'Travel', 'Future Savings', 'Other'];

const EMPTY_GOAL = {
  goal_name: '',
  category: 'Emergency Fund',
  target_amount: '',
  current_saved_amount: '',
  target_date: '',
  description: '',
};

export default function SavingGoals() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [goalFormOpen, setGoalFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [goalForm, setGoalForm] = useState(EMPTY_GOAL);

  const [entryGoal, setEntryGoal] = useState(null);
  const [entryForm, setEntryForm] = useState({
    amount: '',
    entry_date: todayISO(),
    entry_type: 'contribution',
    notes: '',
  });

  const { data: overview } = useQuery({
    queryKey: ['savings-overview'],
    queryFn: () => savingsService.overview(),
  });

  const { data: goals = [] } = useQuery({
    queryKey: ['saving-goals'],
    queryFn: () => savingsService.listGoals(),
  });

  const { data: entries = [] } = useQuery({
    queryKey: ['savings-entries'],
    queryFn: () => savingsService.listEntries(),
  });

  const invalidateAll = () => {
    ['saving-goals', 'savings-overview', 'savings-entries', 'dashboard'].forEach((k) =>
      queryClient.invalidateQueries({ queryKey: [k] })
    );
  };

  const saveGoalMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      id ? savingsService.updateGoal(id, payload) : savingsService.createGoal(payload),
    onSuccess: () => {
      invalidateAll();
      toast.success(editing ? 'Saving goal updated.' : 'Saving goal created.');
      setGoalFormOpen(false);
      setEditing(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to save goal.'),
  });

  const deleteGoalMutation = useMutation({
    mutationFn: (id) => savingsService.deleteGoal(id),
    onSuccess: () => {
      invalidateAll();
      toast.success('Saving goal deleted.');
      setDeleting(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to delete goal.'),
  });

  const entryMutation = useMutation({
    mutationFn: (payload) => savingsService.addEntry(payload),
    onSuccess: () => {
      invalidateAll();
      toast.success('Savings entry recorded.');
      setEntryGoal(null);
      setEntryForm({ amount: '', entry_date: todayISO(), entry_type: 'contribution', notes: '' });
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to record entry.'),
  });

  const openAdd = () => {
    setEditing(null);
    setGoalForm(EMPTY_GOAL);
    setGoalFormOpen(true);
  };

  const openEdit = (g) => {
    setEditing(g);
    setGoalForm({
      goal_name: g.goal_name,
      category: g.category || 'Future Savings',
      target_amount: g.target_amount,
      current_saved_amount: g.current_saved_amount,
      target_date: g.target_date || '',
      description: g.description || '',
    });
    setGoalFormOpen(true);
  };

  const handleGoalSubmit = (e) => {
    e.preventDefault();
    saveGoalMutation.mutate({
      id: editing?.id,
      payload: {
        goal_name: goalForm.goal_name.trim(),
        category: goalForm.category,
        target_amount: Number(goalForm.target_amount),
        current_saved_amount: Number(goalForm.current_saved_amount || 0),
        target_date: goalForm.target_date || null,
        description: goalForm.description.trim() || null,
      },
    });
  };

  const handleEntrySubmit = (e) => {
    e.preventDefault();
    entryMutation.mutate({
      goal_id: entryGoal.id,
      amount: Number(entryForm.amount),
      entry_date: entryForm.entry_date,
      entry_type: entryForm.entry_type,
      notes: entryForm.notes.trim() || null,
    });
  };

  return (
    <div>
      <PageHeader
        title="Saving Goals"
        subtitle="Plan goals and record manual contributions separately from Actual Savings (Income − Expenses)."
        actions={
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Plus size={16} /> Add Saving Goal
          </button>
        }
      />

      <div className="grid-cards-4" style={{ marginBottom: 20 }}>
        <SummaryCard
          title="This Month's Actual Savings"
          value={overview?.this_month_actual_savings || 0}
          subtitle="Income − Expenses"
          accent="savings"
          icon={PiggyBank}
        />
        <SummaryCard
          title="Previous Month's Actual Savings"
          value={overview?.previous_month_actual_savings || 0}
          accent="info"
          icon={PiggyBank}
        />
        <SummaryCard
          title="Active Saving Goals"
          value={overview?.active_goals || 0}
          isCurrency={false}
          accent="primary"
          icon={PiggyBank}
        />
        <SummaryCard
          title="Completed Saving Goals"
          value={overview?.completed_goals || 0}
          isCurrency={false}
          accent="income"
          icon={CheckCircle2}
        />
      </div>

      {goals.length === 0 ? (
        <div className="card" style={{ marginBottom: 20 }}>
          <EmptyState
            icon={PiggyBank}
            title="No saving goals yet"
            description="Create your first goal — like an Emergency Fund, Education, or Travel fund."
            action={<button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>Create Goal</button>}
          />
        </div>
      ) : (
        <div className="grid-cards-2" style={{ marginBottom: 20 }}>
          {goals.map((g) => (
            <div key={g.id} className="card card-hover" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <h4 style={{ fontSize: 16, fontWeight: 600 }}>{g.goal_name}</h4>
                    <span className={`badge ${g.status === 'Completed' ? 'badge-income' : 'badge-savings'}`}>
                      {g.status}
                    </span>
                  </div>
                  <p className="text-muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                    {g.category} {g.target_date ? `· Target: ${formatDate(g.target_date)}` : ''}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => openEdit(g)}>
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon btn-sm"
                    style={{ color: 'var(--color-expense)' }}
                    onClick={() => setDeleting(g)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <div className="grid-cards-3" style={{ fontSize: 12.5 }}>
                <div>
                  <div className="text-muted">Target</div>
                  <div className="tabular-nums font-semibold">{formatINR(g.target_amount)}</div>
                </div>
                <div>
                  <div className="text-muted">Current Saved</div>
                  <div className="tabular-nums font-semibold text-income">{formatINR(g.current_saved_amount)}</div>
                </div>
                <div>
                  <div className="text-muted">Remaining</div>
                  <div className="tabular-nums font-semibold">{formatINR(g.remaining_amount)}</div>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                  <span className="text-muted">Completion</span>
                  <span className="tabular-nums font-semibold">{g.completion_percentage.toFixed(1)}%</span>
                </div>
                <ProgressBar
                  value={g.completion_percentage}
                  color={g.status === 'Completed' ? 'var(--color-income)' : 'var(--color-savings)'}
                  height={9}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEntryGoal(g)}
                >
                  <PlusCircle size={14} /> Add Savings Entry
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Manual Contributions Log */}
      <div className="card">
        <h3 style={{ fontSize: 15.5, fontWeight: 600, marginBottom: 4 }}>Manual Savings Entries</h3>
        <p className="text-muted" style={{ fontSize: 12.5, marginBottom: 14 }}>
          Tracked separately from calculated Actual Savings (Income − Expenses) to prevent double counting.
        </p>
        {entries.length === 0 ? (
          <EmptyState title="No manual entries yet" description="Use 'Add Savings Entry' on any goal card to log progress." />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {entries.slice(0, 12).map((e) => (
              <div
                key={e.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-color)',
                  fontSize: 13,
                }}
              >
                <div>
                  <div className="font-semibold">{e.goal_name}</div>
                  <div className="text-muted" style={{ fontSize: 12 }}>
                    {formatDate(e.entry_date)} · {e.entry_type === 'contribution' ? 'Contribution' : 'Withdrawal'} {e.notes ? `· ${e.notes}` : ''}
                  </div>
                </div>
                <span className={`tabular-nums font-bold ${e.entry_type === 'contribution' ? 'text-income' : 'text-expense'}`}>
                  {e.entry_type === 'contribution' ? '+' : '-'}{formatINR(e.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add/Edit Goal Modal */}
      <Modal
        isOpen={goalFormOpen}
        onClose={() => setGoalFormOpen(false)}
        title={editing ? 'Edit Saving Goal' : 'Add Saving Goal'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setGoalFormOpen(false)}>Cancel</button>
            <button type="submit" form="goal-form" className="btn btn-primary" disabled={saveGoalMutation.isPending}>
              {saveGoalMutation.isPending ? 'Saving...' : 'Save Goal'}
            </button>
          </>
        }
      >
        <form id="goal-form" onSubmit={handleGoalSubmit} className="form-grid">
          <div className="form-group form-col-full">
            <label className="form-label">Goal Name *</label>
            <input className="form-input" value={goalForm.goal_name} onChange={(e) => setGoalForm({ ...goalForm, goal_name: e.target.value })} required />
          </div>
          <div className="form-group">
            <label className="form-label">Category</label>
            <select className="form-select" value={goalForm.category} onChange={(e) => setGoalForm({ ...goalForm, category: e.target.value })}>
              {GOAL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Target Date</label>
            <input type="date" className="form-input" value={goalForm.target_date} onChange={(e) => setGoalForm({ ...goalForm, target_date: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label">Target Amount *</label>
            <CurrencyInput value={goalForm.target_amount} onChange={(e) => setGoalForm({ ...goalForm, target_amount: e.target.value })} required />
          </div>
          <div className="form-group">
            <label className="form-label">Current Saved Amount</label>
            <CurrencyInput value={goalForm.current_saved_amount} onChange={(e) => setGoalForm({ ...goalForm, current_saved_amount: e.target.value })} />
          </div>
          <div className="form-group form-col-full">
            <label className="form-label">Description (Optional)</label>
            <textarea className="form-textarea" value={goalForm.description} onChange={(e) => setGoalForm({ ...goalForm, description: e.target.value })} />
          </div>
        </form>
      </Modal>

      {/* Add Manual Entry Modal */}
      <Modal
        isOpen={Boolean(entryGoal)}
        onClose={() => setEntryGoal(null)}
        title={entryGoal ? `Update Progress – ${entryGoal.goal_name}` : ''}
        width={440}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setEntryGoal(null)}>Cancel</button>
            <button type="submit" form="entry-form" className="btn btn-primary" disabled={entryMutation.isPending}>
              {entryMutation.isPending ? 'Saving...' : 'Save Entry'}
            </button>
          </>
        }
      >
        <form id="entry-form" onSubmit={handleEntrySubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-group">
            <label className="form-label">Entry Type</label>
            <select className="form-select" value={entryForm.entry_type} onChange={(e) => setEntryForm({ ...entryForm, entry_type: e.target.value })}>
              <option value="contribution">Add Contribution</option>
              <option value="withdrawal">Withdraw</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Amount *</label>
            <CurrencyInput value={entryForm.amount} onChange={(e) => setEntryForm({ ...entryForm, amount: e.target.value })} required />
          </div>
          <div className="form-group">
            <label className="form-label">Date *</label>
            <input type="date" className="form-input" value={entryForm.entry_date} onChange={(e) => setEntryForm({ ...entryForm, entry_date: e.target.value })} required />
          </div>
          <div className="form-group">
            <label className="form-label">Notes (Optional)</label>
            <input className="form-input" value={entryForm.notes} onChange={(e) => setEntryForm({ ...entryForm, notes: e.target.value })} />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleteGoalMutation.mutate(deleting.id)}
        title="Delete Saving Goal"
        message={deleting ? `Delete "${deleting.goal_name}" and its contribution history?` : ''}
        confirmLabel="Delete"
        loading={deleteGoalMutation.isPending}
      />
    </div>
  );
}
