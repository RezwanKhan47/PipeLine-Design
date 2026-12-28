import React, { useMemo } from 'react';
import { useCmsStore } from '../../store/useCmsStore';
import {
  aggregateCanvasBom,
  resolveActiveSelectedBomKeySet,
} from '../../engine/canvasBomAggregator';
import { exportToExcel } from '../../simulator/exporters';

export default function BomTableCard() {
  const simNodes = useCmsStore((s) => s.sim.nodes);
  const simEdges = useCmsStore((s) => s.sim.edges);
  const projectTitle = useCmsStore((s) => s.projectTitle);
  const sourcePressure = useCmsStore((s) => s.sourcePressure);
  const reqPressure = useCmsStore((s) => s.reqPressure);
  const constants = useCmsStore((s) => s.constants);
  const calcResults = useCmsStore((s) => s.calcResults);
  const setActiveTab = useCmsStore((s) => s.setActiveTab);
  const sensingLineFactor = calcResults?.regulatorSizing?.sensingLineFactor || 10;
  const bomExtraQtyByKey = useCmsStore((s) => s.bomExtraQtyByKey);
  const customBomItems = useCmsStore((s) => s.customBomItems);
  const pdfSelectedBomKeys = useCmsStore((s) => s.pdfSelectedBomKeys);

  const canvasBom = useMemo(
    () =>
      aggregateCanvasBom(
        simNodes,
        simEdges,
        sensingLineFactor,
        calcResults?.regulatorSizing?.sensingLineInches || null,
        bomExtraQtyByKey,
        customBomItems
      ),
    [simNodes, simEdges, sensingLineFactor, calcResults, bomExtraQtyByKey, customBomItems]
  );
  const bom = canvasBom.items;

  return (
    <article className="bg-surface border border-outline rounded overflow-hidden">
      <header className="px-lg py-md border-b border-outline flex flex-wrap items-center justify-between gap-md">
        <div className="flex items-center gap-sm">
          <span
            className="material-symbols-outlined text-headline-md text-primary"
            aria-hidden="true"
          >
            inventory_2
          </span>
          <h2 className="font-headline text-headline-md text-on-surface">
            4. Bill of Materials (From P&amp;ID Drawing)
          </h2>
          <span className="px-sm py-0.5 rounded-full bg-surface-container font-mono text-mono-sm text-on-surface-variant tabular-nums">
            {canvasBom.uniqueCount} {canvasBom.uniqueCount === 1 ? 'item' : 'items'}
          </span>
        </div>

        <button
          type="button"
          disabled={bom.length === 0}
          onClick={() =>
            exportToExcel(
              projectTitle,
              { sourcePressure, reqPressure, constants },
              calcResults,
              bom,
              resolveActiveSelectedBomKeySet(bom, pdfSelectedBomKeys)
            )
          }
          className={`inline-flex items-center gap-xs px-md py-xs rounded-xs border font-label text-label-sm transition-colors ${
            bom.length === 0
              ? 'border-outline bg-surface-container text-muted cursor-not-allowed'
              : 'border-outline bg-surface-container-low hover:bg-surface-container text-on-surface'
          }`}
        >
          <span
            className={`material-symbols-outlined text-body-md ${
              bom.length === 0 ? 'text-muted' : 'text-secondary'
            }`}
          >
            table_view
          </span>
          Download BOM (.xlsx)
        </button>
      </header>

      <div className="p-lg">
        {bom.length === 0 ? (
          <div className="border border-dashed border-outline rounded bg-surface-container-low p-xl flex flex-col items-center justify-center text-center gap-sm">
            <span
              className="material-symbols-outlined text-display-md text-muted"
              aria-hidden="true"
            >
              schema
            </span>
            <p className="font-headline text-headline-md text-on-surface">
              No components in the P&amp;ID drawing yet
            </p>
            <p className="font-body text-body-sm text-on-surface-variant max-w-md">
              This Bill of Materials starts empty and automatically populates with the
              exact components placed in your P&amp;ID Simulator diagram.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('simulator')}
              className="mt-xs inline-flex items-center gap-xs px-md py-xs rounded-sm bg-primary text-on-primary hover:bg-on-primary-container font-label text-label-md transition-colors"
            >
              <span className="material-symbols-outlined text-body-md">edit</span>
              Open P&amp;ID Simulator
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-sm">
            <div className="border border-outline rounded overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline">
                  <tr>
                    <th className="px-md py-sm font-label text-label-sm uppercase text-on-surface-variant w-14">
                      Item
                    </th>
                    <th className="px-md py-sm font-label text-label-sm uppercase text-on-surface-variant">
                      Equipment Description
                    </th>
                    <th className="px-md py-sm font-label text-label-sm uppercase text-on-surface-variant">
                      Engineering Specification
                    </th>
                    <th className="px-md py-sm font-label text-label-sm uppercase text-on-surface-variant">
                      Rating
                    </th>
                    <th className="px-md py-sm font-label text-label-sm uppercase text-on-surface-variant text-right">
                      Qty
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline">
                  {bom.map((row) => (
                    <tr key={row.key || row.itemNo} className="hover:bg-surface-container-low/60">
                      <td className="px-md py-sm font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {row.itemNo}
                      </td>
                      <td className="px-md py-sm font-body text-body-md text-on-surface">
                        <span className="inline-flex items-center gap-xs">
                          <span>{row.name}</span>
                          {row.isCustom && (
                            <span className="px-1.5 py-0.5 rounded-xs bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px] leading-none font-semibold">
                              Manual
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="px-md py-sm font-mono text-mono-sm text-on-surface-variant">
                        {row.spec}
                      </td>
                      <td className="px-md py-sm font-mono text-mono-sm text-on-surface-variant">
                        {row.rating}
                      </td>
                      <td className="px-md py-sm font-mono text-mono-md text-on-surface text-right tabular-nums">
                        <span
                          className={`px-sm py-0.5 rounded-xs ${
                            row.extraQty > 0
                              ? 'bg-amber-50 border border-amber-300 text-amber-900 font-semibold'
                              : 'bg-surface-container'
                          }`}
                        >
                          {row.qty} {row.unit}
                        </span>
                        {row.extraQty > 0 && (
                          <span className="block mt-0.5 font-mono text-[10px] text-amber-800">
                            Base {row.canvasQty} + {row.extraQty} spare
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between px-xs font-mono text-mono-sm text-on-surface-variant">
              <span>Live from P&amp;ID Drawing</span>
              <span>
                Unique Items: {canvasBom.uniqueCount} · Total Qty: {canvasBom.totalQty} Nos.
                {canvasBom.totalExtraQty > 0 &&
                  ` (Base ${canvasBom.totalCanvasQty} + ${canvasBom.totalExtraQty} extra)`}
              </span>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
