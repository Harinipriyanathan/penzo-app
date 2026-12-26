import React from 'react';
import { Inbox } from 'lucide-react';

export default function EmptyState({ icon: Icon = Inbox, title = 'No records yet', description, action }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: '44px 20px',
        gap: 10,
      }}
    >
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: 14,
          background: 'var(--bg-secondary)',
          color: 'var(--text-muted)',
          display: 'grid',
          placeItems: 'center',
        }}
      >
        <Icon size={22} />
      </div>
      <h4 style={{ fontSize: 15, fontWeight: 600 }}>{title}</h4>
      {description && (
        <p className="text-muted" style={{ maxWidth: 360, fontSize: 13 }}>
          {description}
        </p>
      )}
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </div>
  );
}
