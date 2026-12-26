import React from 'react';

export default function CurrencyInput({ value, onChange, id, placeholder = '0.00', min = '0', required = false, disabled = false }) {
  return (
    <div style={{ position: 'relative' }}>
      <span
        style={{
          position: 'absolute',
          left: 12,
          top: '50%',
          transform: 'translateY(-50%)',
          color: 'var(--text-muted)',
          fontWeight: 600,
          pointerEvents: 'none',
        }}
      >
        ₹
      </span>
      <input
        id={id}
        type="number"
        step="0.01"
        min={min}
        className="form-input tabular-nums"
        style={{ paddingLeft: 28 }}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
      />
    </div>
  );
}
