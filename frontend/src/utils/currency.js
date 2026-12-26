export function formatINR(value, options = {}) {
  const num = Number(value ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  const { decimals = 0, showSign = false } = options;

  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(safe));

  if (safe < 0) return `-${formatted}`;
  if (showSign && safe > 0) return `+${formatted}`;
  return formatted;
}

export function formatCompactINR(value) {
  const num = Number(value ?? 0);
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(abs % 10000000 === 0 ? 0 : 1)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(abs % 100000 === 0 ? 0 : 1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(abs % 1000 === 0 ? 0 : 1)}K`;
  return `${sign}₹${Math.round(abs)}`;
}

export function formatPercent(value, showSign = false) {
  const num = Number(value ?? 0);
  const safe = Number.isFinite(num) ? num : 0;
  const prefix = showSign && safe > 0 ? '+' : '';
  return `${prefix}${safe.toFixed(1)}%`;
}
