import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

let toastId = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = 'info', duration = 3500) => {
      const id = ++toastId;
      setToasts((prev) => [...prev, { id, message, type }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider
      value={{
        showToast,
        success: (msg) => showToast(msg, 'success'),
        error: (msg) => showToast(msg, 'error', 4500),
        info: (msg) => showToast(msg, 'info'),
      }}
    >
      {children}
      <div
        style={{
          position: 'fixed',
          top: 20,
          right: 20,
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          maxWidth: 380,
          width: 'calc(100vw - 40px)',
          pointerEvents: 'none',
        }}
      >
        {toasts.map((toast) => {
          const Icon =
            toast.type === 'success'
              ? CheckCircle2
              : toast.type === 'error'
              ? AlertCircle
              : Info;
          const borderColor =
            toast.type === 'success'
              ? 'var(--color-income)'
              : toast.type === 'error'
              ? 'var(--color-expense)'
              : 'var(--color-primary)';
          return (
            <div
              key={toast.id}
              className="modal-animate"
              style={{
                pointerEvents: 'auto',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-surface)',
                border: `1px solid var(--border-color)`,
                borderLeft: `4px solid ${borderColor}`,
                boxShadow: 'var(--shadow-md)',
              }}
            >
              <Icon size={18} style={{ color: borderColor, flexShrink: 0 }} />
              <span style={{ flex: 1, fontSize: 13.5 }}>{toast.message}</span>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="btn-ghost"
                style={{
                  border: 'none',
                  padding: 4,
                  borderRadius: 6,
                  display: 'flex',
                }}
                aria-label="Close notification"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
