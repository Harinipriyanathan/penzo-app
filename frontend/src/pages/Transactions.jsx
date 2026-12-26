import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Receipt,
  Trash2,
} from 'lucide-react';
import PageHeader from '../components/common/PageHeader';
import SummaryCard from '../components/common/SummaryCard';
import DataTable from '../components/common/DataTable';
import SearchField from '../components/common/SearchField';
import Modal from '../components/common/Modal';
import ConfirmDialog from '../components/common/ConfirmDialog';
import CurrencyInput from '../components/common/CurrencyInput';
import Pagination from '../components/common/Pagination';
import ErrorState from '../components/common/ErrorState';
import { ReceiptGallery, ReceiptUploadField } from '../components/common/ReceiptUpload';
import { attachmentService } from '../services/attachmentService';
import { transactionService } from '../services/transactionService';
import { expenseService } from '../services/expenseService';
import { useToast } from '../context/ToastContext';
import { formatINR } from '../utils/currency';
import {
  MONTHS,
  currentTimeHHMM,
  formatDate,
  formatDateTime,
  formatTime,
  todayISO,
} from '../utils/date';

const PAYMENT_METHODS = ['UPI', 'Cash', 'Bank Transfer', 'Other'];
const STATUSES = ['Completed', 'Pending', 'Failed'];

const EMPTY_FORM = () => ({
  person_name: '',
  transaction_date: todayISO(),
  transaction_time: currentTimeHHMM(),
  amount: '',
  transaction_type: 'sent',
  payment_method: 'UPI',
  status: 'Completed',
  reference_number: '',
  description: '',
});

export default function Transactions() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [expandedRowId, setExpandedRowId] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [receiptFile, setReceiptFile] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM());

  const [convertTx, setConvertTx] = useState(null);
  const [convertCatId, setConvertCatId] = useState('');

  const { data: expenseCategories = [] } = useQuery({
    queryKey: ['expense-categories'],
    queryFn: () => expenseService.categories(),
  });

  const { data: summary } = useQuery({
    queryKey: ['transaction-summary', monthFilter, yearFilter],
    queryFn: () =>
      transactionService.summary({
        month: monthFilter || undefined,
        year: yearFilter || undefined,
      }),
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['transactions', search, dateFilter, monthFilter, yearFilter, typeFilter, statusFilter, sort, page],
    queryFn: () =>
      transactionService.list({
        search: search || undefined,
        date: dateFilter || undefined,
        month: monthFilter || undefined,
        year: yearFilter || undefined,
        transaction_type: typeFilter || undefined,
        status: statusFilter || undefined,
        sort,
        page,
        page_size: 20,
      }),
  });

  const invalidateAll = () => {
    ['transactions', 'transaction-summary', 'dashboard'].forEach((k) =>
      queryClient.invalidateQueries({ queryKey: [k] })
    );
  };

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      id ? transactionService.update(id, payload) : transactionService.create(payload),
    onSuccess: async (saved) => {
      if (receiptFile && saved?.id) {
        try {
          await attachmentService.upload('transaction', saved.id, receiptFile);
        } catch {
          toast.error('Transaction saved, but screenshot upload failed.');
        }
      }
      setReceiptFile(null);
      invalidateAll();
      toast.success(editing ? 'Transaction updated.' : 'Transaction recorded.');
      setFormOpen(false);
      setEditing(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to save transaction.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => transactionService.remove(id),
    onSuccess: () => {
      invalidateAll();
      toast.success('Transaction deleted.');
      setDeleting(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to delete transaction.'),
  });

  const convertMutation = useMutation({
    mutationFn: ({ id, payload }) => transactionService.convertToExpense(id, payload),
    onSuccess: () => {
      invalidateAll();
      ['expenses', 'expense-summary', 'expense-categories', 'analytics', 'reports', 'tracking'].forEach((k) =>
        queryClient.invalidateQueries({ queryKey: [k] })
      );
      toast.success('Categorized as an expense without duplicate counting.');
      setConvertTx(null);
      setConvertCatId('');
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to categorize transaction.'),
  });

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM());
    setFormOpen(true);
  };

  const openEdit = (tx, e) => {
    e.stopPropagation();
    setEditing(tx);
    setForm({
      person_name: tx.person_name,
      transaction_date: tx.transaction_date,
      transaction_time: tx.transaction_time ? String(tx.transaction_time).slice(0, 5) : '',
      amount: tx.amount,
      transaction_type: tx.transaction_type,
      payment_method: tx.payment_method,
      status: tx.status,
      reference_number: tx.reference_number || '',
      description: tx.description || '',
    });
    setFormOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {
      person_name: form.person_name.trim(),
      transaction_date: form.transaction_date,
      transaction_time: form.transaction_time ? `${form.transaction_time}:00` : null,
      amount: Number(form.amount),
      transaction_type: form.transaction_type,
      payment_method: form.payment_method,
      status: form.status,
      reference_number: form.reference_number.trim() || null,
      description: form.description.trim() || null,
    };
    saveMutation.mutate({ id: editing?.id, payload });
  };

  const columns = [
    {
      key: 'person_name',
      label: 'Person',
      render: (r) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              background: r.transaction_type === 'received' ? 'var(--color-income-soft)' : 'var(--color-expense-soft)',
              color: r.transaction_type === 'received' ? 'var(--color-income)' : 'var(--color-expense)',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
            }}
          >
            {r.transaction_type === 'received' ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
          </div>
          <div>
            <div className="font-semibold">{r.person_name}</div>
            {r.categorized_as_expense && (
              <span className="badge badge-info" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                Linked to Expense
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'transaction_date',
      label: 'Date',
      render: (r) => formatDate(r.transaction_date),
    },
    {
      key: 'amount',
      label: 'Amount',
      align: 'right',
      render: (r) => (
        <span
          className={`tabular-nums font-bold ${
            r.transaction_type === 'received' ? 'text-income' : 'text-expense'
          }`}
        >
          {formatINR(r.amount)}
        </span>
      ),
    },
    {
      key: 'transaction_type',
      label: 'Type',
      render: (r) => (
        <span className={`badge ${r.transaction_type === 'received' ? 'badge-income' : 'badge-expense'}`}>
          {r.transaction_type === 'received' ? 'Money Received' : 'Money Sent'}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) => (
        <span
          className={`badge ${
            r.status === 'Completed'
              ? 'badge-income'
              : r.status === 'Pending'
              ? 'badge-warning'
              : 'badge-expense'
          }`}
        >
          {r.status}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Action',
      align: 'right',
      render: (r) => (
        <div style={{ display: 'inline-flex', gap: 4 }}>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            title="Edit"
            onClick={(e) => openEdit(r, e)}
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            title="Delete"
            style={{ color: 'var(--color-expense)' }}
            onClick={(e) => {
              e.stopPropagation();
              setDeleting(r);
            }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ),
    },
  ];

  const renderExpanded = (tx) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="grid-cards-4" style={{ fontSize: 13 }}>
        <DetailItem label="Person's Name" value={tx.person_name} />
        <DetailItem label="Exact Date" value={formatDate(tx.transaction_date)} />
        <DetailItem label="Exact Time" value={formatTime(tx.transaction_time)} />
        <DetailItem label="Amount" value={formatINR(tx.amount, { decimals: 2 })} />
        <DetailItem label="Transaction Type" value={tx.transaction_type === 'sent' ? 'Money Sent' : 'Money Received'} />
        <DetailItem label="Payment Method" value={tx.payment_method} />
        <DetailItem label="Status" value={tx.status} />
        <DetailItem label="Reference Number" value={tx.reference_number || '—'} />
        <DetailItem label="Created Date" value={formatDateTime(tx.created_at)} />
        <DetailItem label="Updated Date" value={formatDateTime(tx.updated_at)} />
        <div style={{ gridColumn: 'span 2' }}>
          <DetailItem label="Description / Notes" value={tx.description || '—'} />
        </div>
      </div>

      {tx.transaction_type === 'sent' && tx.status === 'Completed' && !tx.categorized_as_expense && (
        <div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={(e) => {
              e.stopPropagation();
              setConvertTx(tx);
              setConvertCatId(expenseCategories[0]?.id || '');
            }}
          >
            <Receipt size={14} /> Categorize as Expense
          </button>
        </div>
      )}

      <div onClick={(e) => e.stopPropagation()}>
        <ReceiptGallery
          entityType="transaction"
          entityId={tx.id}
          title="Payment Screenshots / Receipts"
        />
      </div>
    </div>
  );

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 6 }, (_, i) => currentYear - i);

  return (
    <div>
      <PageHeader
        title="Transactions"
        subtitle="Personal money transfers & received payments — kept independent from ordinary expenses."
        actions={
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Plus size={16} /> Add Transaction
          </button>
        }
      />

      <div className="grid-cards-5" style={{ marginBottom: 20 }}>
        <SummaryCard title="Total Money Sent" value={summary?.total_sent || 0} accent="expense" icon={ArrowUpRight} />
        <SummaryCard title="Total Money Received" value={summary?.total_received || 0} accent="income" icon={ArrowDownLeft} />
        <SummaryCard title="Total Transactions" value={summary?.total_transactions || 0} isCurrency={false} accent="primary" icon={ArrowLeftRight} />
        <SummaryCard title="Completed" value={summary?.completed_transactions || 0} isCurrency={false} accent="income" icon={CheckCircle2} />
        <SummaryCard title="Pending" value={summary?.pending_transactions || 0} isCurrency={false} accent="savings" icon={Clock} />
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: 16,
            borderBottom: '1px solid var(--border-color)',
            flexWrap: 'wrap',
          }}
        >
          <SearchField
            value={search}
            onChange={(v) => { setSearch(v); setPage(1); }}
            placeholder="Search by person's name..."
          />
          <input
            type="date"
            className="form-input"
            style={{ width: 'auto', height: 38 }}
            value={dateFilter}
            onChange={(e) => { setDateFilter(e.target.value); setPage(1); }}
            title="Filter by exact date"
          />
          <select
            className="form-select"
            style={{ width: 'auto', minWidth: 120 }}
            value={monthFilter}
            onChange={(e) => { setMonthFilter(e.target.value); setPage(1); }}
          >
            <option value="">All Months</option>
            {MONTHS.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
          <select
            className="form-select"
            style={{ width: 'auto', minWidth: 96 }}
            value={yearFilter}
            onChange={(e) => { setYearFilter(e.target.value); setPage(1); }}
          >
            <option value="">All Years</option>
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <select
            className="form-select"
            style={{ width: 'auto', minWidth: 130 }}
            value={typeFilter}
            onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
          >
            <option value="">All Types</option>
            <option value="sent">Money Sent</option>
            <option value="received">Money Received</option>
          </select>
          <select
            className="form-select"
            style={{ width: 'auto', minWidth: 125 }}
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          >
            <option value="">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            className="form-select"
            style={{ width: 'auto', minWidth: 145 }}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="newest">Sort: Newest</option>
            <option value="oldest">Sort: Oldest</option>
            <option value="highest">Sort: Highest Amount</option>
            <option value="lowest">Sort: Lowest Amount</option>
          </select>
        </div>

        {isError ? (
          <ErrorState onRetry={refetch} />
        ) : (
          <DataTable
            columns={columns}
            data={data?.items || []}
            loading={isLoading}
            expandedRowId={expandedRowId}
            onToggleExpand={(id) => setExpandedRowId((prev) => (prev === id ? null : id))}
            renderExpanded={renderExpanded}
            emptyTitle="No personal transactions yet"
            emptyDescription="Click any row once added to expand exact date, time, method, and notes."
            emptyAction={
              <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>
                <Plus size={15} /> Add Transaction
              </button>
            }
            footer={
              <Pagination page={page} pageSize={20} total={data?.total || 0} onPageChange={setPage} />
            }
          />
        )}
      </div>

      {/* Add / Edit Transaction Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit Transaction' : 'Add Personal Transaction'}
        subtitle="Transfers are tracked independently from expenses unless you explicitly categorize them."
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>Cancel</button>
            <button type="submit" form="tx-form" className="btn btn-primary" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : editing ? 'Update' : 'Save Transaction'}
            </button>
          </>
        }
      >
        <form id="tx-form" onSubmit={handleSubmit} className="form-grid">
          <div className="form-group form-col-full">
            <label className="form-label">Person's Name *</label>
            <input
              className="form-input"
              placeholder="e.g. Mom, Dad, Friend"
              value={form.person_name}
              onChange={(e) => setForm({ ...form, person_name: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Transaction Date *</label>
            <input
              type="date"
              className="form-input"
              value={form.transaction_date}
              onChange={(e) => setForm({ ...form, transaction_date: e.target.value })}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label">Transaction Time</label>
            <input
              type="time"
              className="form-input"
              value={form.transaction_time}
              onChange={(e) => setForm({ ...form, transaction_time: e.target.value })}
            />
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
            <label className="form-label">Transaction Type *</label>
            <select
              className="form-select"
              value={form.transaction_type}
              onChange={(e) => setForm({ ...form, transaction_type: e.target.value })}
            >
              <option value="sent">Money Sent</option>
              <option value="received">Money Received</option>
            </select>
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
            <label className="form-label">Status</label>
            <select
              className="form-select"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="form-group form-col-full">
            <label className="form-label">Reference Number (Optional)</label>
            <input
              className="form-input"
              value={form.reference_number}
              onChange={(e) => setForm({ ...form, reference_number: e.target.value })}
            />
          </div>
          <div className="form-group form-col-full">
            <label className="form-label">Description / Notes</label>
            <textarea
              className="form-textarea"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <ReceiptUploadField
            file={receiptFile}
            onChange={setReceiptFile}
            label="Payment Screenshot / Receipt (Optional)"
          />
        </form>
      </Modal>

      {/* Convert Sent Transaction to Expense Modal */}
      <Modal
        isOpen={Boolean(convertTx)}
        onClose={() => setConvertTx(null)}
        title="Categorize as Expense"
        subtitle={
          convertTx
            ? `Create a linked expense entry for ${formatINR(convertTx.amount)} sent to ${convertTx.person_name}.`
            : ''
        }
        width={440}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setConvertTx(null)}>Cancel</button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!convertCatId || convertMutation.isPending}
              onClick={() =>
                convertMutation.mutate({
                  id: convertTx.id,
                  payload: { category_id: Number(convertCatId) },
                })
              }
            >
              {convertMutation.isPending ? 'Saving...' : 'Confirm & Categorize'}
            </button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">Select Expense Category</label>
          <select
            className="form-select"
            value={convertCatId}
            onChange={(e) => setConvertCatId(e.target.value)}
          >
            {expenseCategories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <p className="text-muted" style={{ fontSize: 12.5, marginTop: 12 }}>
          PAYNEST links this transaction directly so it can never be counted twice.
        </p>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleteMutation.mutate(deleting.id)}
        title="Delete Transaction"
        message={deleting ? `Delete transaction with ${deleting.person_name} (${formatINR(deleting.amount)})?` : ''}
        confirmLabel="Delete"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}

function DetailItem({ label, value }) {
  return (
    <div>
      <div className="text-muted" style={{ fontSize: 11.5 }}>{label}</div>
      <div className="font-semibold" style={{ marginTop: 2 }}>{value}</div>
    </div>
  );
}
