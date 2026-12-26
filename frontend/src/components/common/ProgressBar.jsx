import React from 'react';
import { clampPercent } from '../../utils/calculations';

export default function ProgressBar({ value = 0, color = 'var(--color-primary)', height = 8 }) {
  const pct = clampPercent(value);
  return (
    <div
      style={{
        width: '100%',
        height,
        borderRadius: 999,
        background: 'var(--bg-secondary)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          width: `${pct}%`,
          height: '100%',
          borderRadius: 999,
          background: color,
          transition: 'width 400ms ease',
        }}
      />
    </div>
  );
}
