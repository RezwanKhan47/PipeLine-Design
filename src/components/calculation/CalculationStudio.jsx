import React from 'react';
import GivenDataSidebar from './GivenDataSidebar';
import KpiSummaryStrip from './KpiSummaryStrip';
import PipeSizingCard from './PipeSizingCard';
import RegulatorSizingCard from './RegulatorSizingCard';
import MeterSizingCard from './MeterSizingCard';
import BomTableCard from './BomTableCard';

export default function CalculationStudio() {
  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0">
      <GivenDataSidebar />

      <main className="flex-1 p-xl flex flex-col gap-xl overflow-y-auto">
        <KpiSummaryStrip />

        <section
          aria-label="Step-by-Step Engineering Calculations"
          className="flex flex-col gap-lg"
        >
          <PipeSizingCard />
          <RegulatorSizingCard />
          <MeterSizingCard />
          <BomTableCard />
        </section>
      </main>
    </div>
  );
}
