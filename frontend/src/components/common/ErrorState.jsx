import React from 'react';
import { AlertTriangle } from 'lucide-react';

export default function ErrorState({ message = 'Failed to load data.', onRetry }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '40px 20px',
        gap: 10,
      }}
    >
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: 12,
          background: 'var(--color-expense-soft)',
          color: 'var(--color-expense)',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <AlertTriangle size={20} />
      </div>
      <p style={{ fontSize: 14, fontWeight: 500 }}>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          Try Again
        </button>
      )}
    </div>
  );
}
