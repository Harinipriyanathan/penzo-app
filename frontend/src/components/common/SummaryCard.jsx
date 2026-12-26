import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { formatINR, formatPercent } from '../../utils/currency';

export default function SummaryCard({
  title,
  value,
  subtitle,
  previousValue,
  percentChange,
  accent = 'primary',
  icon: Icon,
  invertTrend = false,
  isCurrency = true,
  onClick,
}) {
  const accentMap = {
    primary: { color: 'var(--color-primary)', bg: 'var(--color-primary-soft)' },
    income: { color: 'var(--color-income)', bg: 'var(--color-income-soft)' },
    expense: { color: 'var(--color-expense)', bg: 'var(--color-expense-soft)' },
    savings: { color: 'var(--color-savings)', bg: 'var(--color-savings-soft)' },
    target: { color: 'var(--color-target)', bg: 'var(--color-target-soft)' },
    info: { color: 'var(--color-info)', bg: 'var(--color-info-soft)' },
  };
  const colors = accentMap[accent] || accentMap.primary;

  const hasTrend = percentChange !== undefined && percentChange !== null;
  const pctNum = Number(percentChange || 0);
  const isPositive = pctNum > 0;
  const isNegative = pctNum < 0;
  const isGood = invertTrend ? isNegative : isPositive;
  const isBad = invertTrend ? isPositive : isNegative;

  const trendColor = isGood
    ? 'var(--color-income)'
    : isBad
    ? 'var(--color-expense)'
    : 'var(--text-muted)';

  const TrendIcon = isPositive ? TrendingUp : isNegative ? TrendingDown : Minus;

  return (
    <div
      className="card card-hover"
      onClick={onClick}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        cursor: onClick ? 'pointer' : 'default',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }}>{title}</span>
        {Icon && (
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: colors.bg,
              color: colors.color,
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
            }}
          >
            <Icon size={18} />
          </div>
        )}
      </div>

      <div
        className="tabular-nums"
        style={{ fontSize: 23, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}
      >
        {isCurrency ? formatINR(value) : value}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        {hasTrend ? (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 12,
              fontWeight: 600,
              color: trendColor,
            }}
          >
            <TrendIcon size={14} />
            {formatPercent(pctNum, true)}
            <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>vs prev</span>
          </span>
        ) : (
          <span className="text-muted" style={{ fontSize: 12 }}>
            {subtitle || ''}
          </span>
        )}
        {previousValue !== undefined && previousValue !== null && (
          <span className="text-muted tabular-nums" style={{ fontSize: 12 }}>
            Prev: {isCurrency ? formatINR(previousValue) : previousValue}
          </span>
        )}
      </div>
    </div>
  );
}
