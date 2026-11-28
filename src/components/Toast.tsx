import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const isError = toast.type === 'error';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 right-4 z-50 max-w-md animate-in fade-in slide-in-from-top-2 duration-150"
    >
      <div
        className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-sm ${
          isError
            ? 'border-red-200 bg-red-50 text-red-900'
            : 'border-slate-200 bg-[#111827] text-white'
        }`}
      >
        {isError ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
        )}
        <p className="flex-1 leading-snug">{toast.text}</p>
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
