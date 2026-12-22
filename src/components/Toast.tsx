import { CheckCircle2, AlertCircle, X, MessageCircle } from 'lucide-react';
import { sanitizeExternalHttpUrl } from '../utils/templates';

export interface ToastAction {
  label: string;
  href?: string;
  onClick?: () => void;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
  action?: ToastAction;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const isError = toast.type === 'error';
  const safeHref = toast.action?.href
    ? sanitizeExternalHttpUrl(toast.action.href)
    : undefined;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 right-4 z-50 max-w-md animate-in fade-in slide-in-from-top-2 duration-150"
    >
      <div
        className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-md ${
          isError
            ? 'border-red-200 bg-red-50 text-red-900'
            : 'border-slate-200 bg-[#0F172A] text-white'
        }`}
      >
        {isError ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
        )}
        <div className="flex-1 space-y-2">
          <p className="leading-snug">{toast.text}</p>
          {toast.action && (
            <div>
              {safeHref ? (
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onDismiss}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-emerald-500"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>{toast.action.label}</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onClick?.();
                    onDismiss();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-emerald-500"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>{toast.action.label}</span>
                </button>
              )}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fechar aviso"
          className={`rounded p-0.5 transition-colors ${
            isError
              ? 'text-red-500 hover:bg-red-100 hover:text-red-700'
              : 'text-slate-400 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
