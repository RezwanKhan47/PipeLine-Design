import React from 'react';
import { useCmsStore } from '../../store/useCmsStore';
import { exportCanvasPng, exportToDrawio, exportOfficialCadPdf } from '../../simulator/exporters';

export default function FloatingToolbar({ svgRef }) {
  const projectTitle = useCmsStore((s) => s.projectTitle);
  const sourcePressure = useCmsStore((s) => s.sourcePressure);
  const reqPressure = useCmsStore((s) => s.reqPressure);
  const constants = useCmsStore((s) => s.constants);
  const calcResults = useCmsStore((s) => s.calcResults);
  const sim = useCmsStore((s) => s.sim);
  const history = useCmsStore((s) => s.history);
  const setSimField = useCmsStore((s) => s.setSimField);
  const startSimulation = useCmsStore((s) => s.startSimulation);
  const stopSimulation = useCmsStore((s) => s.stopSimulation);
  const togglePauseSimulation = useCmsStore((s) => s.togglePauseSimulation);
  const resetSimulation = useCmsStore((s) => s.resetSimulation);
  const rebuildAutoLayout = useCmsStore((s) => s.rebuildAutoLayout);
  const clearCanvas = useCmsStore((s) => s.clearCanvas);
  const undo = useCmsStore((s) => s.undo);
  const redo = useCmsStore((s) => s.redo);

  const simMode = sim.simMode || 'edit';
  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  const handleRebuild = () => {
    if (
      sim.isCanvasDirty &&
      !window.confirm(
        'Rebuild a fresh auto-layout from your latest Calculation Studio results? (You can Undo with Ctrl+Z.)'
      )
    ) {
      return;
    }
    rebuildAutoLayout(false);
  };

  const handleClear = () => {
    if (
      sim.nodes.length > 0 &&
      !window.confirm('Clear all components and wires from the canvas? (Undoable with Ctrl+Z.)')
    ) {
      return;
    }
    clearCanvas();
  };

  return (
    <div className="bg-surface border border-outline rounded-full px-md lg:px-lg py-sm flex flex-wrap items-center gap-sm lg:gap-md pointer-events-auto floating-bar-shadow">
      {/* Primary Start / Stop Simulation Lifecycle Controls */}
      <div className="flex items-center gap-xs">
        {simMode === 'edit' ? (
          <button
            id="btn-start-sim"
            type="button"
            onClick={startSimulation}
            className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-secondary text-white font-label text-label-sm hover:opacity-90 transition-opacity"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              play_arrow
            </span>
            <span>Start Simulation</span>
          </button>
        ) : (
          <>
            <button
              id="btn-stop-sim"
              type="button"
              onClick={stopSimulation}
              className="inline-flex items-center gap-xs px-md py-xs rounded-full bg-error text-on-error font-label text-label-sm hover:opacity-90 transition-opacity"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                stop
              </span>
              <span>Stop Simulation</span>
            </button>
            <button
              id="btn-play-pause"
              type="button"
              onClick={togglePauseSimulation}
              className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-surface-container text-on-surface border border-outline hover:bg-surface-container-high font-label text-label-sm transition-colors"
            >
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                {simMode === 'running' ? 'pause' : 'play_arrow'}
              </span>
              <span>{simMode === 'running' ? 'Pause' : 'Resume'}</span>
            </button>
          </>
        )}

        {/* Undo / Redo */}
        <button
          type="button"
          onClick={undo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
            canUndo
              ? 'text-on-surface hover:bg-surface-container'
              : 'text-outline cursor-not-allowed'
          }`}
        >
          <span className="material-symbols-outlined text-body-md">undo</span>
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo}
          title="Redo (Ctrl+Y)"
          aria-label="Redo"
          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
            canRedo
              ? 'text-on-surface hover:bg-surface-container'
              : 'text-outline cursor-not-allowed'
          }`}
        >
          <span className="material-symbols-outlined text-body-md">redo</span>
        </button>

        {/* Runtime-Only Reset vs Explicit Rebuild / Clear */}
        <button
          id="btn-sim-reset"
          type="button"
          onClick={resetSimulation}
          title="Reset valves, SSV, and sliders without modifying your custom layout or wires"
          className="px-sm py-xs rounded-full text-on-surface-variant hover:bg-surface-container font-label text-label-sm transition-colors"
        >
          Reset Sim
        </button>

        <button
          id="btn-auto-layout"
          type="button"
          onClick={handleRebuild}
          title="Rebuild fresh auto-layout from latest Calculation Studio outputs"
          className="px-sm py-xs rounded-full text-on-surface-variant hover:bg-surface-container font-label text-label-sm transition-colors"
        >
          Rebuild Layout
        </button>

        <button
          id="btn-clear-canvas"
          type="button"
          onClick={handleClear}
          title="Clear canvas to start a custom circuit from scratch"
          className="px-sm py-xs rounded-full text-on-surface-variant hover:bg-error-container hover:text-on-error-container font-label text-label-sm transition-colors"
        >
          Clear
        </button>
      </div>

      <span className="text-outline hidden sm:inline">|</span>

      {/* Live Scenario Test Sliders */}
      <div className="flex items-center gap-md">
        <label className="flex items-center gap-xs">
          <span className="font-label text-label-sm text-on-surface-variant">
            Inlet:
          </span>
          <input
            id="slider-inlet"
            type="range"
            min="20"
            max="120"
            value={sim.inletPressure}
            onChange={(e) =>
              setSimField({ inletPressure: Number(e.target.value) })
            }
            className="w-20 accent-primary"
          />
          <span
            id="val-inlet"
            className="font-mono text-mono-sm text-on-surface w-14 tabular-nums"
          >
            {sim.inletPressure} psig
          </span>
        </label>

        <label className="flex items-center gap-xs">
          <span className="font-label text-label-sm text-on-surface-variant">
            Load:
          </span>
          <input
            id="slider-load"
            type="range"
            min="0"
            max="150"
            value={sim.demandLoad}
            onChange={(e) => setSimField({ demandLoad: Number(e.target.value) })}
            className="w-20 accent-secondary"
          />
          <span
            id="val-load"
            className="font-mono text-mono-sm text-on-surface w-10 tabular-nums"
          >
            {sim.demandLoad}%
          </span>
        </label>
      </div>

      <span className="text-outline hidden sm:inline">|</span>

      {/* Export Buttons */}
      <div className="flex items-center gap-xs">
        <button
          id="btn-export-official-pdf"
          type="button"
          onClick={() =>
            exportOfficialCadPdf({
              projectTitle,
              nodes: sim.nodes,
              edges: sim.edges,
              inputs: { sourcePressure, reqPressure, constants },
              calcResults,
            })
          }
          title="Export Monochrome CAD P&ID in 4-zone BGDCL Landscape PDF format"
          className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-primary text-on-primary hover:bg-on-primary-container font-label text-label-sm transition-colors"
        >
          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
            picture_as_pdf
          </span>
          <span>Export Official PDF</span>
        </button>
        <button
          type="button"
          onClick={() => exportCanvasPng(svgRef?.current, projectTitle)}
          className="px-sm py-xs rounded-full border border-outline hover:bg-surface-container font-label text-label-sm text-on-surface transition-colors"
        >
          PNG
        </button>
        <button
          type="button"
          onClick={() => exportToDrawio(sim.nodes, sim.edges, projectTitle)}
          className="px-sm py-xs rounded-full border border-outline hover:bg-surface-container font-label text-label-sm text-on-surface transition-colors"
        >
          Draw.io
        </button>
      </div>
    </div>
  );
}
