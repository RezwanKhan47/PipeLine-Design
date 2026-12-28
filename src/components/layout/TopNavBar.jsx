import React, { useState, useRef, useEffect } from 'react';
import { useCmsStore } from '../../store/useCmsStore';
import { SAMPLE_PRESETS } from '../../catalogs/cmsCatalog';
import { exportToExcel, exportToPdfReport } from '../../simulator/exporters';
import {
  aggregateCanvasBom,
  resolveActiveSelectedBomKeySet,
} from '../../engine/canvasBomAggregator';

export default function TopNavBar() {
  const activeTab = useCmsStore((s) => s.activeTab);
  const setActiveTab = useCmsStore((s) => s.setActiveTab);
  const projectTitle = useCmsStore((s) => s.projectTitle);
  const setProjectTitle = useCmsStore((s) => s.setProjectTitle);
  const calcResults = useCmsStore((s) => s.calcResults);
  const bom = useCmsStore((s) => s.bom);
  const simNodes = useCmsStore((s) => s.sim.nodes);
  const simEdges = useCmsStore((s) => s.sim.edges);
  const sourcePressure = useCmsStore((s) => s.sourcePressure);
  const reqPressure = useCmsStore((s) => s.reqPressure);
  const constants = useCmsStore((s) => s.constants);
  const loadSamplePreset = useCmsStore((s) => s.loadSamplePreset);
  const syncToSimulator = useCmsStore((s) => s.syncToSimulator);
  const simMode = useCmsStore((s) => s.sim.simMode || 'edit');
  const startSimulation = useCmsStore((s) => s.startSimulation);
  const stopSimulation = useCmsStore((s) => s.stopSimulation);
  const theme = useCmsStore((s) => s.theme);
  const toggleTheme = useCmsStore((s) => s.toggleTheme);
  const openPdfModal = useCmsStore((s) => s.openPdfModal);
  const pdfSelectedBomKeys = useCmsStore((s) => s.pdfSelectedBomKeys);

  const [sampleOpen, setSampleOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [syncFlash, setSyncFlash] = useState(false);

  const sampleRef = useRef(null);
  const exportRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (sampleRef.current && !sampleRef.current.contains(e.target)) {
        setSampleOpen(false);
      }
      if (exportRef.current && !exportRef.current.contains(e.target)) {
        setExportOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSync = () => {
    syncToSimulator(true);
    setSyncFlash(true);
    setTimeout(() => setSyncFlash(false), 1200);
  };

  const getActiveBom = () => {
    const st = useCmsStore.getState();
    return aggregateCanvasBom(
      simNodes,
      simEdges,
      calcResults?.regulatorSizing?.sensingLineFactor || 10,
      calcResults?.regulatorSizing?.sensingLineInches || 60,
      st.bomExtraQtyByKey || {},
      st.customBomItems || []
    ).items;
  };

  const handleExcelExport = () => {
    const activeBom = getActiveBom();
    const selectedSet = resolveActiveSelectedBomKeySet(activeBom, pdfSelectedBomKeys);
    exportToExcel(
      projectTitle,
      { sourcePressure, reqPressure, constants },
      calcResults,
      activeBom,
      selectedSet
    );
    setExportOpen(false);
  };

  const handlePdfExport = () => {
    exportToPdfReport(
      projectTitle,
      { sourcePressure, reqPressure, constants },
      calcResults,
      getActiveBom()
    );
    setExportOpen(false);
  };

  const handleOfficialCadPdfExport = () => {
    setExportOpen(false);
    openPdfModal();
  };

  return (
    <header className="h-topbar bg-surface border-b border-outline px-lg flex items-center justify-between gap-lg shrink-0 sticky top-0 z-30 no-print">
      {/* Left: Geometric Gas-Flow Logo + Editable Project Title + Classification Pill */}
      <div className="flex items-center gap-md min-w-0">
        <div
          className="w-8 h-8 rounded-sm bg-primary-container border border-outline flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M3 12H8L11 7L14 17L17 12H21"
              stroke="#2563EB"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="21" cy="12" r="2" fill="#059669" />
          </svg>
        </div>

        <div className="flex items-center gap-sm min-w-0">
          <input
            type="text"
            id="project-title"
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            aria-label="Project Title"
            className="font-headline text-headline-md text-on-surface bg-transparent border border-transparent hover:border-outline focus:border-primary focus:bg-surface rounded-xs px-sm py-xs focus:ring-0 w-56 truncate"
          />
          <span
            id="nav-cms-badge"
            role="status"
            className="inline-flex items-center px-md py-xs rounded-full bg-primary-container text-on-primary-container shrink-0"
          >
            <span className="font-mono text-mono-sm tabular-nums">
              {calcResults.cmsClass.code}
            </span>
          </span>
        </div>
      </div>

      {/* Center: Segmented Tab Switcher */}
      <nav aria-label="Workspace navigation" className="shrink-0">
        <div
          role="tablist"
          aria-label="Workspace views"
          className="inline-flex items-center p-xs rounded-sm bg-surface-container border border-outline gap-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'calculation'}
            onClick={() => setActiveTab('calculation')}
            className={`px-md py-xs rounded-xs transition-colors duration-state-change ${
              activeTab === 'calculation'
                ? 'bg-surface text-on-surface border border-outline'
                : 'text-on-surface-variant hover:text-on-surface border border-transparent'
            }`}
          >
            <span className="font-label text-label-lg">Calculation Studio</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'simulator'}
            onClick={() => setActiveTab('simulator')}
            className={`px-md py-xs rounded-xs transition-colors duration-state-change ${
              activeTab === 'simulator'
                ? 'bg-surface text-on-surface border border-outline'
                : 'text-on-surface-variant hover:text-on-surface border border-transparent'
            }`}
          >
            <span className="font-label text-label-lg">P&amp;ID Simulator</span>
          </button>
        </div>
      </nav>

      {/* Right: Theme Toggle + Secondary Actions + Primary Sync Button */}
      <div className="flex items-center gap-sm shrink-0">
        <button
          id="btn-theme-toggle"
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="inline-flex items-center justify-center gap-xs px-sm py-xs rounded-sm bg-surface text-on-surface border border-outline hover:bg-surface-container transition-colors duration-state-change"
        >
          <span
            className="material-symbols-outlined text-headline-md text-on-surface-variant"
            aria-hidden="true"
          >
            {theme === 'dark' ? 'light_mode' : 'dark_mode'}
          </span>
          <span className="font-label text-label-md hidden xl:inline">
            {theme === 'dark' ? 'Light' : 'Dark'}
          </span>
        </button>

        {/* Load Sample Dropdown */}
        <div className="relative" ref={sampleRef}>
          <button
            id="btn-load-sample"
            type="button"
            onClick={() => setSampleOpen((v) => !v)}
            className="inline-flex items-center justify-center gap-xs px-md py-xs rounded-sm bg-surface text-on-surface border border-outline hover:bg-surface-container transition-colors duration-state-change"
          >
            <span className="font-label text-label-md">Load Sample</span>
            <span
              className="material-symbols-outlined text-body-md text-on-surface-variant"
              aria-hidden="true"
            >
              expand_more
            </span>
          </button>

          {sampleOpen && (
            <div className="absolute right-0 mt-xs w-72 bg-surface border border-outline rounded-sm floating-bar-shadow py-xs z-50">
              <div className="px-md py-xs border-b border-outline">
                <span className="font-label text-label-sm uppercase text-on-surface-variant">
                  Engineering Presets
                </span>
              </div>
              {SAMPLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    loadSamplePreset(preset.id);
                    setSampleOpen(false);
                  }}
                  className="w-full text-left px-md py-sm hover:bg-primary-container transition-colors flex flex-col gap-0.5"
                >
                  <span className="font-label text-label-md text-on-surface">
                    {preset.name}
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-variant">
                    {preset.subtitle}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Export PDF / Excel Dropdown */}
        <div className="relative" ref={exportRef}>
          <button
            id="btn-export-report"
            type="button"
            onClick={() => setExportOpen((v) => !v)}
            className="inline-flex items-center justify-center gap-xs px-md py-xs rounded-sm bg-surface text-on-surface border border-outline hover:bg-surface-container transition-colors duration-state-change"
          >
            <span
              className="material-symbols-outlined text-headline-md text-on-surface-variant"
              aria-hidden="true"
            >
              download
            </span>
            <span className="font-label text-label-md">Export PDF/Excel</span>
          </button>

          {exportOpen && (
            <div className="absolute right-0 mt-xs w-56 bg-surface border border-outline rounded-sm floating-bar-shadow py-xs z-50">
              <button
                type="button"
                onClick={handleExcelExport}
                className="w-full text-left px-md py-sm hover:bg-surface-container transition-colors flex items-center gap-sm"
              >
                <span className="material-symbols-outlined text-headline-md text-secondary">
                  table_view
                </span>
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-on-surface">
                    Export Excel (.xlsx)
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    4 sheets + BOM
                  </span>
                </div>
              </button>
              <button
                type="button"
                onClick={handleOfficialCadPdfExport}
                className="w-full text-left px-md py-sm hover:bg-surface-container transition-colors flex items-center gap-sm"
              >
                <span className="material-symbols-outlined text-headline-md text-on-surface">
                  architecture
                </span>
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-on-surface">
                    Export Official PDF (CAD)
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    4-zone BGDCL Landscape P&amp;ID
                  </span>
                </div>
              </button>
              <button
                type="button"
                onClick={handlePdfExport}
                className="w-full text-left px-md py-sm hover:bg-surface-container transition-colors flex items-center gap-sm"
              >
                <span className="material-symbols-outlined text-headline-md text-primary">
                  picture_as_pdf
                </span>
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-on-surface">
                    Print / Save PDF Report
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Formatted datasheet
                  </span>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Quick Export Official PDF + Start / Stop Simulation Buttons (visible in P&ID Simulator) */}
        {activeTab === 'simulator' && (
          <>
            <button
              id="btn-topbar-official-pdf"
              type="button"
              onClick={openPdfModal}
              title="Open Report Metadata modal and generate Official BGDCL CAD PDF Sheet"
              className="inline-flex items-center justify-center gap-xs px-sm py-xs rounded-sm bg-primary-container text-on-primary-container border border-primary/40 hover:bg-primary hover:text-on-primary font-label text-label-md transition-colors"
            >
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                picture_as_pdf
              </span>
              <span className="hidden md:inline">Official PDF</span>
            </button>
            <button
              type="button"
              onClick={simMode === 'edit' ? startSimulation : stopSimulation}
              className={`inline-flex items-center justify-center gap-xs px-md py-xs rounded-sm font-label text-label-md transition-opacity hover:opacity-90 ${
                simMode === 'edit'
                  ? 'bg-secondary text-white'
                  : 'bg-error text-on-error'
              }`}
            >
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                {simMode === 'edit' ? 'play_arrow' : 'stop'}
              </span>
              <span className="hidden lg:inline">
                {simMode === 'edit' ? 'Start Sim' : 'Stop Sim'}
              </span>
            </button>
          </>
        )}

        {/* Primary Sync to Simulator CTA */}
        <button
          id="btn-sync-calc"
          type="button"
          onClick={handleSync}
          className="inline-flex items-center justify-center gap-xs px-md py-xs rounded-sm bg-primary text-on-primary hover:bg-on-primary-container transition-colors duration-state-change"
        >
          <span
            className="material-symbols-outlined text-headline-md"
            aria-hidden="true"
          >
            {syncFlash ? 'check' : 'sync'}
          </span>
          <span className="font-label text-label-md">
            {syncFlash ? 'Synced!' : 'Sync to Simulator'}
          </span>
        </button>
      </div>
    </header>
  );
}
