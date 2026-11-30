import { Suspense, lazy } from 'react';
import type { AccountVisualMode } from '../scene/vadirScene';

const CobaltBackdropCanvas = lazy(() =>
  import('./CobaltBackdropCanvas').then((m) => ({ default: m.CobaltBackdropCanvas }))
);

interface BrandPanelProps {
  accountType: AccountVisualMode;
}

export function BrandPanel({ accountType }: BrandPanelProps) {
  return (
    <aside
      aria-label="Giới thiệu VADIRAS"
      className="vadir-cobalt-bg relative flex flex-col justify-end overflow-hidden px-7 py-8 sm:px-10 sm:py-10 lg:px-12 lg:py-12 text-white min-h-[220px] lg:min-h-full select-none"
    >
      {/* Subtle 3D Three.js ambient light sculpture (lazy-loaded) */}
      <Suspense fallback={null}>
        <CobaltBackdropCanvas mode={accountType} />
      </Suspense>

      {/* Measured contrast scrim so typography remains effortlessly legible over 3D lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#081C5C]/45 via-[#0C2778]/18 to-[#07184B]/82"
      />

      {/* Headline anchored cleanly at lower-left */}
      <div className="relative z-10 mt-auto pt-16 lg:pt-32 pb-1">
        <div className="max-w-[390px]">
          <h1
            className="font-display text-[1.9rem] sm:text-[2.2rem] lg:text-[2.4rem] font-bold leading-[1.16] tracking-[-0.02em] text-white"
            style={{ textWrap: 'balance' }}
          >
            Bắt đầu hành trình cùng VADIRAS
          </h1>
        </div>
      </div>
    </aside>
  );
}
