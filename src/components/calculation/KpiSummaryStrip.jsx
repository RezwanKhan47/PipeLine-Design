import React from 'react';
import { useCmsStore } from '../../store/useCmsStore';

export default function KpiSummaryStrip() {
  const calcResults = useCmsStore((s) => s.calcResults);
  const { cmsClass, pipeSizing, regulatorSizing, meterSizing } = calcResults;

  return (
    <section
      aria-label="Sizing Summary KPIs"
      className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-lg items-stretch"
    >
      {/* KPI 1: CMS Type */}
      <article className="bg-surface border border-outline rounded p-lg flex flex-col justify-between gap-sm h-full">
        <header className="flex items-center justify-between gap-sm">
          <h2 className="font-label text-label-sm uppercase text-on-surface-variant">
            CMS Type
          </h2>
          <span
            className="w-2 h-2 rounded-full bg-process-inlet"
            aria-hidden="true"
          />
        </header>
        <div>
          <p
            id="kpi-cms-type"
            className="font-mono text-mono-lg text-on-surface tabular-nums"
          >
            {cmsClass.code}
          </p>
          <p
            id="kpi-cms-sub"
            className="font-body text-body-sm text-on-surface-variant mt-xs"
          >
            {cmsClass.subtitle}
          </p>
        </div>
      </article>

      {/* KPI 2: Pipe Sizing */}
      <article className="bg-surface border border-outline rounded p-lg flex flex-col justify-between gap-sm h-full">
        <header className="flex items-center justify-between gap-sm">
          <h2 className="font-label text-label-sm uppercase text-on-surface-variant">
            Pipe Sizing
          </h2>
          <span
            className={`w-2 h-2 rounded-full ${
              pipeSizing.velocityStatus === 'critical'
                ? 'bg-process-critical'
                : pipeSizing.velocityStatus === 'caution'
                ? 'bg-process-caution'
                : 'bg-process-regulated'
            }`}
            aria-hidden="true"
          />
        </header>
        <div>
          <p
            id="kpi-pipe-size"
            className="font-mono text-mono-lg text-on-surface tabular-nums"
          >
            {pipeSizing.kpiSummary}
          </p>
          <p className="font-body text-body-sm text-on-surface-variant mt-xs">
            Schedule-40 · {cmsClass.ansiClass}
          </p>
        </div>
      </article>

      {/* KPI 3: Regulator */}
      <article className="bg-surface border border-outline rounded p-lg flex flex-col justify-between gap-sm h-full">
        <header className="flex items-center justify-between gap-sm">
          <h2 className="font-label text-label-sm uppercase text-on-surface-variant">
            Regulator
          </h2>
          <span
            className={`w-2 h-2 rounded-full ${
              regulatorSizing.selectedRegulator.withinCapacity
                ? 'bg-process-regulated'
                : 'bg-process-critical'
            }`}
            aria-hidden="true"
          />
        </header>
        <div>
          <p className="font-mono text-mono-lg text-on-surface tabular-nums">
            {regulatorSizing.selectedRegulator.shortKpi}
          </p>
          <p
            id="kpi-reg-sub"
            className="font-body text-body-sm text-on-surface-variant mt-xs"
          >
            {regulatorSizing.kpiSub}
          </p>
        </div>
      </article>

      {/* KPI 4: Turbine Meters */}
      <article className="bg-surface border border-outline rounded p-lg flex flex-col justify-between gap-sm h-full">
        <header className="flex items-center justify-between gap-sm">
          <h2 className="font-label text-label-sm uppercase text-on-surface-variant">
            Turbine Meters
          </h2>
          <span
            className="w-2 h-2 rounded-full bg-process-inlet"
            aria-hidden="true"
          />
        </header>
        <div>
          <p
            id="kpi-meters"
            className="font-mono text-mono-lg text-on-surface tabular-nums"
          >
            {meterSizing.kpiHeadline}
          </p>
          <p
            id="kpi-meters-sub"
            className="font-body text-body-sm text-on-surface-variant mt-xs"
          >
            {meterSizing.kpiSub}
          </p>
        </div>
      </article>
    </section>
  );
}
