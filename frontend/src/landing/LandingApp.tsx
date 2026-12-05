import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, MotionConfig } from 'framer-motion';
import { ConnectedOperationsSection } from './components/ConnectedOperationsSection';
import { ControlMonitoringSection } from './components/ControlMonitoringSection';
import { FinalCtaSection } from './components/FinalCtaSection';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { ScrollProgressRail } from './components/ScrollProgressRail';
import { SolutionSection } from './components/SolutionSection';
import { WorkflowShowcaseSection } from './components/WorkflowShowcaseSection';
import { EDITORIAL_EASE } from './lib/motion';

export const LandingApp: React.FC = () => {
  const navigate = useNavigate();

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.25, ease: EDITORIAL_EASE }}
        className="relative min-h-[100dvh] w-full bg-olive-black text-warm-white selection:bg-luminous-lime/20 selection:text-luminous-lime"
      >
        <div
          aria-hidden="true"
          className="noise-overlay pointer-events-none fixed inset-0 z-[1] opacity-40"
        />

        <ScrollProgressRail />
        <Header />

        <main className="relative z-10 w-full">
          <HeroSection onOpenWorkspace={() => navigate('/register')} />
          <SolutionSection />
          <WorkflowShowcaseSection />
          <ControlMonitoringSection />
          <ConnectedOperationsSection />
          <FinalCtaSection onOpenWorkspace={() => navigate('/register')} />
        </main>

        <Footer
          onOpenWorkspace={() => navigate('/register')}
          onOpenLogin={() => navigate('/login')}
        />
      </motion.div>
    </MotionConfig>
  );
};
