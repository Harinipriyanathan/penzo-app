import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Eye,
  Pencil,
  Plus,
  Receipt,
  Settings2,
  Trash2,
} from 'lucide-react';
import PageHeader from '../components/common/PageHeader';
import SummaryCard from '../components/common/SummaryCard';
import DataTable from '../components/common/DataTable';
import SearchField from '../components/common/SearchField';
import DateFilterBar from '../components/common/DateFilterBar';
import Modal from '../components/common/Modal';
import ConfirmDialog from '../components/common/ConfirmDialog';
import CurrencyInput from '../components/common/CurrencyInput';
import Pagination from '../components/common/Pagination';
import ProgressBar from '../components/common/ProgressBar';
import CategoryIcon from '../components/common/CategoryIcon';
import ErrorState from '../components/common/ErrorState';
import { ReceiptGallery, ReceiptUploadField } from '../components/common/ReceiptUpload';
import { attachmentService } from '../services/attachmentService';
import { expenseService } from '../services/expenseService';
import { useToast } from '../context/ToastContext';
import { formatINR } from '../utils/currency';
import { currentTimeHHMM, formatDate, formatTime, todayISO } from '../utils/date';

const EXPENSE_DATE_PRESETS = [
  { value: 'last_7_days', label: 'Last 7 Days' },
  { value: 'this_week', label: 'This Week' },
  { value: 'last_week', label: 'Last Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'custom', label: 'Custom Range' },
];

const PAYMENT_METHODS = ['UPI', 'Cash', 'Debit Card', 'Credit Card', 'Bank Transfer', 'Other'];
const ICON_OPTIONS = [
  'utensils',
  'shopping-bag',
  'car',
  'zap',
  'heart-pulse',
  'film',
  'graduation-cap',
  'pen-tool',
  'home',
  'tag',
];
const COLOR_OPTIONS = ['#22a06b', '#2563eb', '#0284c7', '#d97706', '#d9534f', '#d65f8d', '#6366f1', '#475569'];

const EMPTY_EXPENSE = (defaultCatId = '') => ({
  title: '',
  category_id: defaultCatId,
  amount: '',
  expense_date: todayISO(),
  expense_time: currentTimeHHMM(),
  payment_method: 'UPI',
  merchant_or_description: '',
  notes: '',
});

export default function Expenses() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [preset, setPreset] = useState('this_month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('');
  const [sortBy, setSortBy] = useState('expense_date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);

  const [activeCategoryId, setActiveCategoryId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [receiptFile, setReceiptFile] = useState(null);
  const [form, setForm] = useState(EMPTY_EXPENSE());

  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catEditing, setCatEditing] = useState(null);
  const [catForm, setCatForm] = useState({ name: '', icon: 'tag', color: '#2563eb', monthly_budget_hint: '' });

  const filterParams = {
    preset,
    start_date: preset === 'custom' && startDate ? startDate : undefined,
    end_date: preset === 'custom' && endDate ? endDate : undefined,
  };

  const { data: categories = [] } = useQuery({
    queryKey: ['expense-categories', filterParams],
    queryFn: () => expenseService.categories({ ...filterParams, include_inactive: true }),
  });
  const activeCategories = categories.filter((c) => c.is_active);

  const { data: summary } = useQuery({
    queryKey: ['expense-summary', filterParams],
    queryFn: () => expenseService.summary(filterParams),
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['expenses', filterParams, search, selectedCategoryFilter, sortBy, sortOrder, page],
    queryFn: () =>
      expenseService.list({
        ...filterParams,
        search: search || undefined,
        category_id: selectedCategoryFilter || undefined,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: 15,
      }),
  });

  const { data: catDetail } = useQuery({
    queryKey: ['expense-category-detail', activeCategoryId],
    queryFn: () => expenseService.categoryDetails(activeCategoryId),
    enabled: Boolean(activeCategoryId),
  });

  const invalidateAll = () => {
    [
      'expenses',
      'expense-summary',
      'expense-categories',
      'expense-category-detail',
      'dashboard',
      'analytics',
      'reports',
      'tracking',
    ].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
  };

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) => (id ? expenseService.update(id, payload) : expenseService.create(payload)),
    onSuccess: async (saved) => {
      if (receiptFile && saved?.id) {
        try {
          await attachmentService.upload('expense', saved.id, receiptFile);
        } catch {
          toast.error('Expense saved, but bill scan upload failed.');
        }
      }
      setReceiptFile(null);
      invalidateAll();
      toast.success(editing ? 'Expense updated.' : 'Expense added.');
      setFormOpen(false);
      setEditing(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to save expense.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => expenseService.remove(id),
    onSuccess: () => {
      invalidateAll();
      toast.success('Expense deleted.');
      setDeleting(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to delete expense.'),
  });

  const saveCategoryMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      id ? expenseService.updateCategory(id, payload) : expenseService.createCategory(payload),
    onSuccess: () => {
      invalidateAll();
      toast.success(catEditing ? 'Category updated.' : 'Category created.');
      setCatEditing(null);
      setCatForm({ name: '', icon: 'tag', color: '#2563eb', monthly_budget_hint: '' });
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to save category.'),
  });

  const toggleCategoryActive = (cat) => {
    saveCategoryMutation.mutate({ id: cat.id, payload: { is_active: !cat.is_active } });
  };

  const openAddExpense = (catId = '') => {
    setEditing(null);
    setForm(EMPTY_EXPENSE(catId || activeCategories[0]?.id || ''));
    setFormOpen(true);
  };

  const openEditExpense = (e) => {
    setEditing(e);
    setForm({
      title: e.title,
      category_id: e.category_id,
      amount: e.amount,
      expense_date: e.expense_date,
      expense_time: e.expense_time ? String(e.expense_time).slice(0, 5) : '',
      payment_method: e.payment_method,
      merchant_or_description: e.merchant_or_description || '',
      notes: e.notes || '',
    });
    setFormOpen(true);
  };

  const handleExpenseSubmit = (e) => {
    e.preventDefault();
    const payload = {
      title: form.title.trim(),
      category_id: Number(form.category_id),
      amount: Number(form.amount),
      expense_date: form.expense_date,
      expense_time: form.expense_time ? `${form.expense_time}:00` : null,
      payment_method: form.payment_method,
      merchant_or_description: form.merchant_or_description.trim() || null,
      notes: form.notes.trim() || null,
    };
    saveMutation.mutate({ id: editing?.id, payload });
  };

  const handleCategorySubmit = (e) => {
    e.preventDefault();
    const payload = {
      name: catForm.name.trim(),
      icon: catForm.icon,
      color: catForm.color,
      monthly_budget_hint: catForm.monthly_budget_hint ? Number(catForm.monthly_budget_hint) : null,
    };
    saveCategoryMutation.mutate({ id: catEditing?.id, payload });
  };

  const handleSort = (col) => {
    if (sortBy === col) setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortOrder('desc');
    }
  };

  const columns = [
    {
      key: 'title',
      label: 'Expense',
      sortable: true,
      render: (r) => (
        <div>
          <div className="font-semibold">{r.title}</div>
          {r.merchant_or_description && (
            <div className="text-muted" style={{ fontSize: 12 }}>{r.merchant_or_description}</div>
          )}
        </div>
      ),
    },
    {
      key: 'category',
      label: 'Category',
      render: (r) => (
        <span
          className="badge"
          style={{ background: `${r.category_color}18`, color: r.category_color }}
        >
          <CategoryIcon name={r.category_icon} size={13} />
          {r.category_name}
        </span>
      ),
    },
    {
      key: 'expense_date',
      label: 'Date & Time',
      sortable: true,
      render: (r) => (
        <div>
          <div>{formatDate(r.expense_date)}</div>
          {r.expense_time && <div className="text-muted" style={{ fontSize: 11.5 }}>{formatTime(r.expense_time)}</div>}
        </div>
      ),
    },
    { key: 'payment_method', label: 'Method' },
    {
      key: 'amount',
      label: 'Amount',
      align: 'right',
      sortable: true,
      render: (r) => <span className="tabular-nums font-bold text-expense">{formatINR(r.amount)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div style={{ display: 'inline-flex', gap: 4 }}>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" title="View details & bill" onClick={() => setViewing(r)}>
            <Eye size={15} />
          </button>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => openEditExpense(r)}>
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            style={{ color: 'var(--color-expense)' }}
            onClick={() => setDeleting(r)}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ),
    },
  ];

  // Category Details sub-view (Section 9.3)
  if (activeCategoryId && catDetail) {
    return (
      <div>
        <PageHeader
          title={catDetail.category.name}
          subtitle="Detailed category spending, recent 7-day entries, and monthly comparison."
          actions={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setActiveCategoryId(null)}>
                <ArrowLeft size={16} /> Back to Expenses
              </button>
              <button type="button" className="btn btn-primary" onClick={() => openAddExpense(catDetail.category.id)}>
                <Plus size={16} /> Add Expense
              </button>
            </>
          }
        />

        <div className="grid-cards-3" style={{ marginBottom: 20 }}>
          <SummaryCard
            title="Lifetime Category Total"
            value={catDetail.total_spending}
            accent="primary"
            icon={Receipt}
          />
          <SummaryCard
            title="This Month"
            value={catDetail.monthly_comparison.current}
            previousValue={catDetail.monthly_comparison.previous}
            percentChange={catDetail.monthly_comparison.percent_change}
            accent="expense"
            invertTrend
            icon={Receipt}
          />
          <SummaryCard
            title="Previous Month"
            value={catDetail.monthly_comparison.previous}
            accent="info"
            icon={Receipt}
          />
        </div>

        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-color)' }}>
            <h3 style={{ fontSize: 15, fontWeight: 600 }}>Recent 7-Day Transactions</h3>
          </div>
          <DataTable
            columns={columns}
            data={catDetail.recent_7_day_transactions}
            emptyTitle="No transactions in the last 7 days"
            emptyDescription="Add an expense under this category to see it here."
          />
        </div>

        {/* Keep modals mounted below */}
        <ExpenseModals
          formOpen={formOpen}
          setFormOpen={setFormOpen}
          editing={editing}
          form={form}
          setForm={setForm}
          receiptFile={receiptFile}
          setReceiptFile={setReceiptFile}
          viewing={viewing}
          setViewing={setViewing}
          activeCategories={activeCategories}
          handleExpenseSubmit={handleExpenseSubmit}
          savePending={saveMutation.isPending}
          deleting={deleting}
          setDeleting={setDeleting}
          confirmDelete={() => deleteMutation.mutate(deleting.id)}
          deletePending={deleteMutation.isPending}
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Expenses"
        subtitle="Track daily expenses across customizable categories with live dashboard updates."
        actions={
          <>
            <DateFilterBar
              preset={preset}
              onPresetChange={(v) => { setPreset(v); setPage(1); }}
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={setStartDate}
              onEndDateChange={setEndDate}
              presets={EXPENSE_DATE_PRESETS}
            />
            <button type="button" className="btn btn-secondary" onClick={() => setCatModalOpen(true)}>
              <Settings2 size={16} /> Categories
            </button>
            <button type="button" className="btn btn-primary" onClick={() => openAddExpense()}>
              <Plus size={16} /> Add Expense
            </button>
          </>
        }
      />

      {/* Category Dashboard Cards (Section 9.2) */}
      <div className="grid-cards-3" style={{ marginBottom: 20 }}>
        {activeCategories.map((cat) => (
          <div
            key={cat.id}
            className="card card-hover"
            onClick={() => setActiveCategoryId(cat.id)}
            style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 10,
                    background: `${cat.color}1a`,
                    color: cat.color,
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  <CategoryIcon name={cat.icon} size={18} />
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{cat.name}</div>
                  <div className="text-muted" style={{ fontSize: 12 }}>
                    {cat.transaction_count} {cat.transaction_count === 1 ? 'transaction' : 'transactions'}
                  </div>
                </div>
              </div>
              <div className="tabular-nums font-bold" style={{ fontSize: 16 }}>
                {formatINR(cat.total_spent)}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ flex: 1 }}>
                <ProgressBar value={cat.percentage} color={cat.color} height={6} />
              </div>
              <span className="text-muted tabular-nums" style={{ fontSize: 11.5, minWidth: 38, textAlign: 'right' }}>
                {Number(cat.percentage || 0).toFixed(0)}%
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Period summary bar */}
      <div className="grid-cards-2" style={{ marginBottom: 20 }}>
        <SummaryCard
          title="Total Expenses (Selected Period)"
          value={summary?.total_expenses?.current || 0}
          previousValue={summary?.total_expenses?.previous}
          percentChange={summary?.total_expenses?.percent_change}
          accent="expense"
          invertTrend
          icon={Receipt}
        />
        <SummaryCard
          title="Expense Count"
          value={`${summary?.transaction_count || 0} entries`}
          subtitle="Click any category card above for detailed 7-day & monthly analysis."
          accent="info"
          isCurrency={false}
          icon={Receipt}
        />
      </div>

      {/* Expense History Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: 16,
            borderBottom: '1px solid var(--border-color)',
            flexWrap: 'wrap',
          }}
        >
          <SearchField
            value={search}
            onChange={(v) => { setSearch(v); setPage(1); }}
            placeholder="Search expenses or merchant..."
          />
          <select
            className="form-select"
            style={{ width: 'auto', minWidth: 170 }}
            value={selectedCategoryFilter}
            onChange={(e) => { setSelectedCategoryFilter(e.target.value); setPage(1); }}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        {isError ? (
          <ErrorState onRetry={refetch} />
        ) : (
          <DataTable
            columns={columns}
            data={data?.items || []}
            loading={isLoading}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSort={handleSort}
            emptyTitle="No expenses recorded"
            emptyDescription="Start tracking your daily spending to see category trends and insights."
            emptyAction={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => openAddExpense()}>
                <Plus size={15} /> Add Expense
              </button>
            }
            footer={
              <Pagination page={page} pageSize={15} total={data?.total || 0} onPageChange={setPage} />
            }
          />
        )}
      </div>

      <ExpenseModals
        formOpen={formOpen}
        setFormOpen={setFormOpen}
        editing={editing}
        form={form}
        setForm={setForm}
        receiptFile={receiptFile}
        setReceiptFile={setReceiptFile}
        viewing={viewing}
        setViewing={setViewing}
        activeCategories={activeCategories}
        handleExpenseSubmit={handleExpenseSubmit}
        savePending={saveMutation.isPending}
        deleting={deleting}
        setDeleting={setDeleting}
        confirmDelete={() => deleteMutation.mutate(deleting.id)}
        deletePending={deleteMutation.isPending}
      />

      {/* Manage Categories Modal */}
      <Modal
        isOpen={catModalOpen}
        onClose={() => { setCatModalOpen(false); setCatEditing(null); }}
        title="Manage Expense Categories"
        subtitle="Create, rename, customize, or disable categories."
        width={600}
      >
        <form onSubmit={handleCategorySubmit} className="form-grid" style={{ marginBottom: 20 }}>
          <div className="form-group">
            <label className="form-label">Category Name *</label>
            <input
              className="form-input"
              placeholder="e.g. Subscriptions"
              value={catForm.name}
              onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Icon</label>
            <select
              className="form-select"
              value={catForm.icon}
              onChange={(e) => setCatForm({ ...catForm, icon: e.target.value })}
            >
              {ICON_OPTIONS.map((i) => (
                <option key={i} value={i}>{i}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Color</label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 4 }}>
              {COLOR_OPTIONS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setCatForm({ ...catForm, color: col })}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    background: col,
                    border: catForm.color === col ? '3px solid var(--text-primary)' : '2px solid transparent',
                  }}
                />
              ))}
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Monthly Budget Hint (Optional)</label>
            <CurrencyInput
              value={catForm.monthly_budget_hint}
              onChange={(e) => setCatForm({ ...catForm, monthly_budget_hint: e.target.value })}
            />
          </div>
          <div className="form-col-full" style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={saveCategoryMutation.isPending}>
              {catEditing ? 'Update Category' : 'Add Category'}
            </button>
            {catEditing && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setCatEditing(null);
                  setCatForm({ name: '', icon: 'tag', color: '#2563eb', monthly_budget_hint: '' });
                }}
              >
                Cancel Edit
              </button>
            )}
          </div>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {categories.map((cat) => (
            <div
              key={cat.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-color)',
                opacity: cat.is_active ? 1 : 0.6,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ color: cat.color, display: 'flex' }}>
                  <CategoryIcon name={cat.icon} size={16} />
                </span>
                <span className="font-semibold" style={{ fontSize: 13.5 }}>{cat.name}</span>
                {!cat.is_active && <span className="badge badge-neutral">Disabled</span>}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setCatEditing(cat);
                    setCatForm({
                      name: cat.name,
                      icon: cat.icon,
                      color: cat.color,
                      monthly_budget_hint: cat.monthly_budget_hint || '',
                    });
                  }}
                >
                  Rename
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => toggleCategoryActive(cat)}
                >
                  {cat.is_active ? 'Disable' : 'Enable'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}

function ExpenseModals({
  formOpen,
  setFormOpen,
  editing,
  form,
  setForm,
  receiptFile,
  setReceiptFile,
  viewing,
  setViewing,
  activeCategories,
  handleExpenseSubmit,
  savePending,
  deleting,
  setDeleting,
  confirmDelete,
  deletePending,
}) {
  return (
    <>
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Expense' : 'Add Expense'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>Cancel</button>
            <button type="submit" form="expense-form" className="btn btn-primary" disabled={savePending}>
              {savePending ? 'Saving...' : editing ? 'Update Expense' : 'Save Expense'}
            </button>
          </>
        }
      >
        <form id="expense-form" onSubmit={handleExpenseSubmit} className="form-grid">
          <div className="form-group form-col-full">
            <label className="form-label">Expense Title *</label>
            <input
              className="form-input"
              placeholder="e.g. Weekly Grocery Shopping"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Category *</label>
            <select
              className="form-select"
              value={form.category_id}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}
              required
            >
              <option value="">Select Category</option>
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Amount *</label>
            <CurrencyInput
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Date *</label>
            <input
              type="date"
              className="form-input"
              value={form.expense_date}
              onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Time</label>
            <input
              type="time"
              className="form-input"
              value={form.expense_time}
              onChange={(e) => setForm({ ...form, expense_time: e.target.value })}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Payment Method</label>
            <select
              className="form-select"
              value={form.payment_method}
              onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Merchant / Description</label>
            <input
              className="form-input"
              placeholder="e.g. Reliance Fresh"
              value={form.merchant_or_description}
              onChange={(e) => setForm({ ...form, merchant_or_description: e.target.value })}
            />
          </div>
          <div className="form-group form-col-full">
            <label className="form-label">Notes (Optional)</label>
            <textarea
              className="form-textarea"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
          <ReceiptUploadField
            file={receiptFile}
            onChange={setReceiptFile}
            label="Bill / Receipt Scan (Optional)"
          />
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? viewing.title : ''}
        subtitle={viewing ? `${viewing.category_name} · ${formatDate(viewing.expense_date)}` : ''}
        width={540}
      >
        {viewing && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ padding: 14, borderRadius: 'var(--radius-md)', background: 'var(--color-expense-soft)', textAlign: 'center' }}>
              <div className="text-muted" style={{ fontSize: 12 }}>Amount Spent</div>
              <div className="tabular-nums font-bold text-expense" style={{ fontSize: 22 }}>{formatINR(viewing.amount)}</div>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              <strong>Method:</strong> {viewing.payment_method}
              {viewing.expense_time ? ` · Time: ${formatTime(viewing.expense_time)}` : ''}
              {viewing.merchant_or_description ? ` · ${viewing.merchant_or_description}` : ''}
            </div>
            {viewing.notes && <p className="text-secondary" style={{ fontSize: 13 }}>{viewing.notes}</p>}
            <ReceiptGallery entityType="expense" entityId={viewing.id} title="Expense Bill Scans" />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title="Delete Expense"
        message={deleting ? `Delete "${deleting.title}" (${formatINR(deleting.amount)})?` : ''}
        confirmLabel="Delete"
        loading={deletePending}
      />
    </>
  );
}
