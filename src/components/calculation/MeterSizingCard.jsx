import React, { useState } from 'react';
import { useCmsStore } from '../../store/useCmsStore';
import { METER_TYPE_OPTIONS, formatMeterSizeLabel } from '../../engine/meterCatalog';

function getPfBadge(source) {
  if (source === 'run-custom') {
    return {
      text: 'Run Override',
      cls: 'bg-tertiary-container text-on-tertiary-container border-tertiary/40',
    };
  }
  if (source === 'global-custom') {
    return {
      text: 'Global Custom',
      cls: 'bg-primary-container text-on-primary-container border-primary/30',
    };
  }
  return {
    text: 'Auto',
    cls: 'bg-surface-container text-on-surface-variant border-outline',
  };
}

function getLinePBadge(source) {
  if (source === 'run-custom') {
    return {
      text: 'Run',
      cls: 'bg-tertiary-container text-on-tertiary-container border-tertiary/40',
    };
  }
  if (source === 'global-custom') {
    return {
      text: 'Custom',
      cls: 'bg-primary-container text-on-primary-container border-primary/30',
    };
  }
  return {
    text: 'Auto',
    cls: 'bg-surface-container text-on-surface-variant border-outline',
  };
}

export default function MeterSizingCard() {
  const meterFamily = useCmsStore((s) => s.meterFamily);
  const meterRuns = useCmsStore((s) => s.meterRuns);
  const constants = useCmsStore((s) => s.constants);
  const reqPressure = useCmsStore((s) => s.reqPressure);
  const setMeterFamily = useCmsStore((s) => s.setMeterFamily);
  const updateConstant = useCmsStore((s) => s.updateConstant);
  const resetMeterLinePToAuto = useCmsStore((s) => s.resetMeterLinePToAuto);
  const updateMeterRun = useCmsStore((s) => s.updateMeterRun);
  const setRunMeterType = useCmsStore((s) => s.setRunMeterType);
  const setRunMeterPipeSize = useCmsStore((s) => s.setRunMeterPipeSize);
  const { meterSizing } = useCmsStore((s) => s.calcResults);

  const [expandedRunIds, setExpandedRunIds] = useState({});

  const toggleRunOverride = (runId) => {
    setExpandedRunIds((prev) => ({ ...prev, [runId]: !prev[runId] }));
  };

  return (
    <article className="bg-surface border border-outline rounded overflow-hidden">
      <header className="px-lg py-md border-b border-outline flex flex-wrap items-center justify-between gap-md">
        <div className="flex items-center gap-sm">
          <span
            className="material-symbols-outlined text-headline-md text-primary"
            aria-hidden="true"
          >
            cyclone
          </span>
          <h2 className="font-headline text-headline-md text-on-surface">
            3. Meter Sizing (Per Run)
          </h2>
        </div>

        <div className="flex items-center gap-md">
          <select
            aria-label="Set all runs meter technology"
            title="Apply meter technology to all runs"
            value={meterFamily}
            onChange={(e) => setMeterFamily(e.target.value)}
            className="bg-surface-container-low border border-outline rounded-xs pl-3 pr-9 py-1 font-label text-label-sm text-on-surface focus:border-primary focus:ring-0"
          >
            <option value="turbine">All Runs: Turbine</option>
            <option value="rotary">All Runs: Rotary</option>
            <option value="diaphragm">All Runs: Diaphragm</option>
          </select>
          <span className="font-mono text-mono-sm text-on-surface-variant">
            Max Load Factor: {meterSizing.loadFactorPct}%
          </span>
        </div>
      </header>

      <div className="p-lg flex flex-col gap-lg">
        {/* Global Metering Pressure & Pressure Factor Control Strip */}
        <div className="border border-outline rounded-sm p-md bg-surface-container-low grid grid-cols-1 md:grid-cols-2 gap-md items-center">
          <div className="flex flex-col gap-xs">
            <div className="flex items-center justify-between gap-xs">
              <span className="font-label text-label-sm uppercase text-on-surface-variant">
                Meter Line Press.
              </span>
              {constants.isMeterLinePCustom ? (
                <div className="inline-flex items-center gap-xs">
                  <span className="px-1.5 py-0.5 rounded-xs bg-tertiary-container text-on-tertiary-container font-mono text-[10px] font-semibold">
                    Custom
                  </span>
                  <button
                    type="button"
                    onClick={resetMeterLinePToAuto}
                    title="Re-link to Required Pressure"
                    className="px-1.5 py-0.5 rounded-xs bg-surface hover:bg-primary-container text-primary border border-outline font-label text-[10px] font-semibold transition-colors"
                  >
                    Auto
                  </button>
                </div>
              ) : (
                <span className="px-1.5 py-0.5 rounded-xs bg-primary-container text-on-primary-container font-label text-[10px] font-semibold">
                  Auto
                </span>
              )}
            </div>
            <div className="flex items-center bg-surface border border-outline rounded-xs px-sm py-xs focus-within:border-primary gap-xs">
              <input
                type="number"
                step="any"
                value={constants.meterLinePressurePsig ?? reqPressure}
                onChange={(e) =>
                  updateConstant('meterLinePressurePsig', e.target.value)
                }
                className="w-20 border-0 p-0 bg-transparent font-mono text-mono-md text-on-surface focus:ring-0 tabular-nums"
              />
              <span className="font-mono text-mono-sm text-on-surface-variant">
                psig
              </span>
              <span className="ml-auto font-mono text-mono-sm text-on-surface-variant tabular-nums">
                ({meterSizing.linePressurePsia.toFixed(2)} psia)
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-xs">
            <div className="flex items-center justify-between gap-xs">
              <span className="font-label text-label-sm uppercase text-on-surface-variant">
                Global PF Mode
              </span>
              <div
                role="radiogroup"
                aria-label="Global PF Mode"
                className="inline-flex items-center gap-0.5 bg-surface border border-outline rounded-xs p-0.5"
              >
                {['auto', 'custom'].map((mode) => {
                  const active = (constants.pressureFactorMode || 'auto') === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => updateConstant('pressureFactorMode', mode)}
                      className={`px-1.5 py-0.5 rounded-[2px] font-label text-[10px] font-semibold transition-colors ${
                        active
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                      }`}
                    >
                      {mode === 'auto' ? 'Auto' : 'Custom'}
                    </button>
                  );
                })}
              </div>
            </div>
            {constants.pressureFactorMode === 'custom' ? (
              <div className="flex items-center bg-surface border border-tertiary/60 rounded-xs px-sm py-xs focus-within:border-tertiary gap-xs">
                <input
                  type="number"
                  step="0.0001"
                  min="0.01"
                  value={constants.customPressureFactor ?? 2.0183}
                  onChange={(e) =>
                    updateConstant('customPressureFactor', e.target.value)
                  }
                  className="w-full border-0 p-0 bg-transparent font-mono text-mono-md text-on-tertiary-container focus:ring-0 tabular-nums"
                />
                <span className="font-mono text-[10px] text-on-tertiary-container shrink-0">
                  override
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-between bg-surface border border-outline rounded-xs px-sm py-xs">
                <span className="font-mono text-mono-md text-on-surface tabular-nums">
                  {meterSizing.pressureFactor.toFixed(4)}
                </span>
                <span className="font-mono text-[10px] text-on-surface-variant">
                  (P + Pb) / Pb
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Per-Run Meter Sizing Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-lg">
          {meterSizing.runs.map((run) => {
            const rawRun = meterRuns.find((r) => r.id === run.id) || {};
            const hasRunOverride =
              rawRun.customLinePressurePsig != null ||
              rawRun.customPressureFactor != null;
            const isExpanded = Boolean(expandedRunIds[run.id] || hasRunOverride);
            const pfBadge = getPfBadge(run.pfSource);
            const lpBadge = getLinePBadge(run.linePSource);

            return (
              <div
                key={run.id}
                className="border border-outline rounded p-lg flex flex-col gap-md bg-surface"
              >
                <div className="flex flex-wrap items-center justify-between gap-sm border-b border-outline pb-sm">
                  <div className="flex items-center gap-sm flex-wrap">
                    <h3 className="font-headline text-headline-md text-on-surface">
                      Run {run.index} — {run.label}
                    </h3>
                    <span className="font-mono text-mono-md text-primary bg-primary-container px-sm py-xs rounded-xs tabular-nums">
                      {run.stdFlowM3Hr.toLocaleString()} m³/hr
                    </span>
                  </div>

                  {/* Bidirectional Per-Run Meter Type Toggle */}
                  <div
                    role="radiogroup"
                    aria-label={`Meter type for Run ${run.index}`}
                    className="inline-flex items-center gap-0.5 bg-surface-container-low border border-outline rounded-xs p-0.5"
                  >
                    {METER_TYPE_OPTIONS.map((opt) => {
                      const active = (run.meterType || 'turbine') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setRunMeterType(run.id, opt.id)}
                          className={`px-2 py-0.5 rounded-[2px] font-label text-[11px] transition-colors ${
                            active
                              ? 'bg-primary text-on-primary font-semibold'
                              : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-sm">
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-body text-body-sm text-on-surface-variant flex items-center gap-xs">
                      <span>Line Pressure</span>
                      <span
                        className={`px-1 py-0 rounded-[2px] border font-mono text-[9px] font-semibold ${lpBadge.cls}`}
                      >
                        {lpBadge.text}
                      </span>
                    </dt>
                    <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                      {run.linePressurePsia.toFixed(2)} psia
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-body text-body-sm text-on-surface-variant flex items-center gap-xs">
                      <span>Pressure Factor</span>
                      <span
                        className={`px-1 py-0 rounded-[2px] border font-mono text-[9px] font-semibold ${pfBadge.cls}`}
                      >
                        {pfBadge.text}
                      </span>
                    </dt>
                    <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                      {run.pressureFactor.toFixed(4)}
                    </dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="font-body text-body-sm text-on-surface-variant">
                      Equivalent Line Flow
                    </dt>
                    <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                      {run.equivalentLineFlow.toFixed(2)} m³/hr
                    </dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="font-body text-body-sm text-on-surface-variant">
                      {run.loadFactorPct}% Rec. Capacity
                    </dt>
                    <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                      {run.recommendedCapacity.toFixed(2)} m³/hr
                    </dd>
                  </div>
                </dl>

                {/* Optional Per-Run Pressure / PF Override */}
                <div className="bg-surface-container-low border border-outline rounded-xs px-sm py-xs flex flex-col gap-xs">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => toggleRunOverride(run.id)}
                      className="inline-flex items-center gap-xs font-label text-[11px] text-on-surface-variant hover:text-primary transition-colors"
                    >
                      <span
                        className="material-symbols-outlined text-body-md transition-transform"
                        style={{
                          transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                        }}
                      >
                        expand_more
                      </span>
                      <span>Per-Run P / PF Override</span>
                    </button>

                    {hasRunOverride && (
                      <button
                        type="button"
                        onClick={() =>
                          updateMeterRun(run.id, {
                            customLinePressurePsig: null,
                            customPressureFactor: null,
                          })
                        }
                        className="font-label text-[10px] font-semibold text-primary hover:underline"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="grid grid-cols-2 gap-sm pt-xs border-t border-outline">
                      <label className="flex flex-col gap-0.5">
                        <span className="font-label text-[10px] text-on-surface-variant">
                          Line Press. (psig)
                        </span>
                        <input
                          type="number"
                          step="any"
                          placeholder={`${meterSizing.meterLinePressurePsig}`}
                          value={
                            rawRun.customLinePressurePsig != null
                              ? rawRun.customLinePressurePsig
                              : ''
                          }
                          onChange={(e) =>
                            updateMeterRun(run.id, {
                              customLinePressurePsig:
                                e.target.value === '' ? null : Number(e.target.value),
                            })
                          }
                          className="w-full bg-surface border border-outline rounded-xs px-xs py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0 tabular-nums"
                        />
                      </label>

                      <label className="flex flex-col gap-0.5">
                        <span className="font-label text-[10px] text-on-surface-variant">
                          Custom PF
                        </span>
                        <input
                          type="number"
                          step="0.0001"
                          min="0.01"
                          placeholder={run.pressureFactor.toFixed(4)}
                          value={
                            rawRun.customPressureFactor != null
                              ? rawRun.customPressureFactor
                              : ''
                          }
                          onChange={(e) =>
                            updateMeterRun(run.id, {
                              customPressureFactor:
                                e.target.value === '' ? null : Number(e.target.value),
                            })
                          }
                          className="w-full bg-surface border border-outline rounded-xs px-xs py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0 tabular-nums"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Capacity Exceeded Warning (Diaphragm/Rotary > 100 m³/hr or Turbine > 6500 m³/hr) */}
                {run.exceedsTypeCapacity && (
                  <div
                    role="alert"
                    className="rounded-xs border border-amber-300 bg-amber-50 px-sm py-xs flex flex-wrap items-center justify-between gap-xs text-[11px] text-amber-900"
                  >
                    <div className="flex items-start gap-xs min-w-0">
                      <span className="material-symbols-outlined text-body-md text-amber-700 shrink-0">
                        warning
                      </span>
                      <span>
                        Rec. capacity ({run.recommendedCapacity.toFixed(1)} m³/hr) exceeds max{' '}
                        {run.selectedMeter.familyLabel} ({run.rating} = {run.maxFlow} m³/hr).
                        {run.meterType !== 'turbine'
                          ? ' Switch this run to Turbine or split the load.'
                          : ' Consider splitting into parallel runs.'}
                      </span>
                    </div>
                    {run.meterType !== 'turbine' && (
                      <button
                        type="button"
                        onClick={() => setRunMeterType(run.id, 'turbine')}
                        className="px-2 py-0.5 rounded-xs bg-amber-600 text-white hover:bg-amber-700 font-label text-[10px] font-semibold shrink-0 transition-colors"
                      >
                        Switch to Turbine
                      </button>
                    )}
                  </div>
                )}

                {/* Low-Flow Tip when Turbine is selected for very low flows (< 16 m³/hr) */}
                {!run.exceedsTypeCapacity && run.isLowFlowForTurbine && (
                  <div className="rounded-xs border border-outline bg-surface-container-low px-sm py-xs flex flex-wrap items-center justify-between gap-xs text-[11px] text-on-surface-variant">
                    <span className="inline-flex items-center gap-xs">
                      <span className="material-symbols-outlined text-body-sm text-primary">
                        tips_and_updates
                      </span>
                      Low flow detected — Diaphragm or Rotary meter recommended.
                    </span>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setRunMeterType(run.id, 'diaphragm')}
                        className="px-1.5 py-0.5 rounded-xs border border-outline bg-surface hover:border-primary hover:text-primary font-label text-[10px]"
                      >
                        Diaphragm
                      </button>
                      <button
                        type="button"
                        onClick={() => setRunMeterType(run.id, 'rotary')}
                        className="px-1.5 py-0.5 rounded-xs border border-outline bg-surface hover:border-primary hover:text-primary font-label text-[10px]"
                      >
                        Rotary
                      </button>
                    </div>
                  </div>
                )}

                {/* Selected Meter Bar: single readout when 1 size, segmented pills when multiple sizes */}
                {run.availableSizes && run.availableSizes.length > 1 ? (
                  <div className="bg-secondary-container border border-outline rounded-xs p-sm flex flex-wrap items-center justify-between gap-sm">
                    <div className="flex flex-col">
                      <span className="font-label text-label-md text-on-secondary-container">
                        Selected Meter
                      </span>
                      <span className="font-body text-[11px] text-on-secondary-container/75">
                        {run.selectedMeter.familyLabel} · {run.availableSizes.length} pipe sizes
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-xs">
                      <div
                        role="radiogroup"
                        aria-label={`Select pipe size for ${run.label} ${run.rating}`}
                        className="inline-flex items-center gap-xs flex-wrap"
                      >
                        {run.availableSizes.map((sz) => {
                          const isActive = run.selectedPipeSize === sz;
                          const isHeaderMatch = run.headerMatchSize === sz;
                          const szLabel = formatMeterSizeLabel(sz);
                          return (
                            <button
                              key={sz}
                              type="button"
                              role="radio"
                              aria-checked={isActive}
                              onClick={() => setRunMeterPipeSize(run.id, sz)}
                              title={
                                isHeaderMatch
                                  ? `Matches ${szLabel} Regulator Outlet Header (3D: ${
                                      sz * run.selectedMeter.straightBeforeD
                                    }", 5D: ${sz * run.selectedMeter.straightAfterD}")`
                                  : `Select ${szLabel} ${run.rating} (3D: ${
                                      sz * run.selectedMeter.straightBeforeD
                                    }", 5D: ${sz * run.selectedMeter.straightAfterD}")`
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xs border text-mono-sm transition-all ${
                                isActive
                                  ? 'bg-emerald-600 text-white border-emerald-600 font-mono font-semibold shadow-sm'
                                  : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-50 font-mono dark:bg-surface dark:text-emerald-300 dark:border-emerald-800'
                              }`}
                            >
                              <span>{`${szLabel} ${run.rating}`}</span>
                              {isHeaderMatch && (
                                <span
                                  className={`px-1 py-0 rounded-[2px] font-label text-[9px] leading-tight ${
                                    isActive
                                      ? 'bg-white/20 text-white'
                                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                                  }`}
                                >
                                  Matches {szLabel} Header
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <span className="font-mono text-[11px] text-on-secondary-container/80">
                        {run.selectedMeter.familyLabel} ({run.ansiClass})
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="bg-secondary-container border border-outline rounded-xs p-sm flex items-center justify-between gap-sm">
                    <span className="font-label text-label-md text-on-secondary-container">
                      Selected Meter
                    </span>
                    <span className="font-mono text-mono-md text-on-secondary-container tabular-nums">
                      {run.selectedMeter.displayLabel}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between text-body-sm text-on-surface-variant pt-xs border-t border-outline">
                  <span>Straight Pipe Lengths:</span>
                  <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                    {run.straightPipeSummary}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </article>
  );
}
