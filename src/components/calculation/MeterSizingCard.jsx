import React from 'react';
import { useCmsStore } from '../../store/useCmsStore';
import { METER_FAMILY_LABELS } from '../../catalogs/meterCatalog';

export default function MeterSizingCard() {
  const meterFamily = useCmsStore((s) => s.meterFamily);
  const setMeterFamily = useCmsStore((s) => s.setMeterFamily);
  const { meterSizing } = useCmsStore((s) => s.calcResults);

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
            3. {METER_FAMILY_LABELS[meterFamily] || 'Turbine Meter'} Sizing (Per Run)
          </h2>
        </div>

        <div className="flex items-center gap-md">
          <select
            aria-label="Meter technology"
            value={meterFamily}
            onChange={(e) => setMeterFamily(e.target.value)}
            className="bg-surface-container-low border border-outline rounded-xs pl-3 pr-9 py-1 font-label text-label-sm text-on-surface focus:border-primary focus:ring-0"
          >
            <option value="turbine">Turbine Meters (Industrial)</option>
            <option value="rotary">Rotary (RPD) Meters</option>
            <option value="diaphragm">Diaphragm Meters</option>
          </select>
          <span className="font-mono text-mono-sm text-on-surface-variant">
            Max Load Factor: {meterSizing.loadFactorPct}%
          </span>
        </div>
      </header>

      <div className="p-lg grid grid-cols-1 md:grid-cols-2 gap-lg">
        {meterSizing.runs.map((run) => (
          <div
            key={run.id}
            className="border border-outline rounded p-lg flex flex-col gap-md bg-surface"
          >
            <div className="flex items-center justify-between border-b border-outline pb-sm">
              <h3 className="font-headline text-headline-md text-on-surface">
                Run {run.index} — {run.label}
              </h3>
              <span className="font-mono text-mono-md text-primary bg-primary-container px-sm py-xs rounded-xs tabular-nums">
                {run.stdFlowM3Hr.toLocaleString()} m³/hr
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-sm">
              <div className="flex flex-col">
                <dt className="font-body text-body-sm text-on-surface-variant">
                  Line Pressure
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  {run.linePressurePsia.toFixed(2)} psia
                </dd>
              </div>
              <div className="flex flex-col">
                <dt className="font-body text-body-sm text-on-surface-variant">
                  Pressure Factor
                </dt>
                <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                  {run.pressureFactor.toFixed(3)}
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

            <div className="bg-secondary-container border border-outline rounded-xs p-sm flex items-center justify-between gap-sm">
              <span className="font-label text-label-md text-on-secondary-container">
                Selected Meter
              </span>
              <span className="font-mono text-mono-md text-on-secondary-container tabular-nums">
                {run.selectedMeter.displayLabel}
              </span>
            </div>

            <div className="flex items-center justify-between text-body-sm text-on-surface-variant pt-xs border-t border-outline">
              <span>Straight Pipe Lengths:</span>
              <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                {run.straightPipeSummary}
              </span>
            </div>
          </div>
        ))}
      </div>
    </article>
  );
}
