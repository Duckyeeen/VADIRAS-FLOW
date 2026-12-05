import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useWorkspace();
  if (toasts.length === 0) return null;

  const borderTone = {
    success: 'border-l-[#65734B]',
    error: 'border-l-[#A83E32]',
    warning: 'border-l-[#C98A2B]',
    info: 'border-l-[#818779]',
  };

  const iconTone = {
    success: <CheckCircle2 className="h-4 w-4 text-[#65734B]" />,
    error: <XCircle className="h-4 w-4 text-[#A83E32]" />,
    warning: <AlertTriangle className="h-4 w-4 text-[#C98A2B]" />,
    info: <Info className="h-4 w-4 text-[#5A6644]" />,
  };

  return (
    <div
      role="region"
      aria-label="Thông báo hệ thống"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[90] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`vdr-toast-enter flex items-start gap-2.5 rounded-xl border border-[#E7E9E1] border-l-4 bg-white p-3.5 shadow-popover ${borderTone[t.type]}`}
        >
          <div className="mt-0.5 shrink-0">{iconTone[t.type]}</div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium text-[#20251D]">{t.title}</p>
            {t.description ? (
              <p className="mt-0.5 text-[12px] leading-snug text-[#818779]">{t.description}</p>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Đóng thông báo"
            onClick={() => dismissToast(t.id)}
            className="vdr-focus-ring rounded-md p-0.5 text-[#818779] transition-colors duration-fast hover:bg-[#F0F2EA] hover:text-[#20251D]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
