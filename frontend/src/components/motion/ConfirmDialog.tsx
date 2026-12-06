import React, { useEffect, useId, useRef } from 'react';
import { Loader2, X } from 'lucide-react';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}

/**
 * Accessible confirmation dialog for Approval Decide, Workflow Publish, and Run Cancel/Replan.
 * Supports Escape close, keyboard focus restoration, and button loading state.
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  tone = 'primary',
  loading = false,
  onConfirm,
  onCancel,
  children,
}) => {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const onCancelRef = useRef(onCancel);
  const loadingRef = useRef(loading);

  onCancelRef.current = onCancel;
  loadingRef.current = loading;

  // Chỉ focus duy nhất 1 lần khi hộp thoại mở (ưu tiên ô nhập liệu đầu tiên nếu có)
  useEffect(() => {
    if (!open) return;
    const firstInput = dialogRef.current?.querySelector<HTMLElement>(
      'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled])',
    );
    if (firstInput) {
      firstInput.focus();
    } else {
      cancelBtnRef.current?.focus();
    }
  }, [open]);

  // Lắng nghe phím Escape bằng ref ổn định để không bao giờ giật focus khi người dùng đang gõ
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loadingRef.current) {
        onCancelRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  if (!open) return null;

  const confirmStyle =
    tone === 'danger'
      ? 'border border-[#EFCAC5] bg-[#A83E32] text-white hover:bg-[#8F3328]'
      : 'bg-[#65734B] text-white hover:bg-[#535F3D]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#202619]/35 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className="vdr-modal-enter w-full max-w-md rounded-[22px] border border-white/90 bg-white/95 p-6 backdrop-blur-xl"
        style={{ boxShadow: 'var(--vdr-shadow-floating)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="vdr-h2 text-[#20251D]">
              {title}
            </h2>
            <p id={descId} className="mt-1.5 text-[13px] leading-relaxed text-[#818779]">
              {description}
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            aria-label="Đóng hộp thoại"
            className="vdr-focus-ring rounded-lg p-1 text-[#818779] transition-colors duration-fast hover:bg-[#F0F2EA] hover:text-[#20251D] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {children ? <div className="mt-4">{children}</div> : null}

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="vdr-focus-ring inline-flex h-[38px] items-center justify-center rounded-[10px] border border-[#E7E9E1] bg-white px-4 text-[13px] font-medium text-[#20251D] transition-colors duration-fast ease-vdr hover:bg-[#F5F6F2] disabled:opacity-45"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`vdr-focus-ring inline-flex h-[38px] items-center justify-center gap-2 rounded-[10px] px-4 text-[13px] font-medium transition-colors duration-fast ease-vdr disabled:cursor-not-allowed disabled:opacity-55 ${confirmStyle}`}
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
