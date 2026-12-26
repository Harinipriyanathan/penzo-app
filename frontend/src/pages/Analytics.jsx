import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeftRight,
  Download,
  FileSpreadsheet,
  Landmark,
  Percent,
  PiggyBank,
  Receipt,
  TrendingUp,
} from 'lucide-react';
import PageHeader from '../components/common/PageHeader';
import SummaryCard from '../components/common/SummaryCard';
import DateFilterBar from '../components/common/DateFilterBar';
import ChartContainer from '../components/common/ChartContainer';
import DataTable from '../components/common/DataTable';
import LoadingState from '../components/common/LoadingState';
import ErrorState from '../components/common/ErrorState';
import EmptyState from '../components/common/EmptyState';
import { reportService } from '../services/reportService';
import { useToast } from '../context/ToastContext';
import { formatCompactINR, formatINR } from '../utils/currency';

const COLORS = ['#22a06b', '#2563eb', '#d97706', '#d9534f', '#d65f8d', '#0284c7', '#6366f1', '#64748b'];

export default function Analytics() {
  const toast = useToast();
  const [preset, setPreset] = useState('last_6_months');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [exporting, setExporting] = useState(false);

  const params = {
    preset,
    start_date: preset === 'custom' && startDate ? startDate : undefined,
    end_date: preset === 'custom' && endDate ? endDate : undefined,
  };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['reports', params],
    queryFn: () => reportService.getCustomReport(params),
  });

  const handleExport = async (type) => {
    setExporting(true);
    try {
      if (type === 'csv') await reportService.exportCsv(params);
      else await reportService.exportPdf(params);
      toast.success(`${type.toUpperCase()} report downloaded.`);
    } catch {
      toast.error(`Failed to export ${type.toUpperCase()} report.`);
    } finally {
      setExporting(false);
    }
  };

  if (isLoading) return <LoadingState message="Preparing analytics & reports..." />;
  if (isError) return <ErrorState onRetry={refetch} />;

  const summary = data?.summary || {};
  const monthly = data?.monthly_table || [];
  const expenseCats = data?.expense_breakdown || [];
  const incomeSources = data?.income_breakdown || [];

  const columns = [
    { key: 'label', label: 'Month', render: (r) => <span className="font-semibold">{r.label}</span> },
    { key: 'income', label: 'Total Income', align: 'right', render: (r) => <span className="tabular-nums text-income font-semibold">{formatINR(r.income)}</span> },
    { key: 'expenses', label: 'Total Expenses', align: 'right', render: (r) => <span className="tabular-nums text-expense font-semibold">{formatINR(r.expenses)}</span> },
    { key: 'savings', label: 'Actual Savings', align: 'right', render: (r) => <span className="tabular-nums font-bold">{formatINR(r.savings)}</span> },
    { key: 'savings_percentage', label: 'Savings %', align: 'right', render: (r) => <span className="tabular-nums">{r.savings_percentage.toFixed(1)}%</span> },
    { key: 'loan_payments', label: 'Loan Payments', align: 'right', render: (r) => <span className="tabular-nums text-secondary">{formatINR(r.loan_payments)}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Analytics & Reports"
        subtitle="Comprehensive financial summaries, trend charts, and downloadable PDF/CSV reports."
        actions={
          <>
            <DateFilterBar
              preset={preset}
              onPresetChange={setPreset}
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={setStartDate}
              onEndDateChange={setEndDate}
            />
            <button type="button" className="btn btn-secondary" onClick={() => handleExport('csv')} disabled={exporting}>
              <FileSpreadsheet size={15} /> Export CSV
            </button>
            <button type="button" className="btn btn-primary" onClick={() => handleExport('pdf')} disabled={exporting}>
              <Download size={15} /> Export PDF
            </button>
          </>
        }
      />

      <div className="grid-cards-3" style={{ marginBottom: 20 }}>
        <SummaryCard title="Total Income" value={summary.total_income} accent="income" icon={TrendingUp} />
        <SummaryCard title="Total Expenses" value={summary.total_expenses} accent="expense" icon={Receipt} />
        <SummaryCard title="Actual Savings" value={summary.actual_savings} accent="savings" icon={PiggyBank} />
        <SummaryCard title="Savings Percentage" value={`${Number(summary.savings_percentage || 0).toFixed(1)}%`} isCurrency={false} accent="primary" icon={Percent} />
        <SummaryCard title="Loan Payments (EMI)" value={summary.loan_payments} accent="target" icon={Landmark} />
        <SummaryCard title="Completed Transactions" value={summary.transaction_count || 0} isCurrency={false} accent="info" icon={ArrowLeftRight} />
      </div>

      {/* Charts */}
      <div className="grid-cards-2" style={{ marginBottom: 20 }}>
        <ChartContainer title="Income vs Expenses" subtitle="Monthly bar comparison">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
              <XAxis dataKey="month_short" stroke="var(--text-muted)" fontSize={12} />
              <YAxis tickFormatter={formatCompactINR} stroke="var(--text-muted)" fontSize={12} width={58} />
              <Tooltip formatter={(v) => formatINR(v)} />
              <Legend />
              <Bar dataKey="income" name="Income" fill="#4caf7d" radius={[5, 5, 0, 0]} />
              <Bar dataKey="expenses" name="Expenses" fill="#e06c65" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>

        <ChartContainer title="Expense Category Distribution" subtitle="Selected period doughnut chart">
          {expenseCats.length === 0 ? (
            <EmptyState title="No expenses in range" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={expenseCats} dataKey="amount" nameKey="name" innerRadius="55%" outerRadius="82%" paddingAngle={2}>
                  {expenseCats.map((c, idx) => <Cell key={c.category_id} fill={c.color || COLORS[idx % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v) => formatINR(v)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartContainer>
      </div>

      <div className="grid-cards-2" style={{ marginBottom: 20 }}>
        <ChartContainer title="Monthly Savings Trend" subtitle="Actual savings line chart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
              <XAxis dataKey="month_short" stroke="var(--text-muted)" fontSize={12} />
              <YAxis tickFormatter={formatCompactINR} stroke="var(--text-muted)" fontSize={12} width={58} />
              <Tooltip formatter={(v) => formatINR(v)} />
              <Legend />
              <Line type="monotone" dataKey="savings" name="Actual Savings" stroke="#d4a017" strokeWidth={2.5} dot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartContainer>

        <ChartContainer title="Income Source Comparison" subtitle="Breakdown by source">
          {incomeSources.length === 0 ? (
            <EmptyState title="No income in range" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={incomeSources} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" horizontal={false} />
                <XAxis type="number" tickFormatter={formatCompactINR} stroke="var(--text-muted)" fontSize={12} />
                <YAxis type="category" dataKey="source" width={120} stroke="var(--text-muted)" fontSize={12} />
                <Tooltip formatter={(v) => formatINR(v)} />
                <Bar dataKey="amount" name="Amount" fill="#22a06b" radius={[0, 5, 5, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartContainer>
      </div>

      <div style={{ marginBottom: 20 }}>
        <ChartContainer title="Monthly Spending Comparison" subtitle="Compare expenses across months" height={270}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
              <XAxis dataKey="month_short" stroke="var(--text-muted)" fontSize={12} />
              <YAxis tickFormatter={formatCompactINR} stroke="var(--text-muted)" fontSize={12} width={58} />
              <Tooltip formatter={(v) => formatINR(v)} />
              <Bar dataKey="expenses" name="Monthly Spending" fill="#d9534f" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border-color)' }}>
          <h3 style={{ fontSize: 15.5, fontWeight: 600 }}>Financial Report Table</h3>
        </div>
        <DataTable columns={columns} data={monthly} keyField="label" />
      </div>
    </div>
  );
}
