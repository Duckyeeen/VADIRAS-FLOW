import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, MotionConfig } from 'framer-motion';
import { useWorkspace } from '../context/WorkspaceContext';
import { AuthPage } from './components/auth/AuthPage';
import type { AuthMode } from './data/authData';
import { EDITORIAL_EASE } from './lib/motion';

export interface AuthRoutePageProps {
  initialMode: AuthMode;
}

export const AuthRoutePage: React.FC<AuthRoutePageProps> = ({ initialMode }) => {
  const navigate = useNavigate();
  const { refreshEnterpriseData } = useWorkspace();

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        key={`auth-route-${initialMode}`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
        className="min-h-[100dvh] w-full bg-olive-black text-warm-white"
      >
        <AuthPage
          initialMode={initialMode}
          onBackToLanding={() => navigate('/')}
          onAuthenticated={(targetPath) => {
            if (targetPath === '/business/dashboard') void refreshEnterpriseData();
            navigate(targetPath);
          }}
        />

        {/* Quick Workspace Switch Bar (Demo mode only — hidden when VITE_USE_MOCK_DATA=false) */}
        {(import.meta.env.VITE_USE_MOCK_DATA ?? 'true') !== 'false' ? (
          <div className="fixed bottom-4 right-4 z-50 flex flex-wrap items-center gap-2 rounded-xl border border-soft-sage/25 bg-dark-forest/95 px-3 py-2 text-[12px] text-warm-white shadow-glass backdrop-blur-md">
            <span className="text-soft-sage">Xem nhanh Workspace:</span>
            <button
              type="button"
              onClick={() => navigate('/business/dashboard')}
              className="rounded-lg bg-olive-green px-2.5 py-1 font-medium text-luminous-lime transition-colors hover:bg-olive-green/80"
            >
              Business
            </button>
            <button
              type="button"
              onClick={() => navigate('/customer/projects')}
              className="rounded-lg border border-soft-sage/25 px-2.5 py-1 text-warm-white transition-colors hover:border-luminous-lime/50"
            >
              Customer
            </button>
            <button
              type="button"
              onClick={() => navigate('/personal/overview')}
              className="rounded-lg border border-soft-sage/25 px-2.5 py-1 text-warm-white transition-colors hover:border-luminous-lime/50"
            >
              Personal
            </button>
          </div>
        ) : null}
      </motion.div>
    </MotionConfig>
  );
};
