import React, { useState } from 'react';
import { useCmsStore } from '../../store/useCmsStore';
import { REGULATOR_BRANDS } from '../../engine/regulatorCatalog';
import { METER_TYPE_OPTIONS } from '../../engine/meterCatalog';

export default function GivenDataSidebar() {
  const meterRuns = useCmsStore((s) => s.meterRuns);
  const sourcePressure = useCmsStore((s) => s.sourcePressure);
  const reqPressure = useCmsStore((s) => s.reqPressure);
  const constants = useCmsStore((s) => s.constants);
  const regulatorBrand = useCmsStore((s) => s.regulatorBrand);
  const calcResults = useCmsStore((s) => s.calcResults);

  const addMeterRun = useCmsStore((s) => s.addMeterRun);
  const updateMeterRun = useCmsStore((s) => s.updateMeterRun);
  const setRunMeterType = useCmsStore((s) => s.setRunMeterType);
  const removeMeterRun = useCmsStore((s) => s.removeMeterRun);
  const setSourcePressure = useCmsStore((s) => s.setSourcePressure);
  const setReqPressure = useCmsStore((s) => s.setReqPressure);
  const setRegulatorBrand = useCmsStore((s) => s.setRegulatorBrand);
  const updateConstant = useCmsStore((s) => s.updateConstant);
  const resetP1ToAuto = useCmsStore((s) => s.resetP1ToAuto);
  const resetP2ToAuto = useCmsStore((s) => s.resetP2ToAuto);
  const resetMeterLinePToAuto = useCmsStore((s) => s.resetMeterLinePToAuto);
  const resetInputs = useCmsStore((s) => s.resetInputs);
  const syncToSimulator = useCmsStore((s) => s.syncToSimulator);

  const [constantsOpen, setConstantsOpen] = useState(false);

  return (
    <aside
      style={{ width: '360px' }}
      className="w-full lg:shrink-0 bg-surface border-r border-outline flex flex-col justify-between"
    >
      <div className="p-lg flex flex-col gap-lg overflow-y-auto">
        {/* Section Header */}
        <div className="flex items-center justify-between border-b border-outline pb-md">
          <div className="flex items-center gap-sm">
            <span
              className="material-symbols-outlined text-headline-md text-primary"
              aria-hidden="true"
            >
              tune
            </span>
            <h1 className="font-headline text-headline-md text-on-surface">
              Given Data
            </h1>
          </div>
          <button
            id="btn-reset-inputs"
            type="button"
            onClick={resetInputs}
            className="font-label text-label-md text-on-surface-variant hover:text-primary transition-colors"
          >
            Reset
          </button>
        </div>

        {/* 1. Total Load (Read-only auto-summed highlight box) */}
        <div className="bg-primary-container border border-outline rounded p-md flex items-center justify-between">
          <div>
            <span className="font-label text-label-sm uppercase text-on-primary-container block">
              Total Load (Auto-Sum)
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              Sum of active meter runs
            </span>
          </div>
          <div className="flex items-baseline gap-xs">
            <span
              id="total-load-display"
              className="font-mono text-mono-xl text-on-primary-container tabular-nums"
            >
              {Math.round(calcResults.totalLoad)}
            </span>
            <span className="font-mono text-mono-sm text-on-primary-container">
              m³/hr
            </span>
          </div>
        </div>

        {/* 2. Meter Runs Breakdown */}
        <div className="flex flex-col gap-sm">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-md text-on-surface">
              Meter Runs Breakdown
            </span>
            <button
              id="btn-add-run"
              type="button"
              onClick={addMeterRun}
              className="inline-flex items-center gap-xs font-label text-label-sm text-primary hover:text-on-primary-container"
            >
              <span
                className="material-symbols-outlined text-body-md"
                aria-hidden="true"
              >
                add
              </span>
              Add Meter Run
            </button>
          </div>

          <div id="meter-runs-list" className="flex flex-col gap-sm">
            {meterRuns.map((run, idx) => {
              const activeMeterType = run.meterType || 'turbine';
              return (
                <div
                  key={run.id}
                  className="flex flex-col gap-xs bg-surface-container-low border border-outline rounded-sm p-xs pl-sm"
                >
                  <div className="flex items-center gap-sm">
                    <input
                      type="text"
                      value={run.label}
                      onChange={(e) =>
                        updateMeterRun(run.id, { label: e.target.value })
                      }
                      aria-label={`Run ${idx + 1} label`}
                      className="w-24 border-0 bg-transparent p-0 font-label text-label-md text-on-surface focus:ring-0"
                    />
                    <div className="flex-1 flex items-center bg-surface border border-outline rounded-xs focus-within:border-primary overflow-hidden">
                      <input
                        type="number"
                        value={run.flow}
                        min="0"
                        onChange={(e) =>
                          updateMeterRun(run.id, {
                            flow: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        aria-label={`Run ${idx + 1} flow rate`}
                        className="w-full border-0 bg-transparent px-sm py-xs font-mono text-mono-md text-on-surface text-right tabular-nums focus:ring-0"
                      />
                      <span className="font-mono text-mono-sm text-on-surface-variant bg-surface-container px-sm py-xs border-l border-outline">
                        m³/hr
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={meterRuns.length <= 1}
                      onClick={() => removeMeterRun(run.id)}
                      aria-label={`Remove Run ${idx + 1}`}
                      className={`p-xs transition-colors ${
                        meterRuns.length <= 1
                          ? 'text-outline cursor-not-allowed'
                          : 'text-muted hover:text-error'
                      }`}
                    >
                      <span
                        className="material-symbols-outlined text-body-md"
                        aria-hidden="true"
                      >
                        close
                      </span>
                    </button>
                  </div>

                  {/* Per-Run Meter Type Selector: Turbine | Diaphragm | Rotary */}
                  <div className="flex items-center justify-between gap-xs pr-xs">
                    <span className="font-label text-[10px] uppercase text-on-surface-variant">
                      Meter Type
                    </span>
                    <div
                      role="radiogroup"
                      aria-label={`Run ${idx + 1} meter type`}
                      className="inline-flex items-center gap-0.5 bg-surface border border-outline rounded-xs p-0.5"
                    >
                      {METER_TYPE_OPTIONS.map((opt) => {
                        const isActive = activeMeterType === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={isActive}
                            onClick={() => setRunMeterType(run.id, opt.id)}
                            className={`px-1.5 py-0.5 rounded-[2px] font-label text-[10px] transition-colors ${
                              isActive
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
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. Source Pressure & 4. Required Pressure */}
        <div className="grid grid-cols-1 gap-md">
          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-md text-on-surface">
              Source Pressure (Outlet of DRS)
            </span>
            <div className="flex items-center bg-surface border border-outline rounded-sm focus-within:border-primary focus-within:ring-1 focus-within:ring-primary overflow-hidden">
              <input
                id="input-source-pressure"
                type="number"
                value={sourcePressure}
                min="5"
                max="300"
                onChange={(e) => setSourcePressure(e.target.value)}
                className="w-full border-0 bg-transparent px-md py-sm font-mono text-mono-md text-on-surface tabular-nums focus:ring-0"
              />
              <span className="font-mono text-mono-sm text-on-surface-variant bg-surface-container px-sm py-xs mr-xs rounded-xs shrink-0">
                psig
              </span>
            </div>
          </label>

          <label className="flex flex-col gap-xs">
            <span className="font-label text-label-md text-on-surface">
              Required Pressure
            </span>
            <div className="flex items-center bg-surface border border-outline rounded-sm focus-within:border-primary focus-within:ring-1 focus-within:ring-primary overflow-hidden">
              <input
                id="input-req-pressure"
                type="number"
                value={reqPressure}
                min="1"
                max="150"
                onChange={(e) => setReqPressure(e.target.value)}
                className="w-full border-0 bg-transparent px-md py-sm font-mono text-mono-md text-on-surface tabular-nums focus:ring-0"
              />
              <span className="font-mono text-mono-sm text-on-surface-variant bg-surface-container px-sm py-xs mr-xs rounded-xs shrink-0">
                psig
              </span>
            </div>
          </label>
        </div>

        {/* 5. Collapsible Accordion: Engineering Constants */}
        <div className="border border-outline rounded-sm bg-surface-container-low overflow-hidden">
          <button
            id="accordion-constants-btn"
            type="button"
            aria-expanded={constantsOpen}
            aria-controls="accordion-constants-panel"
            onClick={() => setConstantsOpen((v) => !v)}
            className="w-full px-md py-sm flex items-center justify-between text-left hover:bg-surface-container transition-colors"
          >
            <span className="font-label text-label-md text-on-surface">
              Engineering Constants
            </span>
            <span
              className="material-symbols-outlined text-headline-md text-on-surface-variant transition-transform duration-state-change"
              style={{ transform: constantsOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
              aria-hidden="true"
            >
              expand_more
            </span>
          </button>

          {constantsOpen && (
            <div
              id="accordion-constants-panel"
              className="border-t border-outline p-md bg-surface grid grid-cols-2 gap-sm"
            >
              <label className="col-span-2 flex flex-col gap-xs">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Min Operating Press. (Inlet Pipe)
                </span>
                <div className="flex items-center border border-outline rounded-xs px-sm py-xs focus-within:border-primary">
                  <input
                    id="const-min-p"
                    type="number"
                    step="any"
                    value={constants.minOperatingPressurePsig ?? constants.minOperatingPressure}
                    onChange={(e) =>
                      updateConstant('minOperatingPressurePsig', e.target.value)
                    }
                    className="w-full border-0 p-0 font-mono text-mono-sm text-on-surface focus:ring-0 tabular-nums"
                  />
                  <span className="font-mono text-mono-sm text-on-surface-variant shrink-0">
                    psig
                  </span>
                </div>
              </label>

              <div className="col-span-2 flex flex-col gap-xs">
                <div className="flex items-center justify-between gap-xs">
                  <label
                    htmlFor="const-reg-p1"
                    className="font-label text-label-sm text-on-surface-variant"
                  >
                    Regulator Inlet Press. (P1)
                  </label>
                  {constants.isP1Custom ? (
                    <div className="inline-flex items-center gap-xs">
                      <span className="px-1.5 py-0.5 rounded-xs bg-tertiary-container text-on-tertiary-container font-mono text-[10px] font-semibold">
                        Custom
                      </span>
                      <button
                        type="button"
                        onClick={resetP1ToAuto}
                        title="Re-link P1 to Min Operating Pressure"
                        className="px-1.5 py-0.5 rounded-xs bg-surface-container hover:bg-primary-container text-primary font-label text-[10px] font-semibold transition-colors"
                      >
                        Auto
                      </button>
                    </div>
                  ) : (
                    <span
                      title="Auto-synced with Min Operating Pressure"
                      className="px-1.5 py-0.5 rounded-xs bg-primary-container text-on-primary-container font-label text-[10px] font-semibold"
                    >
                      Auto
                    </span>
                  )}
                </div>
                <div className="flex items-center border border-outline rounded-xs px-sm py-xs focus-within:border-primary">
                  <input
                    id="const-reg-p1"
                    type="number"
                    step="any"
                    value={
                      constants.regulatorP1Psig ??
                      constants.minOperatingPressurePsig ??
                      constants.minOperatingPressure
                    }
                    onChange={(e) => updateConstant('regulatorP1Psig', e.target.value)}
                    className="w-full border-0 p-0 font-mono text-mono-sm text-on-surface focus:ring-0 tabular-nums"
                  />
                  <span className="font-mono text-mono-sm text-on-surface-variant shrink-0">
                    psig
                  </span>
                </div>
              </div>

              <div className="col-span-2 flex flex-col gap-xs">
                <div className="flex items-center justify-between gap-xs">
                  <label
                    htmlFor="const-reg-p2"
                    className="font-label text-label-sm text-on-surface-variant"
                  >
                    Regulator Outlet Press. (P2)
                  </label>
                  {constants.isP2Custom ? (
                    <div className="inline-flex items-center gap-xs">
                      <span className="px-1.5 py-0.5 rounded-xs bg-tertiary-container text-on-tertiary-container font-mono text-[10px] font-semibold">
                        Custom
                      </span>
                      <button
                        type="button"
                        onClick={resetP2ToAuto}
                        title="Re-link P2 to Required Pressure"
                        className="px-1.5 py-0.5 rounded-xs bg-surface-container hover:bg-primary-container text-primary font-label text-[10px] font-semibold transition-colors"
                      >
                        Auto
                      </button>
                    </div>
                  ) : (
                    <span
                      title="Auto-synced with Required Pressure"
                      className="px-1.5 py-0.5 rounded-xs bg-primary-container text-on-primary-container font-label text-[10px] font-semibold"
                    >
                      Auto
                    </span>
                  )}
                </div>
                <div className="flex items-center border border-outline rounded-xs px-sm py-xs focus-within:border-primary">
                  <input
                    id="const-reg-p2"
                    type="number"
                    step="any"
                    value={constants.regulatorP2Psig ?? reqPressure}
                    onChange={(e) => updateConstant('regulatorP2Psig', e.target.value)}
                    className="w-full border-0 p-0 font-mono text-mono-sm text-on-surface focus:ring-0 tabular-nums"
                  />
                  <span className="font-mono text-mono-sm text-on-surface-variant shrink-0">
                    psig
                  </span>
                </div>
              </div>

              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Limiting Velocity
                </span>
                <div className="flex items-center border border-outline rounded-xs px-sm py-xs focus-within:border-primary">
                  <input
                    id="const-max-v"
                    type="number"
                    value={constants.limitingVelocity}
                    onChange={(e) =>
                      updateConstant('limitingVelocity', e.target.value)
                    }
                    className="w-full border-0 p-0 font-mono text-mono-sm text-on-surface focus:ring-0 tabular-nums"
                  />
                  <span className="font-mono text-mono-sm text-on-surface-variant">
                    ft/s
                  </span>
                </div>
              </label>

              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Safety Margin
                </span>
                <div className="flex items-center border border-outline rounded-xs px-sm py-xs focus-within:border-primary">
                  <input
                    id="const-margin"
                    type="number"
                    step="0.1"
                    value={constants.safetyMargin}
                    onChange={(e) =>
                      updateConstant('safetyMargin', e.target.value)
                    }
                    className="w-full border-0 p-0 font-mono text-mono-sm text-on-surface focus:ring-0 tabular-nums"
                  />
                  <span className="font-mono text-mono-sm text-on-surface-variant">
                    x
                  </span>
                </div>
              </label>

              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Specific Gravity
                </span>
                <div className="flex items-center border border-outline rounded-xs px-sm py-xs focus-within:border-primary">
                  <input
                    id="const-sg"
                    type="number"
                    step="0.0001"
                    value={constants.specificGravity}
                    onChange={(e) =>
                      updateConstant('specificGravity', e.target.value)
                    }
                    className="w-full border-0 p-0 font-mono text-mono-sm text-on-surface focus:ring-0 tabular-nums"
                  />
                </div>
              </label>

              <label className="col-span-2 flex flex-col gap-xs">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Regulator Brand
                </span>
                <select
                  id="const-regulator-brand"
                  value={regulatorBrand || 'fisher_ezr'}
                  onChange={(e) => setRegulatorBrand(e.target.value)}
                  className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-1 font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                >
                  {REGULATOR_BRANDS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="col-span-2 flex flex-col gap-xs">
                <div className="flex items-center justify-between gap-1">
                  <label
                    htmlFor="const-c1"
                    className="font-label text-label-sm text-on-surface-variant"
                  >
                    Valve Coeff. C1
                  </label>
                  <div
                    role="radiogroup"
                    aria-label="Valve Coeff C1 mode"
                    className="inline-flex items-center gap-0.5 bg-surface-container-low border border-outline rounded-xs p-0.5"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={constants.c1Mode !== 'table'}
                      onClick={() => updateConstant('c1Mode', 'fixed')}
                      className={`px-1.5 py-0.5 rounded-[2px] font-mono text-[9px] font-semibold transition-colors ${
                        constants.c1Mode !== 'table'
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      Fixed
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={constants.c1Mode === 'table'}
                      onClick={() => updateConstant('c1Mode', 'table')}
                      className={`px-1.5 py-0.5 rounded-[2px] font-mono text-[9px] font-semibold transition-colors ${
                        constants.c1Mode === 'table'
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      Table Auto
                    </button>
                  </div>
                </div>
                {constants.c1Mode === 'table' ? (
                  <div className="flex items-center justify-between border border-outline rounded-xs px-sm py-xs bg-surface-container-low">
                    <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                      {calcResults?.regulatorSizing?.modelC1 ?? calcResults?.regulatorSizing?.tableC1 ?? 35}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-xs bg-primary-container text-on-primary-container font-label text-[10px] font-semibold">
                      Auto
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center border border-outline rounded-xs px-sm py-xs focus-within:border-primary">
                    <input
                      id="const-c1"
                      type="number"
                      step="0.1"
                      value={constants.valveCoeffC1 ?? constants.valveC1 ?? 35}
                      onChange={(e) => updateConstant('valveCoeffC1', e.target.value)}
                      className="w-full border-0 p-0 font-mono text-mono-sm text-on-surface focus:ring-0 tabular-nums"
                    />
                  </div>
                )}
              </div>

              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Max Meter Load
                </span>
                <div className="flex items-center border border-outline rounded-xs px-sm py-xs focus-within:border-primary">
                  <input
                    id="const-load-factor"
                    type="number"
                    value={constants.maxMeterLoadFactor}
                    onChange={(e) =>
                      updateConstant('maxMeterLoadFactor', e.target.value)
                    }
                    className="w-full border-0 p-0 font-mono text-mono-sm text-on-surface focus:ring-0 tabular-nums"
                  />
                  <span className="font-mono text-mono-sm text-on-surface-variant">
                    %
                  </span>
                </div>
              </label>

              <div className="col-span-2 flex flex-col gap-xs pt-xs border-t border-outline">
                <div className="flex items-center justify-between gap-xs">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    SSV Sensing Line Factor
                  </span>
                  <span className="font-mono text-mono-sm text-primary tabular-nums">
                    {calcResults.regulatorSizing.sensingLineFactor}D = {calcResults.regulatorSizing.sensingLineInches}&quot;
                  </span>
                </div>
                <div
                  role="radiogroup"
                  aria-label="SSV Sensing Line Factor"
                  className="grid grid-cols-4 gap-xs"
                >
                  {[4, 5, 7, 10].map((factor) => {
                    const active = (Number(constants.sensingLineFactor) || 10) === factor;
                    return (
                      <button
                        key={factor}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => updateConstant('sensingLineFactor', factor)}
                        className={`py-xs rounded-xs border font-mono text-mono-sm transition-colors ${
                          active
                            ? 'bg-primary text-on-primary border-primary font-semibold'
                            : 'bg-surface-container-low text-on-surface-variant border-outline hover:border-primary hover:text-on-surface'
                        }`}
                      >
                        {factor}D
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Global Metering Pressure & Pressure Factor (PF) Controls */}
              <div className="col-span-2 flex flex-col gap-sm pt-sm border-t border-outline">
                <span className="font-label text-label-sm uppercase text-on-surface-variant">
                  Metering Pressure &amp; PF
                </span>

                <div className="flex flex-col gap-xs">
                  <div className="flex items-center justify-between gap-xs">
                    <label
                      htmlFor="const-meter-line-p"
                      className="font-label text-label-sm text-on-surface-variant"
                    >
                      Meter Line Press.
                    </label>
                    {constants.isMeterLinePCustom ? (
                      <div className="inline-flex items-center gap-xs">
                        <span className="px-1.5 py-0.5 rounded-xs bg-tertiary-container text-on-tertiary-container font-mono text-[10px] font-semibold">
                          Custom
                        </span>
                        <button
                          type="button"
                          onClick={resetMeterLinePToAuto}
                          title="Re-link Meter Line Pressure to Required Pressure"
                          className="px-1.5 py-0.5 rounded-xs bg-surface-container hover:bg-primary-container text-primary font-label text-[10px] font-semibold transition-colors"
                        >
                          Auto
                        </button>
                      </div>
                    ) : (
                      <span
                        title="Auto-synced with Required Pressure"
                        className="px-1.5 py-0.5 rounded-xs bg-primary-container text-on-primary-container font-label text-[10px] font-semibold"
                      >
                        Auto
                      </span>
                    )}
                  </div>
                  <div className="flex items-center border border-outline rounded-xs px-sm py-xs focus-within:border-primary">
                    <input
                      id="const-meter-line-p"
                      type="number"
                      step="any"
                      value={constants.meterLinePressurePsig ?? reqPressure}
                      onChange={(e) =>
                        updateConstant('meterLinePressurePsig', e.target.value)
                      }
                      className="w-full border-0 p-0 font-mono text-mono-sm text-on-surface focus:ring-0 tabular-nums"
                    />
                    <span className="font-mono text-mono-sm text-on-surface-variant shrink-0">
                      psig
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-xs">
                  <div className="flex items-center justify-between gap-xs">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Pressure Factor (PF)
                    </span>
                    <span className="font-mono text-mono-sm text-primary tabular-nums">
                      {calcResults.meterSizing.pressureFactor.toFixed(4)}
                    </span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Pressure Factor Mode"
                    className="grid grid-cols-2 gap-xs"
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
                          className={`py-xs rounded-xs border font-label text-label-sm transition-colors ${
                            active
                              ? 'bg-primary text-on-primary border-primary font-semibold'
                              : 'bg-surface-container-low text-on-surface-variant border-outline hover:border-primary hover:text-on-surface'
                          }`}
                        >
                          {mode === 'auto' ? 'Auto PF' : 'Custom PF'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {constants.pressureFactorMode === 'custom' && (
                  <label className="flex flex-col gap-xs">
                    <span className="font-label text-label-sm text-on-surface-variant">
                      Custom Global PF
                    </span>
                    <div className="flex items-center border border-tertiary/60 bg-tertiary-container/30 rounded-xs px-sm py-xs focus-within:border-tertiary">
                      <input
                        id="const-custom-pf"
                        type="number"
                        step="0.0001"
                        min="0.01"
                        value={constants.customPressureFactor ?? 2.0183}
                        onChange={(e) =>
                          updateConstant('customPressureFactor', e.target.value)
                        }
                        className="w-full border-0 p-0 bg-transparent font-mono text-mono-sm text-on-surface focus:ring-0 tabular-nums"
                      />
                    </div>
                  </label>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Active Engineering Warnings (if any) */}
        {calcResults.warnings.length > 0 && (
          <div className="bg-tertiary-container border border-tertiary/40 rounded-sm p-md flex flex-col gap-xs">
            <div className="flex items-center gap-xs text-on-tertiary-container">
              <span className="material-symbols-outlined text-body-md">
                warning
              </span>
              <span className="font-label text-label-sm uppercase">
                Design Notices
              </span>
            </div>
            {calcResults.warnings.map((w, idx) => (
              <p
                key={idx}
                className="font-body text-body-sm text-on-tertiary-container"
              >
                {w}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Sticky Bottom Action */}
      <div className="p-lg border-t border-outline bg-surface sticky bottom-0">
        <button
          type="button"
          onClick={() => syncToSimulator(true)}
          className="w-full inline-flex items-center justify-center gap-sm px-lg py-md rounded-sm bg-primary text-on-primary hover:bg-on-primary-container transition-colors duration-state-change"
        >
          <span className="font-label text-label-lg">
            Generate Live P&amp;ID Simulation
          </span>
          <span
            className="material-symbols-outlined text-headline-md"
            aria-hidden="true"
          >
            arrow_forward
          </span>
        </button>
      </div>
    </aside>
  );
}
