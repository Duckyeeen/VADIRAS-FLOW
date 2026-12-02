import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export type PolicyTopic = 'terms' | 'privacy';

interface PolicyModalProps {
  topic: PolicyTopic | null;
  onClose: () => void;
}

export function PolicyModal({ topic, onClose }: PolicyModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!topic) return;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [topic, onClose]);

  if (!topic) return null;

  const isTerms = topic === 'terms';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#091842]/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="policy-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-[0_24px_60px_rgba(9,24,66,0.22)] border border-[#DCE6F5]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2
            id="policy-modal-title"
            className="font-display text-lg font-bold text-[#0F1D3A]"
          >
            {isTerms ? 'Điều khoản sử dụng VADIRAS' : 'Chính sách bảo mật VADIRAS'}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-600">
          {isTerms ? (
            <>
              <p>
                Đây là bản mẫu giao diện (prototype) cho luồng đăng ký tài khoản VADIRAS,
                dùng để minh họa trải nghiệm chọn tài khoản Personal và Business.
              </p>
              <p>
                Khi triển khai chính thức, người dùng cam kết cung cấp thông tin định danh
                chính xác và tuân thủ quy định sử dụng không gian làm việc của tổ chức.
              </p>
            </>
          ) : (
            <>
              <p>
                Bản mẫu giao diện này hoạt động hoàn toàn trên trình duyệt. Hệ thống không
                gửi dữ liệu ra máy chủ, không tạo tài khoản thật và không lưu trữ mật khẩu
                dưới bất kỳ hình thức nào.
              </p>
              <p>
                Các trường thông tin doanh nghiệp (Mã công ty, Mã phòng ban, Mã nhân viên)
                chỉ được dùng để kiểm tra định dạng nhập liệu trực tiếp trên giao diện.
              </p>
            </>
          )}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 cursor-pointer"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
}
