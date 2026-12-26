import React from 'react';

export default function ChartContainer({ title, subtitle, action, height = 300, children }) {
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h3 style={{ fontSize: 15.5, fontWeight: 600 }}>{title}</h3>
          {subtitle && (
            <p className="text-muted" style={{ fontSize: 12.5, marginTop: 2 }}>
              {subtitle}
            </p>
          )}
        </div>
        {action}
      </div>
      <div style={{ width: '100%', height }}>{children}</div>
    </div>
  );
}
