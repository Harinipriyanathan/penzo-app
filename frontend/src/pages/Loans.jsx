import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Calendar, Landmark, Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import PageHeader from '../components/common/PageHeader';
import SummaryCard from '../components/common/SummaryCard';
import ChartContainer from '../components/common/ChartContainer';
import Modal from '../components/common/Modal';
import ConfirmDialog from '../components/common/ConfirmDialog';
import CurrencyInput from '../components/common/CurrencyInput';
import ProgressBar from '../components/common/ProgressBar';
import EmptyState from '../components/common/EmptyState';
import LoadingState from '../components/common/LoadingState';
import { ReceiptGallery, ReceiptUploadField } from '../components/common/ReceiptUpload';
import { attachmentService } from '../services/attachmentService';
import { loanService } from '../services/loanService';
import { useToast } from '../context/ToastContext';
import { formatINR } from '../utils/currency';
import { formatDate, todayISO } from '../utils/date';

const EMPTY_LOAN = {
  loan_name: '',
  category: 'Personal Loan',
  custom_category: '',
  lender_name: '',
  original_amount: '',
  interest_rate: '',
  start_date: todayISO(),
  duration_months: '12',
  monthly_emi: '',
  next_due_date: '',
  accounting_model: 'principal_reduction',
  description: '',
};

const EMPTY_EMI = (loan) => ({
  loan_id: loan?.id || '',
  payment_date: todayISO(),
  due_date: loan?.next_due_date || '',
  amount_paid: loan?.monthly_emi || '',
  principal_component: '',
  interest_component: '',
  payment_method: 'Bank Transfer',
  status: 'Paid',
  reference_number: '',
  notes: '',
});

export default function Loans() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [loanFormOpen, setLoanFormOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState(null);
  const [loanForm, setLoanForm] = useState(EMPTY_LOAN);
  const [deletingLoan, setDeletingLoan] = useState(null);

  const [selectedLoanId, setSelectedLoanId] = useState(null);
  const [emiFormOpen, setEmiFormOpen] = useState(false);
  const [editingEmi, setEditingEmi] = useState(null);
  const [emiForm, setEmiForm] = useState(EMPTY_EMI());
  const [deletingEmi, setDeletingEmi] = useState(null);
  const [emiReceiptFile, setEmiReceiptFile] = useState(null);

  const { data: categoriesData } = useQuery({
    queryKey: ['loan-categories'],
    queryFn: () => loanService.categories(),
  });
  const categories = categoriesData?.categories || [
    'Bike Loan',
    'Personal Loan',
    'Home Loan',
    'Education Loan',
    'TV Loan',
    'AC Loan',
    'Appliance Loan',
    'Other Loans',
  ];

  const { data: summary } = useQuery({
    queryKey: ['loan-summary'],
    queryFn: () => loanService.summary(),
  });

  const { data: loans = [], isLoading } = useQuery({
    queryKey: ['loans'],
    queryFn: () => loanService.list(),
  });

  const { data: selectedLoan } = useQuery({
    queryKey: ['loan-detail', selectedLoanId],
    queryFn: () => loanService.get(selectedLoanId),
    enabled: Boolean(selectedLoanId),
  });

  const invalidateAll = () => {
    ['loans', 'loan-summary', 'loan-detail', 'loan-categories', 'dashboard', 'analytics', 'reports'].forEach(
      (k) => queryClient.invalidateQueries({ queryKey: [k] })
    );
  };

  const saveLoanMutation = useMutation({
    mutationFn: ({ id, payload }) => (id ? loanService.update(id, payload) : loanService.create(payload)),
    onSuccess: () => {
      invalidateAll();
      toast.success(editingLoan ? 'Loan updated.' : 'Loan added.');
      setLoanFormOpen(false);
      setEditingLoan(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to save loan.'),
  });

  const deleteLoanMutation = useMutation({
    mutationFn: (id) => loanService.remove(id),
    onSuccess: () => {
      invalidateAll();
      toast.success('Loan deleted.');
      setDeletingLoan(null);
      if (selectedLoanId === deletingLoan?.id) setSelectedLoanId(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to delete loan.'),
  });

  const saveEmiMutation = useMutation({
    mutationFn: ({ id, payload }) => (id ? loanService.updateEmi(id, payload) : loanService.recordEmi(payload)),
    onSuccess: async (saved) => {
      if (emiReceiptFile && saved?.id) {
        try {
          await attachmentService.upload('emi', saved.id, emiReceiptFile);
        } catch {
          toast.error('EMI saved, but receipt upload failed.');
        }
      }
      setEmiReceiptFile(null);
      invalidateAll();
      toast.success(editingEmi ? 'EMI payment updated.' : 'EMI payment recorded.');
      setEmiFormOpen(false);
      setEditingEmi(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to save EMI payment.'),
  });

  const deleteEmiMutation = useMutation({
    mutationFn: (id) => loanService.deleteEmi(id),
    onSuccess: () => {
      invalidateAll();
      toast.success('EMI payment deleted.');
      setDeletingEmi(null);
    },
    onError: (err) => toast.error(err.userMessage || 'Unable to delete EMI payment.'),
  });

  const openAddLoan = () => {
    setEditingLoan(null);
    setLoanForm(EMPTY_LOAN);
    setLoanFormOpen(true);
  };

  const openEditLoan = (loan, e) => {
    e?.stopPropagation();
    setEditingLoan(loan);
    const known = categories.includes(loan.category);
    setLoanForm({
      loan_name: loan.loan_name,
      category: known ? loan.category : '__custom__',
      custom_category: known ? '' : loan.category,
      lender_name: loan.lender_name,
      original_amount: loan.original_amount,
      interest_rate: loan.interest_rate,
      start_date: loan.start_date,
      duration_months: loan.duration_months,
      monthly_emi: loan.monthly_emi,
      next_due_date: loan.next_due_date || '',
      accounting_model: loan.accounting_model || 'principal_reduction',
      description: loan.description || '',
    });
    setLoanFormOpen(true);
  };

  const handleLoanSubmit = (e) => {
    e.preventDefault();
    const resolvedCat =
      loanForm.category === '__custom__' ? loanForm.custom_category.trim() : loanForm.category;
    const payload = {
      loan_name: loanForm.loan_name.trim(),
      category: resolvedCat,
      lender_name: loanForm.lender_name.trim(),
      original_amount: Number(loanForm.original_amount),
      interest_rate: Number(loanForm.interest_rate || 0),
      start_date: loanForm.start_date,
      duration_months: Number(loanForm.duration_months),
      monthly_emi: Number(loanForm.monthly_emi),
      next_due_date: loanForm.next_due_date || null,
      accounting_model: loanForm.accounting_model,
      description: loanForm.description.trim() || null,
    };
    saveLoanMutation.mutate({ id: editingLoan?.id, payload });
  };

  const handleEmiSubmit = (e) => {
    e.preventDefault();
    const payload = {
      ...(editingEmi ? {} : { loan_id: Number(emiForm.loan_id) }),
      payment_date: emiForm.payment_date,
      due_date: emiForm.due_date || null,
      amount_paid: Number(emiForm.amount_paid),
      principal_component: emiForm.principal_component ? Number(emiForm.principal_component) : null,
      interest_component: emiForm.interest_component ? Number(emiForm.interest_component) : null,
      payment_method: emiForm.payment_method,
      status: emiForm.status,
      reference_number: emiForm.reference_number.trim() || null,
      notes: emiForm.notes.trim() || null,
    };
    saveEmiMutation.mutate({ id: editingEmi?.id, payload });
  };

  const doughnutData = [
    { name: 'Repaid Amount', value: summary?.total_repaid_amount || 0 },
    { name: 'Outstanding Amount', value: summary?.total_outstanding_amount || 0 },
  ].filter((d) => d.value > 0);

  if (isLoading) return <LoadingState message="Loading loans & EMIs..." />;

  return (
    <div>
      <PageHeader
        title="Loans & EMI"
        subtitle="Track active loans, monthly EMIs, repayment history, and remaining balances."
        actions={
          <button type="button" className="btn btn-primary" onClick={openAddLoan}>
            <Plus size={16} /> Add Loan
          </button>
        }
      />

      <div className="grid-cards-5" style={{ marginBottom: 20 }}>
        <SummaryCard title="Total Loan Amount" value={summary?.total_loan_amount || 0} accent="primary" icon={Landmark} />
        <SummaryCard title="Total Outstanding" value={summary?.total_outstanding_amount || 0} accent="expense" icon={Wallet} />
        <SummaryCard title="Total Repaid" value={summary?.total_repaid_amount || 0} accent="income" icon={Wallet} />
        <SummaryCard title="Monthly EMI" value={summary?.monthly_emi || 0} accent="savings" icon={Calendar} />
        <SummaryCard
          title="Upcoming EMI"
          value={summary?.upcoming_emi?.amount || 0}
          subtitle={
            summary?.upcoming_emi
              ? `${summary.upcoming_emi.loan_name} · ${formatDate(summary.upcoming_emi.due_date)}`
              : 'No upcoming EMI'
          }
          accent="target"
          icon={Calendar}
        />
      </div>

      <div className="grid-cards-2" style={{ marginBottom: 20 }}>
        <ChartContainer title="Repaid vs Outstanding" subtitle="Overall loan progress" height={260}>
          {doughnutData.length === 0 ? (
            <EmptyState icon={Landmark} title="No loan balances yet" description="Add a loan to visualize repayment progress." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={doughnutData} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="84%" paddingAngle={3}>
                  <Cell fill="#22a06b" />
                  <Cell fill="#d9534f" />
                </Pie>
                <Tooltip formatter={(v) => formatINR(v)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartContainer>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 style={{ fontSize: 15.5, fontWeight: 600 }}>Accounting Note</h3>
          <p className="text-secondary" style={{ fontSize: 13.5, lineHeight: 1.6 }}>
            EMI payments are tracked inside the Loans module and kept separate from ordinary expenses so
            repayments are never double-counted in financial summaries or reports.
          </p>
          <p className="text-muted" style={{ fontSize: 12.5 }}>
            Active loans: <strong>{summary?.active_loans_count || 0}</strong> · Click any loan card below to view full details and manage EMI payment history.
          </p>
        </div>
      </div>

      {loans.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Landmark}
            title="No loans added"
            description="Track Bike, Home, Personal, Education, or Appliance loans with automatic balance calculation."
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={openAddLoan}>
                <Plus size={15} /> Add First Loan
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid-cards-2">
          {loans.map((loan) => {
            const pct = loan.original_amount > 0 ? Math.min(100, (loan.amount_repaid / loan.original_amount) * 100) : 0;
            return (
              <div
                key={loan.id}
                className="card card-hover"
                onClick={() => setSelectedLoanId(loan.id)}
                style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <h4 style={{ fontSize: 15.5, fontWeight: 600 }}>{loan.loan_name}</h4>
                      <span className={`badge ${loan.status === 'Closed' ? 'badge-income' : 'badge-info'}`}>
                        {loan.status}
                      </span>
                    </div>
                    <p className="text-muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                      {loan.category} · {loan.lender_name} · {loan.interest_rate}% p.a.
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={(e) => openEditLoan(loan, e)}>
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm"
                      style={{ color: 'var(--color-expense)' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeletingLoan(loan);
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div className="grid-cards-3" style={{ fontSize: 12.5 }}>
                  <div>
                    <div className="text-muted">Original</div>
                    <div className="tabular-nums font-semibold">{formatINR(loan.original_amount)}</div>
                  </div>
                  <div>
                    <div className="text-muted">Repaid</div>
                    <div className="tabular-nums font-semibold text-income">{formatINR(loan.amount_repaid)}</div>
                  </div>
                  <div>
                    <div className="text-muted">Outstanding</div>
                    <div className="tabular-nums font-bold text-expense">{formatINR(loan.outstanding_balance)}</div>
                  </div>
                </div>

                <ProgressBar value={pct} color="var(--color-income)" height={8} />

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                  <span className="text-secondary">
                    Monthly EMI: <strong className="tabular-nums">{formatINR(loan.monthly_emi)}</strong>
                  </span>
                  <span className="text-muted">
                    {loan.next_due_date ? `Next Due: ${formatDate(loan.next_due_date)}` : 'Completed'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Loan Detail & EMI History Modal */}
      <Modal
        isOpen={Boolean(selectedLoanId && selectedLoan)}
        onClose={() => setSelectedLoanId(null)}
        title={selectedLoan?.loan_name || ''}
        subtitle={selectedLoan ? `${selectedLoan.category} · ${selectedLoan.lender_name}` : ''}
        width={720}
        footer={
          selectedLoan && (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setSelectedLoanId(null)}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setEditingEmi(null);
                  setEmiForm(EMPTY_EMI(selectedLoan));
                  setEmiFormOpen(true);
                }}
              >
                <Plus size={15} /> Record EMI Payment
              </button>
            </>
          )
        }
      >
        {selectedLoan && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="grid-cards-3" style={{ fontSize: 13 }}>
              <Info label="Original Amount" value={formatINR(selectedLoan.original_amount)} />
              <Info label="Amount Repaid" value={formatINR(selectedLoan.amount_repaid)} color="var(--color-income)" />
              <Info label="Outstanding Balance" value={formatINR(selectedLoan.outstanding_balance)} color="var(--color-expense)" />
              <Info label="Monthly EMI" value={formatINR(selectedLoan.monthly_emi)} />
              <Info label="Interest Rate" value={`${selectedLoan.interest_rate}%`} />
              <Info label="Start Date" value={formatDate(selectedLoan.start_date)} />
              <Info label="Expected End Date" value={formatDate(selectedLoan.expected_end_date)} />
              <Info label="Next Due Date" value={formatDate(selectedLoan.next_due_date)} />
              <Info label="Accounting Model" value={selectedLoan.accounting_model === 'total_payable' ? 'Total Payable' : 'Principal Reduction'} />
            </div>

            <div>
              <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>EMI Payment History</h4>
              {!selectedLoan.emi_payments?.length ? (
                <EmptyState title="No EMI payments recorded yet" description="Click 'Record EMI Payment' to log your first payment." />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {selectedLoan.emi_payments.map((p) => (
                    <div
                      key={p.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 14px',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-color)',
                        fontSize: 13,
                      }}
                    >
                      <div>
                        <div className="font-semibold">
                          {formatDate(p.payment_date)} · {p.payment_method}
                        </div>
                        <div className="text-muted" style={{ fontSize: 12 }}>
                          {p.status} {p.reference_number ? `· Ref: ${p.reference_number}` : ''}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className="tabular-nums font-bold text-income">{formatINR(p.amount_paid)}</span>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon btn-sm"
                          onClick={() => {
                            setEditingEmi(p);
                            setEmiForm({
                              loan_id: p.loan_id,
                              payment_date: p.payment_date,
                              due_date: p.due_date || '',
                              amount_paid: p.amount_paid,
                              principal_component: p.principal_component || '',
                              interest_component: p.interest_component || '',
                              payment_method: p.payment_method,
                              status: p.status,
                              reference_number: p.reference_number || '',
                              notes: p.notes || '',
                            });
                            setEmiFormOpen(true);
                          }}
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon btn-sm"
                          style={{ color: 'var(--color-expense)' }}
                          onClick={() => setDeletingEmi(p)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Add/Edit Loan Modal */}
      <Modal
        isOpen={loanFormOpen}
        onClose={() => setLoanFormOpen(false)}
        title={editingLoan ? 'Edit Loan' : 'Add Loan'}
        width={620}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setLoanFormOpen(false)}>Cancel</button>
            <button type="submit" form="loan-form" className="btn btn-primary" disabled={saveLoanMutation.isPending}>
              {saveLoanMutation.isPending ? 'Saving...' : editingLoan ? 'Update Loan' : 'Save Loan'}
            </button>
          </>
        }
      >
        <form id="loan-form" onSubmit={handleLoanSubmit} className="form-grid">
          <div className="form-group">
            <label className="form-label">Loan Name *</label>
            <input className="form-input" value={loanForm.loan_name} onChange={(e) => setLoanForm({ ...loanForm, loan_name: e.target.value })} required />
          </div>
          <div className="form-group">
            <label className="form-label">Lender Name *</label>
            <input className="form-input" value={loanForm.lender_name} onChange={(e) => setLoanForm({ ...loanForm, lender_name: e.target.value })} required />
          </div>
          <div className="form-group">
            <label className="form-label">Category *</label>
            <select className="form-select" value={loanForm.category} onChange={(e) => setLoanForm({ ...loanForm, category: e.target.value })}>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              <option value="__custom__">+ Custom Category</option>
            </select>
          </div>
          {loanForm.category === '__custom__' && (
            <div className="form-group">
              <label className="form-label">Custom Category *</label>
              <input className="form-input" value={loanForm.custom_category} onChange={(e) => setLoanForm({ ...loanForm, custom_category: e.target.value })} required />
            </div>
          )}
          <div className="form-group">
            <label className="form-label">Original Loan Amount *</label>
            <CurrencyInput value={loanForm.original_amount} onChange={(e) => setLoanForm({ ...loanForm, original_amount: e.target.value })} required />
          </div>
          <div className="form-group">
            <label className="form-label">Interest Rate (% p.a.)</label>
            <input type="number" step="0.01" min="0" className="form-input" value={loanForm.interest_rate} onChange={(e) => setLoanForm({ ...loanForm, interest_rate: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label">Loan Start Date *</label>
            <input type="date" className="form-input" value={loanForm.start_date} onChange={(e) => setLoanForm({ ...loanForm, start_date: e.target.value })} required />
          </div>
          <div className="form-group">
            <label className="form-label">Duration (Months) *</label>
            <input type="number" min="1" max="600" className="form-input" value={loanForm.duration_months} onChange={(e) => setLoanForm({ ...loanForm, duration_months: e.target.value })} required />
          </div>
          <div className="form-group">
            <label className="form-label">Monthly EMI *</label>
            <CurrencyInput value={loanForm.monthly_emi} onChange={(e) => setLoanForm({ ...loanForm, monthly_emi: e.target.value })} required />
          </div>
          <div className="form-group">
            <label className="form-label">Next Due Date</label>
            <input type="date" className="form-input" value={loanForm.next_due_date} onChange={(e) => setLoanForm({ ...loanForm, next_due_date: e.target.value })} />
          </div>
          <div className="form-group form-col-full">
            <label className="form-label">Description (Optional)</label>
            <textarea className="form-textarea" value={loanForm.description} onChange={(e) => setLoanForm({ ...loanForm, description: e.target.value })} />
          </div>
        </form>
      </Modal>

      {/* Record / Edit EMI Modal */}
      <Modal
        isOpen={emiFormOpen}
        onClose={() => setEmiFormOpen(false)}
        title={editingEmi ? 'Edit EMI Payment' : 'Record EMI Payment'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setEmiFormOpen(false)}>Cancel</button>
            <button type="submit" form="emi-form" className="btn btn-primary" disabled={saveEmiMutation.isPending}>
              {saveEmiMutation.isPending ? 'Saving...' : 'Save Payment'}
            </button>
          </>
        }
      >
        <form id="emi-form" onSubmit={handleEmiSubmit} className="form-grid">
          <div className="form-group">
            <label className="form-label">Payment Date *</label>
            <input type="date" className="form-input" value={emiForm.payment_date} onChange={(e) => setEmiForm({ ...emiForm, payment_date: e.target.value })} required />
          </div>
          <div className="form-group">
            <label className="form-label">Amount Paid *</label>
            <CurrencyInput value={emiForm.amount_paid} onChange={(e) => setEmiForm({ ...emiForm, amount_paid: e.target.value })} required />
          </div>
          <div className="form-group">
            <label className="form-label">Principal Component (Optional)</label>
            <CurrencyInput value={emiForm.principal_component} onChange={(e) => setEmiForm({ ...emiForm, principal_component: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label">Interest Component (Optional)</label>
            <CurrencyInput value={emiForm.interest_component} onChange={(e) => setEmiForm({ ...emiForm, interest_component: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label">Payment Method</label>
            <select className="form-select" value={emiForm.payment_method} onChange={(e) => setEmiForm({ ...emiForm, payment_method: e.target.value })}>
              {['Bank Transfer', 'UPI', 'Auto Debit', 'Cash', 'Other'].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Status</label>
            <select className="form-select" value={emiForm.status} onChange={(e) => setEmiForm({ ...emiForm, status: e.target.value })}>
              {['Paid', 'Pending', 'Late'].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="form-group form-col-full">
            <label className="form-label">Reference Number (Optional)</label>
            <input className="form-input" value={emiForm.reference_number} onChange={(e) => setEmiForm({ ...emiForm, reference_number: e.target.value })} />
          </div>
          <div className="form-group form-col-full">
            <label className="form-label">Notes (Optional)</label>
            <textarea className="form-textarea" value={emiForm.notes} onChange={(e) => setEmiForm({ ...emiForm, notes: e.target.value })} />
          </div>
          <ReceiptUploadField
            file={emiReceiptFile}
            onChange={setEmiReceiptFile}
            label="EMI Payment Receipt Scan (Optional)"
          />
          {editingEmi?.id && (
            <div className="form-col-full">
              <ReceiptGallery entityType="emi" entityId={editingEmi.id} title="Uploaded EMI Receipts" />
            </div>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deletingLoan)}
        onClose={() => setDeletingLoan(null)}
        onConfirm={() => deleteLoanMutation.mutate(deletingLoan.id)}
        title="Delete Loan"
        message={deletingLoan ? `Delete "${deletingLoan.loan_name}" and all its EMI payment records?` : ''}
        confirmLabel="Delete"
        loading={deleteLoanMutation.isPending}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingEmi)}
        onClose={() => setDeletingEmi(null)}
        onConfirm={() => deleteEmiMutation.mutate(deletingEmi.id)}
        title="Delete EMI Payment"
        message={deletingEmi ? `Delete EMI payment of ${formatINR(deletingEmi.amount_paid)}?` : ''}
        confirmLabel="Delete"
        loading={deleteEmiMutation.isPending}
      />
    </div>
  );
}

function Info({ label, value, color }) {
  return (
    <div style={{ padding: 10, borderRadius: 'var(--radius-md)', background: 'var(--bg-main)', border: '1px solid var(--border-color)' }}>
      <div className="text-muted" style={{ fontSize: 11.5 }}>{label}</div>
      <div className="tabular-nums font-semibold" style={{ marginTop: 2, color: color || 'var(--text-primary)' }}>{value}</div>
    </div>
  );
}
