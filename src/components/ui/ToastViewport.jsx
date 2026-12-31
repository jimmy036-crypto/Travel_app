import React from 'react';

const TOAST_ACCENTS = {
  success: 'bg-emerald-400',
  info: 'bg-blue-400',
  warning: 'bg-amber-400',
  error: 'bg-red-400',
};

export const ToastViewport = ({ toasts, onDismiss }) => (
  <div
    data-testid="toast-viewport"
    aria-live="polite"
    aria-relevant="additions removals"
    className="pointer-events-none fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[10090] flex flex-col-reverse gap-2 sm:inset-x-auto sm:right-4 md:bottom-4 sm:w-96 sm:flex-col"
  >
    {toasts.map((toast) => {
      const type = String(toast.type || 'info');
      const accent = TOAST_ACCENTS[type] || TOAST_ACCENTS.info;

      return (
        <section
          key={toast.id}
          data-testid="toast"
          data-toast-type={type}
          className="travel-panel pointer-events-auto relative overflow-hidden rounded-2xl border border-[var(--travel-border)] p-4 pr-14 shadow-lg"
          role={type === 'error' ? 'alert' : 'status'}
        >
          <span className={`absolute left-0 top-0 h-full w-1 ${accent}`} aria-hidden="true" />
          <button
            type="button"
            data-testid="toast-dismiss"
            aria-label="關閉通知"
            onClick={() => onDismiss(toast.id)}
            className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-xl text-lg font-black opacity-75 transition-opacity hover:opacity-100"
          >
            x
          </button>
          <h2 className="text-sm font-black">{String(toast.title || '')}</h2>
          {toast.description ? (
            <p className="mt-1 text-xs font-semibold leading-5 opacity-80">
              {String(toast.description)}
            </p>
          ) : null}
          {toast.action?.label ? (
            <button
              type="button"
              data-testid="toast-action"
              onClick={() => {
                toast.action.onClick?.();
                onDismiss(toast.id);
              }}
              className="mt-3 min-h-11 rounded-xl bg-[var(--travel-wash)] px-3 text-sm font-bold text-[var(--travel-link)]"
            >
              {String(toast.action.label)}
            </button>
          ) : null}
        </section>
      );
    })}
  </div>
);
