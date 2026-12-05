import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export interface AccordionProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  leading?: React.ReactNode;
  trailingAction?: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (nextOpen: boolean) => void;
  children: React.ReactNode;
  className?: string;
}

/**
 * Accessible zero-CLS Accordion (220ms cubic-bezier(0.2, 0.8, 0.2, 1)).
 * Designed for 7-Factor Binding, JSON Parameters, Technical Run Info, and Version Details.
 */
export const Accordion: React.FC<AccordionProps> = ({
  title,
  subtitle,
  leading,
  trailingAction,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  children,
  className = '',
}) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen ?? internalOpen;
  const contentId = useId();

  const toggle = () => {
    const next = !isOpen;
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    }
    onOpenChange?.(next);
  };

  return (
    <div
      className={`rounded-xl border border-[#E7E9E1] bg-[#F7F8F4] transition-colors duration-normal ease-vdr hover:border-[#CFD5C5] ${className}`}
    >
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={isOpen}
          aria-controls={contentId}
          className="vdr-focus-ring flex min-w-0 flex-1 items-center gap-2.5 rounded-md text-left"
        >
          {leading ? <span className="shrink-0">{leading}</span> : null}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium text-[#20251D]">
              {title}
            </span>
            {subtitle ? (
              <span className="mt-0.5 block truncate text-[12px] text-[#818779]">
                {subtitle}
              </span>
            ) : null}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 text-[#818779] transition-transform duration-medium ease-vdr ${
              isOpen ? 'rotate-180' : 'rotate-0'
            }`}
          />
        </button>
        {trailingAction ? <div className="shrink-0">{trailingAction}</div> : null}
      </div>

      <div id={contentId} className="vdr-accordion-body" data-open={isOpen ? 'true' : 'false'}>
        <div className="vdr-accordion-inner">
          <div className="border-t border-[#E7E9E1] px-4 py-3.5">{children}</div>
        </div>
      </div>
    </div>
  );
};
