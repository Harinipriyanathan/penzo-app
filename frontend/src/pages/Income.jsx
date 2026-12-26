import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase, Eye, Pencil, Plus, Trash2, TrendingUp, Wallet } from 'lucide-react';
import PageHeader from '../components/common/PageHeader';
import SummaryCard from '../components/common/SummaryCard';
import DataTable from '../components/common/DataTable';
import SearchField from '../components/common/SearchField';
import DateFilterBar from '../components/common/DateFilterBar';
import Modal from '../components/common/Modal';
import ConfirmDialog from '../components/common/ConfirmDialog';
import CurrencyInput from '../components/common/CurrencyInput';
import Pagination from '../components/common/Pagination';
import ErrorState from '../components/common/ErrorState';
import { ReceiptGallery, ReceiptUploadField } from '../components/common/ReceiptUpload';
import { attachmentService } from '../services/attachmentService';
import { incomeService } from '../services/incomeService';
import { useToast } from '../context/ToastContext';
import { formatINR } from '../utils/currency';
import { formatDate, todayISO } from '../utils/date';

const PAYMENT_METHODS = ['Bank Transfer', 'UPI', 'Cash', 'Cheque', 'Other'];

const EMPTY_FORM = {
  source: '',
  category: 'Freelance',
  custom_category: '',
  amount: '',
  income_date: todayISO(),
  payment_method: 'Bank Transfer',
  reference_number: '',
  description: '',
};

export default function Income() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [preset, setPreset] = useState('this_month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [sortBy, setSortBy] = useState('income_date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [receiptFile, setReceiptFile] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const { data: catData } = useQuery({
    queryKey: ['income-categories'],
    queryFn: () => incomeService.categories(),
  });
  const categories = catData?.categories || ['Freelance', 'Part-Time Work', 'Gifts', 'Refunds', 'Other Income'];

  const filterParams = {
    preset,
    start_date: preset === 'custom' && startDate ? startDate : undefined,
    end_date: preset === 'custom' && endDate ? endDate : undefined,
  };

  const { data: summary } = useQuery({
    queryKey: ['income-summary', filterParams],
    queryFn: () => incomeService.summary(filterParams),
  });

  const listParams = {
    ...filterParams,
    search: search || undefined,
    category: categoryFilter || undefined,
    sort_by: sortBy,
    sort_order: sortOrder,
    page,
    page_size: 15,
  };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['income-list', listParams],
    queryFn: () => incomeService.list(listParams),
  });

  const invalidateAll = () => {
    ['income-list', 'income-summary', 'income-categories', 'dashboard', 'analytics', 'reports', 'tracking'].forEach(
      (k) => queryClient.invalidateQueries({ queryKey: [k] })
    );
  };

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) => (id ? incomeService.update(id, payload) : incomeService.create(payload)),
    onSuccess: async (saved) => {
      if (receiptFile && saved?.id) {
        try {
          await attachmentService.upload('income', saved.id, receiptFile);
        } catch {
          toast.error('Income saved, but receipt upload failed.');
        }
      }
      setReceiptFile(null);
      invalidateAll();
      toast.success(editing ? 'Income updated.' : 'Income added.');
      setFormOpen(false);
      setEditing(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to save income.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => incomeService.remove(id),
    onSuccess: () => {
      invalidateAll();
      toast.success('Income record deleted.');
      setDeleting(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to delete income.'),
  });

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (rec) => {
    setEditing(rec);
    const isKnown = categories.includes(rec.category);
    setForm({
      source: rec.source,
      category: isKnown ? rec.category : '__custom__',
      custom_category: isKnown ? '' : rec.category,
      amount: rec.amount,
      income_date: rec.income_date,
      payment_method: rec.payment_method,
      reference_number: rec.reference_number || '',
      description: rec.description || '',
    });
    setFormOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const resolvedCategory = form.category === '__custom__' ? form.custom_category.trim() : form.category;
    if (!resolvedCategory) {
      toast.error('Please enter a category name.');
      return;
    }
    const payload = {
      source: form.source.trim(),
      category: resolvedCategory,
      amount: Number(form.amount),
      income_date: form.income_date,
      payment_method: form.payment_method,
      reference_number: form.reference_number.trim() || null,
      description: form.description.trim() || null,
    };
    saveMutation.mutate({ id: editing?.id, payload });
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
      key: 'source',
      label: 'Source',
      sortable: true,
      render: (r) => (
        <div>
          <div className="font-semibold">{r.source}</div>
          {r.description && <div className="text-muted" style={{ fontSize: 12 }}>{r.description}</div>}
        </div>
      ),
    },
    {
      key: 'category',
      label: 'Category',
      sortable: true,
      render: (r) => <span className="badge badge-income">{r.category}</span>,
    },
    {
      key: 'income_date',
      label: 'Date',
      sortable: true,
      render: (r) => formatDate(r.income_date),
    },
    { key: 'payment_method', label: 'Method' },
    {
      key: 'amount',
      label: 'Amount',
      align: 'right',
      sortable: true,
      render: (r) => <span className="tabular-nums font-bold text-income">{formatINR(r.amount)}</span>,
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
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => openEdit(r)}>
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

  return (
    <div>
      <PageHeader
        title="Additional Income"
        subtitle="Manage freelance work, part-time income, gifts, refunds, and custom income sources."
        actions={
          <>
            <DateFilterBar
              preset={preset}
              onPresetChange={(v) => { setPreset(v); setPage(1); }}
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={setStartDate}
              onEndDateChange={setEndDate}
            />
            <button type="button" className="btn btn-primary" onClick={openAdd}>
              <Plus size={16} /> Add Income
            </button>
          </>
        }
      />

      <div className="grid-cards-3" style={{ marginBottom: 20 }}>
        <SummaryCard
          title="Additional Income"
          value={summary?.additional_income?.current || 0}
          previousValue={summary?.additional_income?.previous}
          percentChange={summary?.additional_income?.percent_change}
          accent="income"
          icon={TrendingUp}
        />
        <SummaryCard
          title="Net Salary (Separate Module)"
          value={summary?.salary_income?.current || 0}
          previousValue={summary?.salary_income?.previous}
          percentChange={summary?.salary_income?.percent_change}
          accent="primary"
          icon={Briefcase}
        />
        <SummaryCard
          title="Combined Total Income"
          value={summary?.total_income?.current || 0}
          previousValue={summary?.total_income?.previous}
          percentChange={summary?.total_income?.percent_change}
          accent="savings"
          icon={Wallet}
        />
      </div>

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
            placeholder="Search income source..."
          />
          <select
            className="form-select"
            style={{ width: 'auto', minWidth: 160 }}
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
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
            emptyTitle="No additional income entries"
            emptyDescription="Record freelance projects, bonuses, refunds, or other non-salary income here."
            emptyAction={
              <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>
                <Plus size={15} /> Add Income
              </button>
            }
            footer={
              <Pagination
                page={page}
                pageSize={15}
                total={data?.total || 0}
                onPageChange={setPage}
              />
            }
          />
        )}
      </div>

      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Income' : 'Add Additional Income'}
        subtitle="Do not enter monthly salary here — use Salary Details to avoid double counting."
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>Cancel</button>
            <button type="submit" form="income-form" className="btn btn-primary" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : editing ? 'Update Income' : 'Save Income'}
            </button>
          </>
        }
      >
        <form id="income-form" onSubmit={handleSubmit} className="form-grid">
          <div className="form-group form-col-full">
            <label className="form-label">Income Source *</label>
            <input
              className="form-input"
              placeholder="e.g. Client Website Project"
              value={form.source}
              onChange={(e) => setForm({ ...form, source: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Category *</label>
            <select
              className="form-select"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
              <option value="__custom__">+ Custom Category</option>
            </select>
          </div>
          {form.category === '__custom__' && (
            <div className="form-group">
              <label className="form-label">Custom Category Name *</label>
              <input
                className="form-input"
                placeholder="e.g. Dividends"
                value={form.custom_category}
                onChange={(e) => setForm({ ...form, custom_category: e.target.value })}
                required
              />
            </div>
          )}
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
              value={form.income_date}
              onChange={(e) => setForm({ ...form, income_date: e.target.value })}
              required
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
            <label className="form-label">Reference Number (Optional)</label>
            <input
              className="form-input"
              value={form.reference_number}
              onChange={(e) => setForm({ ...form, reference_number: e.target.value })}
            />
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
            label="Invoice / Payment Receipt Scan (Optional)"
          />
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? viewing.source : ''}
        subtitle={viewing ? `${viewing.category} · ${formatDate(viewing.income_date)}` : ''}
        width={520}
      >
        {viewing && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ padding: 14, borderRadius: 'var(--radius-md)', background: 'var(--color-income-soft)', textAlign: 'center' }}>
              <div className="text-muted" style={{ fontSize: 12 }}>Amount Received</div>
              <div className="tabular-nums font-bold text-income" style={{ fontSize: 22 }}>{formatINR(viewing.amount)}</div>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              <strong>Method:</strong> {viewing.payment_method}
              {viewing.reference_number ? ` · Ref: ${viewing.reference_number}` : ''}
            </div>
            {viewing.description && <p className="text-secondary" style={{ fontSize: 13 }}>{viewing.description}</p>}
            <ReceiptGallery entityType="income" entityId={viewing.id} title="Invoices & Receipts" />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleteMutation.mutate(deleting.id)}
        title="Delete Income Entry"
        message={deleting ? `Delete "${deleting.source}" (${formatINR(deleting.amount)})?` : ''}
        confirmLabel="Delete"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
