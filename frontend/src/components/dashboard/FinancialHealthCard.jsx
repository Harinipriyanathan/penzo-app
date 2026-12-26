import React, { useMemo } from 'react';
import { ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import { formatINR } from '../../utils/currency';
import ProgressBar from '../common/ProgressBar';

/**
 * Deterministic, rule-based Financial Health Score (0-100) + Daily Safe-to-Spend meter.
 * Zero AI/ML — computed strictly from real MySQL financial figures.
 */
export default function FinancialHealthCard({ cards = {}, savingGoals = [], upcomingEmis = [] }) {
  const metrics = useMemo(() => {
    const income = Number(cards.total_income?.current || 0);
    const expenses = Number(cards.total_expenses?.current || 0);
    const actualSavings = Number(cards.actual_savings?.current || 0);
    const remaining = Number(cards.remaining_balance?.current || 0);
    const totalEmi = upcomingEmis.reduce((s, e) => s + Number(e.monthly_emi || 0), 0);

    const savingsRate = income > 0 ? Math.max(0, (actualSavings / income) * 100) : 0;
    const expenseRatio = income > 0 ? (expenses / income) * 100 : 0;
    const emiRatio = income > 0 ? (totalEmi / income) * 100 : 0;

    // 1. Savings rate score (0 - 40 pts; 30%+ savings rate = full 40)
    const savingsPts = income > 0 ? Math.min(40, (savingsRate / 30) * 40) : 0;
    // 2. Expense discipline (0 - 30 pts; <= 60% = full 30)
    const expensePts =
      income > 0 ? Math.max(0, Math.min(30, ((100 - expenseRatio) / 40) * 30)) : 0;
    // 3. Goal momentum (0 - 15 pts)
    const avgGoalPct = savingGoals.length
      ? savingGoals.reduce((s, g) => s + Number(g.completion_percentage || 0), 0) / savingGoals.length
      : 0;
    const goalPts = savingGoals.length ? Math.min(15, (avgGoalPct / 100) * 15) : 7;
    // 4. EMI comfort (0 - 15 pts; <= 30% of income = full 15)
    const emiPts =
      income > 0
        ? totalEmi === 0
          ? 15
          : Math.max(0, Math.min(15, ((50 - emiRatio) / 20) * 15))
        : 10;

    const hasData = income > 0 || expenses > 0;
    const score = hasData ? Math.round(Math.max(0, Math.min(100, savingsPts + expensePts + goalPts + emiPts))) : 0;

    let status = 'Add Data';
    let color = 'var(--text-muted)';
    let tip = 'Add your monthly salary and expenses to unlock your Financial Health Score.';
    if (hasData) {
      if (score >= 80) {
        status = 'Excellent';
        color = 'var(--color-income)';
        tip = `Strong discipline! You're saving ${savingsRate.toFixed(1)}% of your income this period.`;
      } else if (score >= 60) {
        status = 'Healthy';
        color = 'var(--color-primary)';
        tip = 'Good balance. Trim one discretionary category to reach 80+.';
      } else if (score >= 40) {
        status = 'Balanced';
        color = 'var(--color-savings)';
        tip = 'Watch expenses closely — aim to keep spending under 65% of income.';
      } else {
        status = 'Needs Focus';
        color = 'var(--color-expense)';
        tip = 'Expenses are high relative to income. Set a monthly reduction target in Tracking.';
      }
    }

    // Days remaining in current month (inclusive of today)
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
    const dailySafeSpend = remaining > 0 ? remaining / daysLeft : 0;

    return { score, status, color, tip, savingsRate, expenseRatio, daysLeft, dailySafeSpend, remaining, hasData };
  }, [cards, savingGoals, upcomingEmis]);

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (metrics.score / 100) * circumference;

  return (
    <div
      className="card card-hover health-card-grid"
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto minmax(0, 1fr) minmax(190px, 240px)',
        gap: 20,
        alignItems: 'center',
        marginBottom: 20,
        borderLeft: `4px solid ${metrics.color}`,
      }}
    >
      {/* Circular Score Ring */}
      <div style={{ position: 'relative', width: 92, height: 92, flexShrink: 0 }}>
        <svg width="92" height="92" viewBox="0 0 92 92" style={{ transform: 'rotate(-90deg)' }}>
          <circle
            cx="46"
            cy="46"
            r={radius}
            fill="none"
            stroke="var(--bg-secondary)"
            strokeWidth="8"
          />
          <circle
            cx="46"
            cy="46"
            r={radius}
            fill="none"
            stroke={metrics.color}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.22, 1, 0.36, 1)' }}
          />
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <span className="tabular-nums font-bold" style={{ fontSize: 22, lineHeight: 1 }}>
            {metrics.score}
          </span>
          <span className="text-muted" style={{ fontSize: 10, marginTop: 2 }}>/ 100</span>
        </div>
      </div>

      {/* Insight Details */}
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, fontSize: 15.5 }}>
            <ShieldCheck size={17} style={{ color: metrics.color }} />
            Financial Health Score
          </span>
          <span
            className="badge"
            style={{
              background: 'var(--bg-secondary)',
              color: metrics.color,
              fontWeight: 600,
            }}
          >
            {metrics.status}
          </span>
        </div>
        <p className="text-secondary" style={{ fontSize: 13.5, lineHeight: 1.5, marginBottom: 10 }}>
          <Sparkles size={13} style={{ display: 'inline', marginRight: 5, color: 'var(--color-primary)' }} />
          {metrics.tip}
        </p>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12 }} className="text-muted">
          <span>Savings Rate: <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>{metrics.savingsRate.toFixed(1)}%</strong></span>
          <span>Expense Ratio: <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>{metrics.expenseRatio.toFixed(1)}%</strong></span>
        </div>
      </div>

      {/* Daily Safe-to-Spend Meter */}
      <div
        style={{
          padding: '12px 14px',
          borderRadius: 'var(--radius-md)',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
          <Wallet size={14} style={{ color: 'var(--color-primary)' }} />
          Daily Safe-to-Spend
        </div>
        <div className="tabular-nums font-bold" style={{ fontSize: 20, margin: '4px 0' }}>
          {formatINR(metrics.dailySafeSpend)}
          <span className="text-muted" style={{ fontSize: 11.5, fontWeight: 400 }}> / day</span>
        </div>
        <ProgressBar
          value={metrics.hasData ? Math.max(0, 100 - metrics.expenseRatio) : 0}
          color={metrics.color}
          height={6}
        />
        <div className="text-muted" style={{ fontSize: 11, marginTop: 6 }}>
          {metrics.daysLeft} days left in this month
        </div>
      </div>
    </div>
  );
}
