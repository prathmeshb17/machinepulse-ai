'use client';

import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';
import { useFleet, type ToastTone } from '@/context/FleetContext';

const TONE_META: Record<
  ToastTone,
  { containerClass: string; icon: typeof Info; iconClass: string }
> = {
  info: {
    containerClass: 'border-cyan-200 bg-white text-slate-900',
    icon: Info,
    iconClass: 'text-cyan-600',
  },
  warning: {
    containerClass: 'border-amber-200 bg-amber-50/95 text-amber-950',
    icon: AlertTriangle,
    iconClass: 'text-amber-600',
  },
  critical: {
    containerClass: 'border-rose-200 bg-rose-50/95 text-rose-950',
    icon: AlertOctagon,
    iconClass: 'text-rose-600',
  },
  success: {
    containerClass: 'border-emerald-200 bg-emerald-50/95 text-emerald-950',
    icon: CheckCircle2,
    iconClass: 'text-emerald-600',
  },
};

export function ToastViewport() {
  const { toasts, dismissToast } = useFleet();

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      aria-label="Live Operational Notifications"
      className="pointer-events-none fixed top-4 right-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const meta = TONE_META[toast.tone];
        const Icon = meta.icon;
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border p-3 shadow-lg backdrop-blur-md ${meta.containerClass}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${meta.iconClass}`} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold">{toast.title}</p>
              <p className="mt-0.5 text-[11px] text-slate-600">
                {toast.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
