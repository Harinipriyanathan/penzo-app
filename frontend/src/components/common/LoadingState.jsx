import React from 'react';

export default function LoadingState({ message = 'Loading data...' }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '48px 20px',
        gap: 12,
      }}
    >
      <div className="spinner" />
      <span className="text-muted" style={{ fontSize: 13 }}>
        {message}
      </span>
    </div>
  );
}
