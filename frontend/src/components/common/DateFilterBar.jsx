import React from 'react';

const DEFAULT_PRESETS = [
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'last_3_months', label: 'Last 3 Months' },
  { value: 'last_6_months', label: 'Last 6 Months' },
  { value: 'this_year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' },
];

export default function DateFilterBar({
  preset,
  onPresetChange,
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  presets = DEFAULT_PRESETS,
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <select
        className="form-select"
        style={{ width: 'auto', minWidth: 155, height: 38 }}
        value={preset}
        onChange={(e) => onPresetChange(e.target.value)}
        aria-label="Select date range"
      >
        {presets.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>

      {preset === 'custom' && (
        <>
          <input
            type="date"
            className="form-input"
            style={{ width: 'auto', height: 38 }}
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            aria-label="Start date"
          />
          <span className="text-muted" style={{ fontSize: 12.5 }}>to</span>
          <input
            type="date"
            className="form-input"
            style={{ width: 'auto', height: 38 }}
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            aria-label="End date"
          />
        </>
      )}
    </div>
  );
}
