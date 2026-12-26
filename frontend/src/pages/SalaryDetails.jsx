import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase,
  Eye,
  MinusCircle,
  Pencil,
  Plus,
  Trash2,
  TrendingUp,
  Wallet,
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
import { salaryService } from '../services/salaryService';
import { useToast } from '../context/ToastContext';
import { formatINR } from '../utils/currency';
import { MONTHS, formatDate, getMonthLabel, todayISO } from '../utils/date';
import { previewSalaryTotals } from '../utils/calculations';

const EMPTY_FORM = () => {
  const now = new Date();
  return {
    employer_name: '',
    salary_date: todayISO(),
    month: now.getMonth() + 1,
    year: now.getFullYear(),
    basic_salary: '',
    hra: '',
    travel_allowance: '',
    medical_allowance: '',
    special_allowance: '',
    bonus: '',
    other_earnings: '',
    tax: '',
    pf: '',
    professional_tax: '',
    insurance: '',
    other_deductions: '',
    description: '',
  };
};

export default function SalaryDetails() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const currentYear = new Date().getFullYear();

  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [yearFilter, setYearFilter] = useState(String(currentYear));
  const [sortBy, setSortBy] = useState('salary_date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [viewingRecord, setViewingRecord] = useState(null);
  const [deletingRecord, setDeletingRecord] = useState(null);
  const [receiptFile, setReceiptFile] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM());

  const queryParams = {
    search: search || undefined,
    month: monthFilter || undefined,
    year: yearFilter || undefined,
    sort_by: sortBy,
    sort_order: sortOrder,
    page,
    page_size: 15,
  };

  const { data: summary } = useQuery({
    queryKey: ['salary-summary', monthFilter, yearFilter],
    queryFn: () =>
      salaryService.summary({
        month: monthFilter || undefined,
        year: yearFilter || undefined,
      }),
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['salaries', queryParams],
    queryFn: () => salaryService.list(queryParams),
  });

  const invalidateRelated = () => {
    ['salaries', 'salary-summary', 'dashboard', 'income-summary', 'analytics', 'reports', 'tracking'].forEach(
      (k) => queryClient.invalidateQueries({ queryKey: [k] })
    );
  };

  const saveMutation = useMutation({
    mutationFn: ({ id, payload }) => (id ? salaryService.update(id, payload) : salaryService.create(payload)),
    onSuccess: async (saved) => {
      if (receiptFile && saved?.id) {
        try {
          await attachmentService.upload('salary', saved.id, receiptFile);
        } catch {
          toast.error('Salary saved, but bill scan upload failed.');
        }
      }
      setReceiptFile(null);
      invalidateRelated();
      toast.success(editingRecord ? 'Salary record updated.' : 'Salary record added.');
      setFormOpen(false);
      setEditingRecord(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to save salary record.'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => salaryService.remove(id),
    onSuccess: () => {
      invalidateRelated();
      toast.success('Salary record deleted.');
      setDeletingRecord(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to delete salary record.'),
  });

  const openAdd = () => {
    setEditingRecord(null);
    setReceiptFile(null);
    setForm(EMPTY_FORM());
    setFormOpen(true);
  };

  const openEdit = (rec) => {
    setEditingRecord(rec);
    setReceiptFile(null);
    setForm({
      employer_name: rec.employer_name,
      salary_date: rec.salary_date,
      month: rec.month,
      year: rec.year,
      basic_salary: rec.basic_salary,
      hra: rec.hra || '',
      travel_allowance: rec.travel_allowance || '',
      medical_allowance: rec.medical_allowance || '',
      special_allowance: rec.special_allowance || '',
      bonus: rec.bonus || '',
      other_earnings: rec.other_earnings || '',
      tax: rec.tax || '',
      pf: rec.pf || '',
      professional_tax: rec.professional_tax || '',
      insurance: rec.insurance || '',
      other_deductions: rec.other_deductions || '',
      description: rec.description || '',
    });
    setFormOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const num = (v) => (v === '' || v === null || v === undefined ? 0 : Number(v));
    const payload = {
      employer_name: form.employer_name.trim(),
      salary_date: form.salary_date,
      month: Number(form.month),
      year: Number(form.year),
      basic_salary: num(form.basic_salary),
      hra: num(form.hra),
      travel_allowance: num(form.travel_allowance),
      medical_allowance: num(form.medical_allowance),
      special_allowance: num(form.special_allowance),
      bonus: num(form.bonus),
      other_earnings: num(form.other_earnings),
      tax: num(form.tax),
      pf: num(form.pf),
      professional_tax: num(form.professional_tax),
      insurance: num(form.insurance),
      other_deductions: num(form.other_deductions),
      description: form.description || null,
    };
    saveMutation.mutate({ id: editingRecord?.id, payload });
  };

  const preview = useMemo(() => previewSalaryTotals(form), [form]);

  const handleSort = (col) => {
    if (sortBy === col) {
      setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortOrder('desc');
    }
  };

  const columns = [
    {
      key: 'year',
      label: 'Period',
      sortable: true,
      render: (r) => (
        <div>
          <div className="font-semibold">{getMonthLabel(r.month)} {r.year}</div>
          <div className="text-muted" style={{ fontSize: 12 }}>{formatDate(r.salary_date)}</div>
        </div>
      ),
    },
    { key: 'employer_name', label: 'Employer', sortable: true },
    {
      key: 'total_earnings',
      label: 'Gross Salary',
      align: 'right',
      sortable: true,
      render: (r) => <span className="tabular-nums text-income font-semibold">{formatINR(r.total_earnings)}</span>,
    },
    {
      key: 'total_deductions',
      label: 'Deductions',
      align: 'right',
      sortable: true,
      render: (r) => <span className="tabular-nums text-expense">{formatINR(r.total_deductions)}</span>,
    },
    {
      key: 'net_salary',
      label: 'Net Salary',
      align: 'right',
      sortable: true,
      render: (r) => <span className="tabular-nums font-bold">{formatINR(r.net_salary)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (r) => (
        <div style={{ display: 'inline-flex', gap: 4 }}>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setViewingRecord(r)} title="View Breakdown">
            <Eye size={15} />
          </button>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => openEdit(r)} title="Edit">
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            onClick={() => setDeletingRecord(r)}
            title="Delete"
            style={{ color: 'var(--color-expense)' }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ),
    },
  ];

  const years = Array.from({ length: 8 }, (_, i) => currentYear + 1 - i);

  return (
    <div>
      <PageHeader
        title="Salary Details"
        subtitle="Track monthly earnings, allowances, deductions, and net salary breakdown."
        actions={
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Plus size={16} /> Add Salary
          </button>
        }
      />

      <div className="grid-cards-5" style={{ marginBottom: 20 }}>
        <SummaryCard title="Total Salary" value={summary?.total_salary || 0} accent="primary" icon={Briefcase} />
        <SummaryCard title="Total Earnings" value={summary?.total_earnings || 0} accent="income" icon={TrendingUp} />
        <SummaryCard title="Total Deductions" value={summary?.total_deductions || 0} accent="expense" icon={MinusCircle} />
        <SummaryCard title="Net Salary" value={summary?.net_salary || 0} accent="savings" icon={Wallet} />
        <SummaryCard title="Previous Month" value={summary?.previous_month_salary || 0} accent="info" icon={Briefcase} />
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
            placeholder="Search by employer..."
          />
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <select
              className="form-select"
              style={{ width: 'auto', minWidth: 135 }}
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
              style={{ width: 'auto', minWidth: 110 }}
              value={yearFilter}
              onChange={(e) => { setYearFilter(e.target.value); setPage(1); }}
            >
              <option value="">All Years</option>
              {years.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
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
            emptyTitle="No salary records yet"
            emptyDescription="Add your monthly salary breakdown to unlock accurate income and savings tracking."
            emptyAction={
              <button type="button" className="btn btn-primary btn-sm" onClick={openAdd}>
                <Plus size={15} /> Add First Salary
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

      {/* Add / Edit Salary Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingRecord ? 'Edit Salary Record' : 'Add Salary Record'}
        subtitle="Total Earnings, Total Deductions, and Net Salary are calculated automatically."
        width={700}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>Cancel</button>
            <button type="submit" form="salary-form" className="btn btn-primary" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : editingRecord ? 'Update Salary' : 'Save Salary'}
            </button>
          </>
        }
      >
        <form id="salary-form" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div>
            <h4 style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 10 }}>Salary Information</h4>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Company / Employer Name *</label>
                <input
                  className="form-input"
                  value={form.employer_name}
                  onChange={(e) => setForm({ ...form, employer_name: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Salary Date *</label>
                <input
                  type="date"
                  className="form-input"
                  value={form.salary_date}
                  onChange={(e) => setForm({ ...form, salary_date: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Month *</label>
                <select
                  className="form-select"
                  value={form.month}
                  onChange={(e) => setForm({ ...form, month: Number(e.target.value) })}
                >
                  {MONTHS.map((m) => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Year *</label>
                <input
                  type="number"
                  className="form-input"
                  min={2000}
                  max={2100}
                  value={form.year}
                  onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                  required
                />
              </div>
            </div>
          </div>

          <div>
            <h4 style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 10, color: 'var(--color-income)' }}>
              Basic Salary & Allowances (Earnings)
            </h4>
            <div className="form-grid-3">
              {[
                ['basic_salary', 'Basic Salary *', true],
                ['hra', 'HRA'],
                ['travel_allowance', 'Travel Allowance'],
                ['medical_allowance', 'Medical Allowance'],
                ['special_allowance', 'Special Allowance'],
                ['bonus', 'Bonus'],
                ['other_earnings', 'Other Earnings'],
              ].map(([key, label, req]) => (
                <div className="form-group" key={key}>
                  <label className="form-label">{label}</label>
                  <CurrencyInput
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                    required={Boolean(req)}
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <h4 style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 10, color: 'var(--color-expense)' }}>
              Deductions
            </h4>
            <div className="form-grid-3">
              {[
                ['tax', 'Tax'],
                ['pf', 'PF'],
                ['professional_tax', 'Professional Tax'],
                ['insurance', 'Insurance'],
                ['other_deductions', 'Other Deductions'],
              ].map(([key, label]) => (
                <div className="form-group" key={key}>
                  <label className="form-label">{label}</label>
                  <CurrencyInput
                    value={form[key]}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Description (Optional)</label>
            <textarea
              className="form-textarea"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Optional notes about this salary slip..."
            />
          </div>

          <ReceiptUploadField
            file={receiptFile}
            onChange={setReceiptFile}
            label="Salary Slip / Pay Bill Scan (Optional)"
          />

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 12,
              padding: 14,
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
            }}
          >
            <div>
              <div className="text-muted" style={{ fontSize: 12 }}>Total Earnings</div>
              <div className="tabular-nums font-bold text-income" style={{ fontSize: 16 }}>
                {formatINR(preview.total_earnings)}
              </div>
            </div>
            <div>
              <div className="text-muted" style={{ fontSize: 12 }}>Total Deductions</div>
              <div className="tabular-nums font-bold text-expense" style={{ fontSize: 16 }}>
                {formatINR(preview.total_deductions)}
              </div>
            </div>
            <div>
              <div className="text-muted" style={{ fontSize: 12 }}>Estimated Net Salary</div>
              <div className="tabular-nums font-bold" style={{ fontSize: 16 }}>
                {formatINR(preview.net_salary)}
              </div>
            </div>
          </div>
        </form>
      </Modal>

      {/* View Salary Details Breakdown Modal */}
      <Modal
        isOpen={Boolean(viewingRecord)}
        onClose={() => setViewingRecord(null)}
        title={viewingRecord ? `${getMonthLabel(viewingRecord.month)} ${viewingRecord.year} – Salary Breakdown` : ''}
        subtitle={viewingRecord?.employer_name}
        width={580}
      >
        {viewingRecord && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="grid-cards-2">
              <div style={{ padding: 14, borderRadius: 'var(--radius-md)', background: 'var(--color-income-soft)' }}>
                <div className="text-muted" style={{ fontSize: 12 }}>Gross Earnings</div>
                <div className="tabular-nums font-bold text-income" style={{ fontSize: 20 }}>
                  {formatINR(viewingRecord.total_earnings)}
                </div>
              </div>
              <div style={{ padding: 14, borderRadius: 'var(--radius-md)', background: 'var(--color-expense-soft)' }}>
                <div className="text-muted" style={{ fontSize: 12 }}>Total Deductions</div>
                <div className="tabular-nums font-bold text-expense" style={{ fontSize: 20 }}>
                  {formatINR(viewingRecord.total_deductions)}
                </div>
              </div>
            </div>

            <div style={{ padding: 14, borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', textAlign: 'center' }}>
              <div className="text-muted" style={{ fontSize: 12 }}>Net Salary</div>
              <div className="tabular-nums font-bold" style={{ fontSize: 24 }}>
                {formatINR(viewingRecord.net_salary)}
              </div>
            </div>

            <div className="grid-cards-2">
              <div>
                <h4 style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: 'var(--color-income)' }}>Earnings</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                  <Row label="Basic Salary" value={viewingRecord.basic_salary} />
                  <Row label="HRA" value={viewingRecord.hra} />
                  <Row label="Travel Allowance" value={viewingRecord.travel_allowance} />
                  <Row label="Medical Allowance" value={viewingRecord.medical_allowance} />
                  <Row label="Special Allowance" value={viewingRecord.special_allowance} />
                  <Row label="Bonus" value={viewingRecord.bonus} />
                  <Row label="Other Earnings" value={viewingRecord.other_earnings} />
                </div>
              </div>
              <div>
                <h4 style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: 'var(--color-expense)' }}>Deductions</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                  <Row label="Tax" value={viewingRecord.tax} />
                  <Row label="PF" value={viewingRecord.pf} />
                  <Row label="Professional Tax" value={viewingRecord.professional_tax} />
                  <Row label="Insurance" value={viewingRecord.insurance} />
                  <Row label="Other Deductions" value={viewingRecord.other_deductions} />
                </div>
              </div>
            </div>

            {viewingRecord.description && (
              <p className="text-secondary" style={{ fontSize: 13 }}>
                <strong>Notes:</strong> {viewingRecord.description}
              </p>
            )}

            <ReceiptGallery
              entityType="salary"
              entityId={viewingRecord.id}
              title="Salary Slip / Bill Scans"
            />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deletingRecord)}
        onClose={() => setDeletingRecord(null)}
        onConfirm={() => deleteMutation.mutate(deletingRecord.id)}
        title="Delete Salary Record"
        message={
          deletingRecord
            ? `Delete salary record for ${getMonthLabel(deletingRecord.month)} ${deletingRecord.year} (${deletingRecord.employer_name})? This will update your Dashboard and Reports.`
            : ''
        }
        confirmLabel="Delete"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', borderBottom: '1px dashed var(--border-color)' }}>
      <span className="text-secondary">{label}</span>
      <span className="tabular-nums font-semibold">{formatINR(value || 0)}</span>
    </div>
  );
}
