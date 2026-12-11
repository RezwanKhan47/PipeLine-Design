import React from 'react';
import { useCmsStore } from '../../store/useCmsStore';

export default function PipeSizingCard() {
  const { pipeSizing } = useCmsStore((s) => s.calcResults);

  const barWidth = Math.min(100, Math.max(0, pipeSizing.velocityUtilizationPct));
  const barColor =
    pipeSizing.velocityStatus === 'critical'
      ? 'bg-process-critical'
      : pipeSizing.velocityStatus === 'caution'
      ? 'bg-process-caution'
      : 'bg-process-regulated';
  const textColor =
    pipeSizing.velocityStatus === 'critical'
      ? 'text-on-error-container'
      : pipeSizing.velocityStatus === 'caution'
      ? 'text-on-tertiary-container'
      : 'text-on-secondary-container';

  return (
    <article className="bg-surface border border-outline rounded overflow-hidden">
      <header className="px-lg py-md border-b border-outline flex flex-wrap items-center justify-between gap-md">
        <div className="flex items-center gap-sm">
          <span
            className="material-symbols-outlined text-headline-md text-primary"
            aria-hidden="true"
          >
            straighten
          </span>
          <h2 className="font-headline text-headline-md text-on-surface">
            1. Pipe Sizing (Velocity Formula)
          </h2>
        </div>
        <span className="font-mono text-mono-sm px-md py-xs rounded-xs bg-surface-container border border-outline text-on-surface tabular-nums">
          D = √((0.75 × Q) / (P × V))
        </span>
      </header>

      <div className="p-lg flex flex-col gap-lg">
        {/* 3-Row Compact Breakdown */}
        <div className="border border-outline rounded overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-low border-b border-outline">
              <tr>
                <th
                  scope="col"
                  className="px-md py-sm font-label text-label-sm uppercase text-on-surface-variant"
                >
                  Pipeline Section
                </th>
                <th
                  scope="col"
                  className="px-md py-sm font-label text-label-sm uppercase text-on-surface-variant"
                >
                  Operating Pressure
                </th>
                <th
                  scope="col"
                  className="px-md py-sm font-label text-label-sm uppercase text-on-surface-variant"
                >
                  Calculated ID
                </th>
                <th
                  scope="col"
                  className="px-md py-sm font-label text-label-sm uppercase text-on-surface-variant"
                >
                  Selected Nominal Pipe
                </th>
                <th
                  scope="col"
                  className="px-md py-sm font-label text-label-sm uppercase text-on-surface-variant"
                >
                  Actual Velocity
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline">
              {pipeSizing.sections.map((section) => (
                <tr key={section.id}>
                  <td className="px-md py-sm font-body text-body-md text-on-surface">
                    {section.name}
                  </td>
                  <td
                    className={`px-md py-sm font-mono text-mono-md tabular-nums ${
                      section.pressureTone === 'inlet'
                        ? 'text-process-inlet'
                        : 'text-on-secondary-container'
                    }`}
                  >
                    {section.pressureLabel}
                  </td>
                  <td className="px-md py-sm font-mono text-mono-md text-on-surface-variant tabular-nums">
                    {section.calculatedId.toFixed(2)}&quot;
                  </td>
                  <td className="px-md py-sm font-mono text-mono-md text-on-surface tabular-nums font-semibold">
                    {section.selectedPipe}
                  </td>
                  <td className="px-md py-sm font-mono text-mono-md text-on-surface-variant tabular-nums">
                    {section.actualVelocity.toFixed(1)} ft/sec
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Velocity Progress Bar */}
        <div className="bg-surface-container-low border border-outline rounded-sm p-md flex flex-col gap-sm">
          <div className="flex items-center justify-between gap-sm">
            <span className="font-label text-label-md text-on-surface">
              Actual Gas Velocity vs. Safe Limit (Outlet Header)
            </span>
            <span
              className={`font-mono text-mono-md tabular-nums ${textColor}`}
            >
              {pipeSizing.displayVelocity.toFixed(1)} ft/sec /{' '}
              {pipeSizing.limitingVelocity.toFixed(1)} ft/sec max (
              {pipeSizing.velocityUtilizationPct.toFixed(1)}%)
            </span>
          </div>
          <div className="w-full h-2.5 bg-surface-container-high rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-state-change ${barColor}`}
              style={{ width: `${barWidth}%` }}
            />
          </div>
        </div>
      </div>
    </article>
  );
}
