import React, { useEffect } from 'react';
import TopNavBar from './components/layout/TopNavBar';
import CalculationStudio from './components/calculation/CalculationStudio';
import PidSimulator from './components/simulator/PidSimulator';
import PdfMetadataModal from './components/simulator/PdfMetadataModal';
import { useCmsStore } from './store/useCmsStore';

export default function App() {
  const activeTab = useCmsStore((s) => s.activeTab);
  const theme = useCmsStore((s) => s.theme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  }, [theme]);

  const isSimulator = activeTab === 'simulator';

  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    if (isSimulator) {
      html.style.overflow = 'hidden';
      body.style.overflow = 'hidden';
      window.scrollTo(0, 0);
    } else {
      html.style.overflow = '';
      body.style.overflow = '';
    }
    return () => {
      html.style.overflow = '';
      body.style.overflow = '';
    };
  }, [isSimulator]);

  return (
    <div
      className={
        isSimulator
          ? 'h-screen w-screen overflow-hidden bg-background text-on-background font-body flex flex-col'
          : 'min-h-screen bg-background text-on-background font-body flex flex-col'
      }
    >
      <TopNavBar />
      {activeTab === 'calculation' ? <CalculationStudio /> : <PidSimulator />}
      <PdfMetadataModal />
    </div>
  );
}
