import React, { useState } from 'react';
import { Link } from 'react-router-dom';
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
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  Landmark,
  PiggyBank,
  Plus,
  Receipt,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import PageHeader from '../components/common/PageHeader';
import SummaryCard from '../components/common/SummaryCard';
import DateFilterBar from '../components/common/DateFilterBar';
import ChartContainer from '../components/common/ChartContainer';
import LoadingState from '../components/common/LoadingState';
import ErrorState from '../components/common/ErrorState';
import ProgressBar from '../components/common/ProgressBar';
import EmptyState from '../components/common/EmptyState';
import FinancialHealthCard from '../components/dashboard/FinancialHealthCard';
import { dashboardService } from '../services/dashboardService';
import { useAuth } from '../context/AuthContext';
import { formatCompactINR, formatINR } from '../utils/currency';
import { formatDate } from '../utils/date';
import { getAvatarFromSettings, getRoleFromSettings, getTimeGreeting } from '../utils/profile';
import api from '../services/api';

const PIE_COLORS = ['#22a06b', '#2563eb', '#d97706', '#d9534f', '#d65f8d', '#0284c7', '#6366f1', '#64748b'];

export default function Dashboard() {
  const { user } = useAuth();
  const [preset, setPreset] = useState('this_month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: async () => (await api.get('/settings')).data,
    retry: false,
  });

  const params = {
    preset,
    start_date: preset === 'custom' && startDate ? startDate : undefined,
    end_date: preset === 'custom' && endDate ? endDate : undefined,
  };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', params],
    queryFn: () => dashboardService.overview(params),
  });

  const visibleCards = settingsData?.visible_dashboard_cards;
  const showCard = (key) => !Array.isArray(visibleCards) || visibleCards.length === 0 || visibleCards.includes(key);

  if (isLoading) return <LoadingState message="Loading your financial overview..." />;
  if (isError) return <ErrorState message="Unable to load dashboard data." onRetry={refetch} />;

  const cards = data?.cards || {};
  const monthlySeries = data?.charts?.monthly_series || [];
  const expenseCategories = data?.charts?.expense_categories || [];
  const avatarUrl = getAvatarFromSettings(settingsData);
  const roleTitle = getRoleFromSettings(settingsData);

  return (
    <div>
      {/* Highlighted Welcome Hero Banner (Avatar + Name + Role + Quick Actions) */}
      <div
        className="card"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 18,
          flexWrap: 'wrap',
          marginBottom: 18,
          padding: '20px 24px',
          background: 'linear-gradient(135deg, var(--color-primary-soft) 0%, var(--bg-surface) 60%)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
          <Link
            to="/settings"
            title="Change profile photo"
            style={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              overflow: 'hidden',
              background: 'var(--bg-surface)',
              border: '3px solid var(--color-primary)',
              boxShadow: '0 6px 18px rgba(37, 99, 235, 0.22)',
              display: 'grid',
              placeItems: 'center',
              fontSize: 24,
              fontWeight: 800,
              color: 'var(--color-primary)',
              textDecoration: 'none',
              flexShrink: 0,
            }}
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt={user?.full_name || 'Profile'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              (user?.full_name || 'U').charAt(0).toUpperCase()
            )}
          </Link>

          <div style={{ minWidth: 0 }}>
            <div className="text-muted" style={{ fontSize: 12.5, fontWeight: 500 }}>
              {getTimeGreeting()}, welcome back
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 2 }}>
              <h2
                style={{
                  fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
                  fontSize: 'clamp(20px, 2.4vw, 26px)',
                  fontWeight: 800,
                  letterSpacing: '-0.025em',
                  color: 'var(--text-primary)',
                }}
              >
                {user?.full_name || 'Member'}
              </h2>
              <span
                className="badge"
                style={{
                  background: 'var(--color-primary)',
                  color: '#ffffff',
                  padding: '4px 11px',
                  fontSize: 11.5,
                  fontWeight: 600,
                }}
              >
                <BadgeCheck size={13} />
                {roleTitle}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Link to="/expenses" className="btn btn-primary btn-sm">
            <Plus size={14} /> Add Expense
          </Link>
          <Link to="/income" className="btn btn-secondary btn-sm">
            <TrendingUp size={14} /> Add Income
          </Link>
          <Link to="/tracking" className="btn btn-secondary btn-sm">
            <Target size={14} /> Set Target
          </Link>
        </div>
      </div>

      {/* Innovative Zero-AI Financial Health Score & Safe-to-Spend Meter */}
      <FinancialHealthCard
        cards={cards}
        savingGoals={data?.saving_goals || []}
        upcomingEmis={data?.upcoming_emis || []}
      />

      <PageHeader
        title="Financial Overview"
        subtitle="Your real-time summary of income, expenses, savings, EMIs, and goals."
        actions={
          <DateFilterBar
            preset={preset}
            onPresetChange={setPreset}
            startDate={startDate}
            endDate={endDate}
            onStartDateChange={setStartDate}
            onEndDateChange={setEndDate}
          />
        }
      />

      {/* 6 Summary Cards (Section 6.1) */}
      <div className="grid-cards-3" style={{ marginBottom: 20 }}>
        {showCard('total_income') && (
          <SummaryCard
            title="Total Income"
            value={cards.total_income?.current}
            previousValue={cards.total_income?.previous}
            percentChange={cards.total_income?.percent_change}
            accent="income"
            icon={TrendingUp}
          />
        )}
        {showCard('total_expenses') && (
          <SummaryCard
            title="Total Expenses"
            value={cards.total_expenses?.current}
            previousValue={cards.total_expenses?.previous}
            percentChange={cards.total_expenses?.percent_change}
            accent="expense"
            invertTrend
            icon={Receipt}
          />
        )}
        {showCard('remaining_balance') && (
          <SummaryCard
            title="Remaining Balance"
            value={cards.remaining_balance?.current}
            previousValue={cards.remaining_balance?.previous}
            percentChange={cards.remaining_balance?.percent_change}
            accent="primary"
            icon={Wallet}
          />
        )}
        {showCard('total_spent') && (
          <SummaryCard
            title="Total Amount Spent"
            value={cards.total_spent?.current}
            previousValue={cards.total_spent?.previous}
            percentChange={cards.total_spent?.percent_change}
            accent="expense"
            invertTrend
            icon={Receipt}
          />
        )}
        {showCard('actual_savings') && (
          <SummaryCard
            title="Actual Savings"
            value={cards.actual_savings?.current}
            previousValue={cards.actual_savings?.previous}
            percentChange={cards.actual_savings?.percent_change}
            accent="savings"
            icon={PiggyBank}
          />
        )}
        {showCard('monthly_target') && (
          <SummaryCard
            title="Monthly Savings Target"
            value={cards.monthly_target?.current}
            previousValue={cards.monthly_target?.previous}
            percentChange={cards.monthly_target?.percent_change}
            accent="target"
            icon={Target}
          />
        )}
      </div>

      {/* Primary Charts Row */}
      <div className="grid-cards-2" style={{ marginBottom: 20 }}>
        <ChartContainer
          title="Income vs Expenses"
          subtitle="Last 6 months comparison"
          action={<Link to="/tracking" style={{ fontSize: 12.5 }}>Open Tracking →</Link>}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
              <XAxis dataKey="month_short" stroke="var(--text-muted)" fontSize={12} />
              <YAxis tickFormatter={formatCompactINR} stroke="var(--text-muted)" fontSize={12} width={58} />
              <Tooltip
                formatter={(v) => formatINR(v)}
                contentStyle={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 10,
                }}
              />
              <Legend />
              <Bar dataKey="income" name="Income" fill="#4caf7d" radius={[5, 5, 0, 0]} />
              <Bar dataKey="expenses" name="Expenses" fill="#e06c65" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>

        <ChartContainer
          title="Category-wise Expenses"
          subtitle="Selected period breakdown"
          action={<Link to="/expenses" style={{ fontSize: 12.5 }}>View All →</Link>}
        >
          {expenseCategories.length === 0 ? (
            <EmptyState title="No expenses in this period" description="Add expenses to visualize category spending." />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={expenseCategories}
                  dataKey="amount"
                  nameKey="name"
                  innerRadius="55%"
                  outerRadius="82%"
                  paddingAngle={2}
                >
                  {expenseCategories.map((entry, idx) => (
                    <Cell key={entry.category_id} fill={entry.color || PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => formatINR(v)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartContainer>
      </div>

      {/* Savings Trend + Saving Goals */}
      <div className="grid-cards-2" style={{ marginBottom: 20 }}>
        <ChartContainer
          title="Monthly Savings Trend"
          subtitle="Actual savings over the last 6 months"
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={monthlySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
              <XAxis dataKey="month_short" stroke="var(--text-muted)" fontSize={12} />
              <YAxis tickFormatter={formatCompactINR} stroke="var(--text-muted)" fontSize={12} width={58} />
              <Tooltip
                formatter={(v) => formatINR(v)}
                contentStyle={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 10,
                }}
              />
              <Legend />
              <Line
                type="monotone"
                dataKey="savings"
                name="Actual Savings"
                stroke="#d4a017"
                strokeWidth={2.5}
                dot={{ r: 4 }}
              />
              <Line
                type="monotone"
                dataKey="target"
                name="Savings Target"
                stroke="#d65f8d"
                strokeDasharray="5 4"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartContainer>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: 15.5, fontWeight: 600 }}>Saving Goal Progress</h3>
            <Link to="/savings" style={{ fontSize: 12.5 }}>View All →</Link>
          </div>
          {!data?.saving_goals?.length ? (
            <EmptyState
              icon={PiggyBank}
              title="No active saving goals"
              description="Create goals like Emergency Fund or Travel to track progress."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {data.saving_goals.map((g) => (
                <div key={g.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13.5 }}>
                    <span className="font-semibold">{g.goal_name}</span>
                    <span className="tabular-nums text-secondary">
                      {formatINR(g.current_saved_amount)} / {formatINR(g.target_amount)}
                    </span>
                  </div>
                  <ProgressBar value={g.completion_percentage} color="var(--color-savings)" height={8} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 11.5 }} className="text-muted">
                    <span>{g.completion_percentage.toFixed(1)}% completed</span>
                    <span>{g.target_date ? `Target: ${formatDate(g.target_date)}` : 'No target date'}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Recent Activity, Upcoming EMIs, Upcoming Bills */}
      <div className="grid-cards-3">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: 15, fontWeight: 600 }}>Recent Activity</h3>
            <Link to="/transactions" style={{ fontSize: 12.5 }}>View All →</Link>
          </div>
          {!data?.recent_activity?.length ? (
            <EmptyState title="No activity yet" description="Add income, expenses, or transfers to see updates here." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {data.recent_activity.map((item) => {
                const isCredit = item.type === 'Income' || item.type === 'Money Received';
                return (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '10px 0',
                      borderBottom: '1px solid var(--border-color)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="font-semibold" style={{ fontSize: 13.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.name}
                      </div>
                      <div className="text-muted" style={{ fontSize: 11.5 }}>
                        {formatDate(item.date)} · {item.type}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div className={`tabular-nums font-bold ${isCredit ? 'text-income' : 'text-expense'}`} style={{ fontSize: 13.5 }}>
                        {isCredit ? '+' : '-'}{formatINR(item.amount)}
                      </div>
                      <span className="badge badge-neutral" style={{ fontSize: 10.5, padding: '1px 7px' }}>
                        {item.status}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: 15, fontWeight: 600 }}>Upcoming EMI Payments</h3>
            <Link to="/loans" style={{ fontSize: 12.5 }}>View All →</Link>
          </div>
          {!data?.upcoming_emis?.length ? (
            <EmptyState icon={Landmark} title="No upcoming EMIs" description="Active loans with due dates will appear here." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {data.upcoming_emis.map((emi) => (
                <div
                  key={emi.id}
                  style={{
                    padding: 12,
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div className="font-semibold" style={{ fontSize: 13.5 }}>{emi.loan_name}</div>
                    <div className="text-muted" style={{ fontSize: 12 }}>
                      Due {formatDate(emi.next_due_date)}
                    </div>
                  </div>
                  <div className="tabular-nums font-bold text-expense">{formatINR(emi.monthly_emi)}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: 15, fontWeight: 600 }}>Upcoming Bills & Reminders</h3>
            <Link to="/calendar" style={{ fontSize: 12.5 }}>View All <ArrowRight size={12} /></Link>
          </div>
          {!data?.upcoming_bills?.length ? (
            <EmptyState icon={CalendarClock} title="No upcoming reminders" description="Add bill or salary reminders in Calendar." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {data.upcoming_bills.map((bill) => (
                <div
                  key={bill.id}
                  style={{
                    padding: 12,
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div className="font-semibold" style={{ fontSize: 13.5 }}>{bill.title}</div>
                    <div className="text-muted" style={{ fontSize: 12 }}>
                      {bill.category} · {formatDate(bill.event_date)}
                    </div>
                  </div>
                  <span className="badge badge-info">{bill.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
