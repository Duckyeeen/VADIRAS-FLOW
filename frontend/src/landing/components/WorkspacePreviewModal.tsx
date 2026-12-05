import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, X } from 'lucide-react';
import { BRAND } from '../data/landingData';
import { EDITORIAL_EASE } from '../lib/motion';
import { BrandMark } from './BrandMark';

export interface WorkspacePreviewModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
}

export const WorkspacePreviewModal: React.FC<WorkspacePreviewModalProps> = ({
  isOpen,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="workspace-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-olive-black/80 px-5 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.35, ease: EDITORIAL_EASE }}
            onClick={(event) => event.stopPropagation()}
            className="liquid-glass-hero relative w-full max-w-md overflow-hidden rounded-[22px] p-6"
          >
            <div className="pointer-events-none absolute -top-16 -right-16 h-40 w-40 rounded-full bg-luminous-lime/15 blur-3xl" />

            <div className="relative z-10 flex items-center justify-between">
              <BrandMark compact />
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className="flex h-8 w-8 items-center justify-center rounded-btn border border-muted-sage/20 bg-olive-black/50 text-soft-sage transition-colors hover:border-soft-sage/40 hover:text-pure-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative z-10 mt-6">
              <h3
                id="workspace-modal-title"
                className="font-display text-[22px] font-light tracking-[-0.02em] text-pure-white"
              >
                Mở không gian làm việc
              </h3>
              <p className="mt-2 text-[13.5px] font-light leading-relaxed text-warm-white/75">
                {BRAND.tagline} Nhập email công việc để kết nối tới không gian điều phối VADIRAS FLOW.
              </p>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  onClose();
                }}
                className="mt-5 space-y-3"
              >
                <div>
                  <label
                    htmlFor="workspace-email"
                    className="mb-1.5 block text-[11.5px] font-medium text-soft-sage"
                  >
                    Email công việc
                  </label>
                  <input
                    id="workspace-email"
                    type="email"
                    required
                    placeholder="ban@doanhnghiep.vn"
                    className="w-full rounded-btn border border-muted-sage/30 bg-olive-black/75 px-3.5 py-2.5 text-[13.5px] text-pure-white placeholder:text-muted-sage/70 focus:border-luminous-lime/60 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="submit"
                    className="btn-primary-rect group flex-1"
                  >
                    <span>Tiếp tục vào không gian</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};
