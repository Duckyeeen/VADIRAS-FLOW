import { useState } from 'react';
import { BrandPanel } from './components/BrandPanel';
import { AuthForm } from './components/AuthForm';
import type { AccountVisualMode } from './scene/vadirScene';

export default function App() {
  const [accountType, setAccountType] = useState<AccountVisualMode>('business');

  return (
    <main className="min-h-screen w-full bg-[#EEF4FB] bg-[radial-gradient(ellipse_at_top_left,_rgba(191,219,254,0.55),_transparent_52%),radial-gradient(ellipse_at_bottom_right,_rgba(219,234,254,0.65),_transparent_50%)] px-4 py-6 sm:px-6 sm:py-10 lg:px-10 lg:py-12 flex items-center justify-center">
      <div className="w-full max-w-[1160px] rounded-[28px] bg-white shadow-[0_24px_70px_-20px_rgba(15,43,122,0.18)] border border-[#DCE7F7] overflow-hidden grid grid-cols-1 lg:grid-cols-[44%_56%] lg:min-h-[680px]">
        <BrandPanel accountType={accountType} />

        <AuthForm
          accountType={accountType}
          onAccountTypeChange={setAccountType}
        />
      </div>
    </main>
  );
}
