import React from 'react';
import { useCmsStore } from '../../store/useCmsStore';
import { REGULATOR_BRANDS, getBrandById } from '../../catalogs/regulatorCatalog';

export default function RegulatorSizingCard() {
  const regulatorBrand = useCmsStore((s) => s.regulatorBrand);
  const regulatorModelId = useCmsStore((s) => s.regulatorModelId);
  const setRegulatorBrand = useCmsStore((s) => s.setRegulatorBrand);
  const setRegulatorModel = useCmsStore((s) => s.setRegulatorModel);
  const { regulatorSizing, pipeSizing } = useCmsStore((s) => s.calcResults);

  const currentBrand = getBrandById(regulatorBrand);
  const sel = regulatorSizing.selectedRegulator;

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
      </header>

      <div className="p-lg flex flex-col gap-lg">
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
            <span className="font-label text-label-sm uppercase text-on-surface-variant">
              Recommended Cg
            </span>
            <span
              id="calc-cg-val"
              className="font-mono text-mono-xl text-on-surface tabular-nums"
            >
              {regulatorSizing.requiredCg.toFixed(2)}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              {sel.displayName} (C1 = {regulatorSizing.c1})
            </span>
          </div>

          <div className="bg-surface-container-low border border-outline rounded-sm p-md flex flex-col gap-xs">
            <span className="font-label text-label-sm uppercase text-on-surface-variant">
              SSV Sensing Line
            </span>
            <span className="font-mono text-mono-xl text-on-surface tabular-nums">
              {regulatorSizing.sensingLineLabel}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              Downstream impulse tap ({pipeSizing.outletPipe.label} pipe)
            </span>
          </div>
        </div>

        {/* Pluggable Regulator Brand / Model Selector */}
        <div className="border border-outline rounded-sm p-md bg-surface-container-low flex flex-col md:flex-row md:items-center justify-between gap-md">
          <div className="flex flex-wrap items-center gap-md">
            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-sm uppercase text-on-surface-variant">
                Regulator Manufacturer
              </span>
              <select
                value={regulatorBrand}
                onChange={(e) => setRegulatorBrand(e.target.value)}
                className="bg-surface border border-outline rounded-xs pl-3 pr-9 py-1.5 font-label text-label-md text-on-surface focus:border-primary focus:ring-0"
              >
                {REGULATOR_BRANDS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-xs">
              <span className="font-label text-label-sm uppercase text-on-surface-variant">
                Regulator Series
              </span>
              <select
                value={regulatorModelId}
                onChange={(e) => setRegulatorModel(e.target.value)}
                className="bg-surface border border-outline rounded-xs pl-3 pr-9 py-1.5 font-label text-label-md text-on-surface focus:border-primary focus:ring-0"
              >
                {currentBrand.models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.series}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center gap-md bg-surface border border-outline rounded-xs px-md py-sm">
            <div className="flex flex-col">
              <span className="font-label text-label-sm text-on-surface-variant">
                Selected Body &amp; Max Cg
              </span>
              <span className="font-mono text-mono-md text-on-surface tabular-nums">
                {sel.nominalSize}&quot; ({sel.ansiClass}) · Max Cg {sel.ratedCg.toLocaleString()}
              </span>
            </div>
            <span
              className={`px-sm py-xs rounded-full font-mono text-mono-sm tabular-nums ${
                sel.withinCapacity
                  ? 'bg-secondary-container text-on-secondary-container'
                  : 'bg-error-container text-on-error-container'
              }`}
            >
              {sel.utilizationPct}% load
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
