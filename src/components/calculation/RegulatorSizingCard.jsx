import React, { useState } from 'react';
import { useCmsStore } from '../../store/useCmsStore';
import { REGULATOR_BRANDS, getBrandById } from '../../engine/regulatorCatalog';

export default function RegulatorSizingCard() {
  const regulatorBrand = useCmsStore((s) => s.regulatorBrand);
  const constants = useCmsStore((s) => s.constants);
  const reqPressure = useCmsStore((s) => s.reqPressure);
  const setRegulatorBrand = useCmsStore((s) => s.setRegulatorBrand);
  const updateConstant = useCmsStore((s) => s.updateConstant);
  const resetP1ToAuto = useCmsStore((s) => s.resetP1ToAuto);
  const resetP2ToAuto = useCmsStore((s) => s.resetP2ToAuto);
  const { regulatorSizing, pipeSizing } = useCmsStore((s) => s.calcResults);

  const [showRefTable, setShowRefTable] = useState(false);

  const currentBrand = getBrandById(regulatorBrand);
  const sel = regulatorSizing.selectedRegulator;
  const c1Mode = regulatorSizing.c1Mode === 'table' ? 'table' : 'fixed';
  const loadPct = Number(regulatorSizing.regulatorLoadPct ?? sel.utilizationPct ?? 0);
  const loadStatus =
    regulatorSizing.loadStatus ||
    (loadPct > 95 || regulatorSizing.isOversized
      ? 'red'
      : loadPct >= 20 && loadPct <= 80
      ? 'green'
      : 'amber');
  const loadBadgeStyle =
    loadStatus === 'green'
      ? { backgroundColor: '#ECFDF5', color: '#047857', borderColor: '#A7F3D0' }
      : loadStatus === 'amber'
      ? { backgroundColor: '#FFFBEB', color: '#B45309', borderColor: '#FDE68A' }
      : { backgroundColor: '#FEF2F2', color: '#B91C1C', borderColor: '#FECACA' };
  const fixedC1Val = regulatorSizing.fixedC1 ?? regulatorSizing.standardC1 ?? 35;
  const effectiveC1Val = regulatorSizing.effectiveC1 ?? regulatorSizing.c1;

  return (
    <article className="bg-surface border border-outline rounded overflow-hidden">
      <header className="px-lg py-md border-b border-outline flex flex-wrap items-center justify-between gap-md">
        <div className="flex items-center gap-sm">
          <span
            className="material-symbols-outlined text-headline-md text-primary"
            aria-hidden="true"
          >
            speed
          </span>
          <h2 className="font-headline text-headline-md text-on-surface">
            2. Regulator Sizing (Cg &amp; Sensing Line)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-sm">
          {/* 3-Way Official Standard Regulator Brand Pill Group */}
          <div
            role="radiogroup"
            aria-label="Regulator Brand"
            className="inline-flex items-center gap-0.5 bg-surface-container-low border border-outline rounded-xs p-0.5"
          >
            {REGULATOR_BRANDS.map((b) => {
              const active = currentBrand.id === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setRegulatorBrand(b.id)}
                  className={`px-sm py-1 rounded-[2px] font-label text-label-sm transition-colors ${
                    active
                      ? 'bg-primary text-on-primary font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                  }`}
                >
                  {b.name}
                </button>
              );
            })}
          </div>

          <span
            role="status"
            className={`inline-flex items-center gap-xs px-md py-xs rounded-full ${
              regulatorSizing.isCritical
                ? 'bg-tertiary-container text-on-tertiary-container'
                : 'bg-secondary-container text-on-secondary-container'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                regulatorSizing.isCritical
                  ? 'bg-process-caution'
                  : 'bg-process-regulated'
              }`}
              aria-hidden="true"
            />
            <span className="font-label text-label-sm">
              {regulatorSizing.flowRegime}
            </span>
          </span>
        </div>
      </header>

      <div className="p-lg flex flex-col gap-lg">
        {/* Inline Decoupled Regulator P1 & P2 Pressure Bar */}
        <div className="border border-outline rounded-sm p-md bg-surface-container-low grid grid-cols-1 md:grid-cols-3 gap-md items-center">
          <div className="flex flex-col gap-xs">
            <div className="flex items-center justify-between gap-xs">
              <label
                htmlFor="reg-card-p1"
                className="font-label text-label-sm uppercase text-on-surface-variant"
              >
                Regulator Inlet (P1)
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
                id="reg-card-p1"
                type="number"
                step="any"
                value={regulatorSizing.p1Psig}
                onChange={(e) => updateConstant('regulatorP1Psig', e.target.value)}
                className="w-20 border-0 p-0 font-mono text-mono-md text-process-inlet focus:ring-0 tabular-nums bg-transparent"
              />
              <span className="font-mono text-mono-sm text-on-surface-variant">
                psig
              </span>
              <span className="ml-auto font-mono text-mono-sm text-on-surface-variant tabular-nums">
                ({regulatorSizing.p1Psia.toFixed(2)} psia)
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-xs">
            <div className="flex items-center justify-between gap-xs">
              <label
                htmlFor="reg-card-p2"
                className="font-label text-label-sm uppercase text-on-surface-variant"
              >
                Regulator Outlet (P2)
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
                id="reg-card-p2"
                type="number"
                step="any"
                value={constants.regulatorP2Psig ?? reqPressure}
                onChange={(e) => updateConstant('regulatorP2Psig', e.target.value)}
                className="w-20 border-0 p-0 font-mono text-mono-md text-on-secondary-container focus:ring-0 tabular-nums bg-transparent"
              />
              <span className="font-mono text-mono-sm text-on-surface-variant">
                psig
              </span>
              <span className="ml-auto font-mono text-mono-sm text-on-surface-variant tabular-nums">
                ({regulatorSizing.p2Psia.toFixed(2)} psia)
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-xs bg-surface border border-outline rounded-xs px-md py-sm">
            <span className="font-label text-label-sm uppercase text-on-surface-variant">
              Pressure Differential (ΔP)
            </span>
            <span className="font-mono text-mono-md text-on-surface tabular-nums">
              ΔP = {regulatorSizing.deltaP.toFixed(2)} psi
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              P1 = {regulatorSizing.p1Psig} psig · P2 = {regulatorSizing.p2Psig} psig
            </span>
          </div>
        </div>

        {/* 3 Core Engineering Metric Tiles */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-lg">
          <div className="bg-surface-container-low border border-outline rounded-sm p-md flex flex-col gap-xs">
            <span className="font-label text-label-sm uppercase text-on-surface-variant">
              Pressure Drop Ratio
            </span>
            <span className="font-mono text-mono-md text-on-surface tabular-nums">
              (P1 - P2) / P1 = {regulatorSizing.dropRatio.toFixed(3)}{' '}
              {regulatorSizing.isCritical ? '≥' : '<'} 0.55
            </span>
            <span
              className={`font-body text-body-sm ${
                regulatorSizing.isCritical
                  ? 'text-on-tertiary-container'
                  : 'text-on-secondary-container'
              }`}
            >
              {regulatorSizing.isCritical
                ? 'Critical choked flow regime'
                : 'Sub-critical regime verified'}
            </span>
          </div>

          <div className="bg-surface-container-low border border-outline rounded-sm p-md flex flex-col gap-xs">
            <div className="flex items-center justify-between gap-xs">
              <span className="font-label text-label-sm uppercase text-on-surface-variant">
                Recommended Cg
              </span>
              <div
                role="radiogroup"
                aria-label="C1 calculation mode"
                className="inline-flex items-center gap-0.5 bg-surface border border-outline rounded-xs p-0.5"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={c1Mode === 'fixed'}
                  onClick={() => updateConstant('c1Mode', 'fixed')}
                  title="Use fixed Valve Coeff. C1 (default 35, matching Excel sheets)"
                  className={`px-1.5 py-0.5 rounded-[2px] font-mono text-[10px] font-semibold transition-colors ${
                    c1Mode === 'fixed'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                  }`}
                >
                  Fixed {fixedC1Val}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={c1Mode === 'table'}
                  onClick={() => updateConstant('c1Mode', 'table')}
                  title={`Use exact ${currentBrand.name} size-specific C1 from official table`}
                  className={`px-1.5 py-0.5 rounded-[2px] font-mono text-[10px] font-semibold transition-colors ${
                    c1Mode === 'table'
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                  }`}
                >
                  Table C1
                </button>
              </div>
            </div>
            <span
              id="calc-cg-val"
              className="font-mono text-mono-xl text-on-surface tabular-nums"
            >
              {regulatorSizing.requiredCg.toFixed(2)}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              {sel.brandName} · Active C1 = {effectiveC1Val} (
              {c1Mode === 'table' ? 'Table Auto' : 'Fixed'})
            </span>
          </div>

          <div className="bg-surface-container-low border border-outline rounded-sm p-md flex flex-col gap-xs">
            <div className="flex items-center justify-between gap-xs">
              <span className="font-label text-label-sm uppercase text-on-surface-variant">
                SSV Sensing Line
              </span>
              <div
                role="radiogroup"
                aria-label="Sensing line multiplier"
                className="inline-flex items-center gap-0.5 bg-surface border border-outline rounded-xs p-0.5"
              >
                {[4, 5, 7, 10].map((factor) => {
                  const active = (regulatorSizing.sensingLineFactor || 10) === factor;
                  return (
                    <button
                      key={factor}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => updateConstant('sensingLineFactor', factor)}
                      className={`px-1.5 py-0.5 rounded-[2px] font-mono text-[10px] font-semibold transition-colors ${
                        active
                          ? 'bg-primary text-on-primary'
                          : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                      }`}
                    >
                      {factor}D
                    </button>
                  );
                })}
              </div>
            </div>
            <span className="font-mono text-mono-xl text-on-surface tabular-nums">
              {regulatorSizing.sensingLineLabel}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              Downstream impulse tap ({pipeSizing.outletPipe.label} pipe)
            </span>
          </div>
        </div>

        {/* Selected Body & Max Cg Summary + Expandable Official Reference Table */}
        <div className="border border-outline rounded-sm p-md bg-surface-container-low flex flex-col gap-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-md bg-surface border border-outline rounded-xs px-md py-sm">
            <div className="flex flex-col gap-0.5">
              <span className="font-label text-label-sm uppercase text-on-surface-variant">
                Selected Body &amp; Max Cg
              </span>
              <span className="font-mono text-mono-md font-semibold text-on-surface tabular-nums">
                {sel.nominalSize}&quot; ({sel.ansiClass}) · Max Cg{' '}
                {sel.ratedCg.toLocaleString()}
              </span>
              <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
                {sel.brandName} · Table C1: {sel.tableC1} (Active C1: {effectiveC1Val})
              </span>
            </div>

            <div className="flex items-center gap-sm shrink-0">
              <span
                style={loadBadgeStyle}
                className="px-md py-xs rounded-full border font-mono text-mono-sm font-semibold tabular-nums"
              >
                {loadPct.toFixed(1)}% load
              </span>
            </div>
          </div>

          {regulatorSizing.isOversized && (
            <div
              role="alert"
              style={{ backgroundColor: '#FEF2F2', color: '#B91C1C', borderColor: '#FECACA' }}
              className="border rounded-xs px-md py-sm flex items-start gap-sm font-body text-body-sm"
            >
              <span className="material-symbols-outlined text-body-lg shrink-0">
                warning
              </span>
              <span>
                Required Cg ({regulatorSizing.requiredCg.toLocaleString()}) exceeds the largest{' '}
                {sel.brandName} model ({sel.nominalSize}&quot; Max Cg{' '}
                {sel.ratedCg.toLocaleString()}). Consider switching to a larger brand/model
                (such as <strong>Mooney 10&quot;/12&quot;</strong>) or using parallel regulator runs.
              </span>
            </div>
          )}

          {/* Expandable Official Cg & C1 Reference Table for Active Brand */}
          <div className="border-t border-outline pt-xs">
            <button
              type="button"
              onClick={() => setShowRefTable((v) => !v)}
              className="inline-flex items-center gap-xs font-label text-[11px] text-on-surface-variant hover:text-primary transition-colors"
            >
              <span
                className="material-symbols-outlined text-body-md transition-transform"
                style={{ transform: showRefTable ? 'rotate(180deg)' : 'rotate(0deg)' }}
              >
                expand_more
              </span>
              <span>
                {showRefTable ? 'Hide' : 'View'} Official {currentBrand.name} Cg &amp; C1 Table
                ({currentBrand.source})
              </span>
            </button>

            {showRefTable && (
              <div className="mt-sm overflow-x-auto border border-outline rounded-xs bg-surface">
                <table className="w-full text-left border-collapse font-mono text-mono-sm">
                  <thead>
                    <tr className="bg-surface-container border-b border-outline text-on-surface-variant text-[11px]">
                      <th className="px-md py-xs font-label uppercase">Body Size</th>
                      <th className="px-md py-xs font-label uppercase">Max Cg</th>
                      <th className="px-md py-xs font-label uppercase">Table C1</th>
                      <th className="px-md py-xs font-label uppercase text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline">
                    {currentBrand.models.map((m) => {
                      const isSelected = m.size === sel.nominalSize;
                      const fits = regulatorSizing.requiredCg <= m.maxCg;
                      return (
                        <tr
                          key={m.size}
                          className={
                            isSelected
                              ? 'bg-secondary-container/70 text-on-secondary-container font-semibold'
                              : 'text-on-surface'
                          }
                        >
                          <td className="px-md py-xs tabular-nums">{m.size}&quot;</td>
                          <td className="px-md py-xs tabular-nums">
                            {m.maxCg.toLocaleString()}
                          </td>
                          <td className="px-md py-xs tabular-nums">{m.c1.toFixed(1)}</td>
                          <td className="px-md py-xs text-right font-label text-[11px]">
                            {isSelected
                              ? 'Selected'
                              : fits
                              ? 'Oversized'
                              : 'Undersized'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
