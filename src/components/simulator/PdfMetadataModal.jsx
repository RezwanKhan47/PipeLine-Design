import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useCmsStore } from '../../store/useCmsStore';
import PrintPidSheet from './PrintPidSheet';
import {
  aggregateCanvasBom,
  buildBalancedPage1BomLayout,
  resolveActiveSelectedBomKeySet,
} from '../../engine/canvasBomAggregator';
import {
  exportPdfSheetFromElement,
  getDefaultDrawingNo,
  getDefaultRevDate,
  getPrintSheetCss,
  resolveReportMetadata,
} from '../../simulator/pdfSheetExporter';

const STATION_TYPE_PRESETS = [
  'CUSTOMER METERING STATION',
  'DISTRICT REGULATING STATION',
  'TOWN BORDER STATION',
  'CAPTIVE POWER METERING STATION',
];

export default function PdfMetadataModal() {
  const isOpen = useCmsStore((s) => s.pdfModalOpen);
  const closePdfModal = useCmsStore((s) => s.closePdfModal);
  const projectTitle = useCmsStore((s) => s.projectTitle);
  const sourcePressure = useCmsStore((s) => s.sourcePressure);
  const reqPressure = useCmsStore((s) => s.reqPressure);
  const constants = useCmsStore((s) => s.constants);
  const calcResults = useCmsStore((s) => s.calcResults);
  const nodes = useCmsStore((s) => s.sim.nodes);
  const edges = useCmsStore((s) => s.sim.edges);
  const savedMetadata = useCmsStore((s) => s.pdfMetadata);
  const updatePdfMetadata = useCmsStore((s) => s.updatePdfMetadata);
  const pdfSelectedBomKeys = useCmsStore((s) => s.pdfSelectedBomKeys);
  const includeFullBomPage = useCmsStore((s) => s.includeFullBomPage);
  const setIncludeFullBomPage = useCmsStore((s) => s.setIncludeFullBomPage);
  const bomExtraQtyByKey = useCmsStore((s) => s.bomExtraQtyByKey);
  const customBomItems = useCmsStore((s) => s.customBomItems);
  const showSpareTagOnPdf = useCmsStore((s) => s.showSpareTagOnPdf);
  const setShowSpareTagOnPdf = useCmsStore((s) => s.setShowSpareTagOnPdf);
  const setActiveTab = useCmsStore((s) => s.setActiveTab);
  const setSimField = useCmsStore((s) => s.setSimField);

  const [showPreview, setShowPreview] = useState(false);
  const [draft, setDraft] = useState(() =>
    resolveReportMetadata(projectTitle, savedMetadata)
  );
  const sheetRef = useRef(null);

  // Sync draft with current project & saved metadata whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setDraft({
      stationTypeTitle: savedMetadata?.stationTypeTitle || 'CUSTOMER METERING STATION',
      customerName: savedMetadata?.customerName || projectTitle || '',
      customerAddress: savedMetadata?.customerAddress || '',
      area: savedMetadata?.area || 'CMS / DRS',
      drawingNo: savedMetadata?.drawingNo || getDefaultDrawingNo(),
      revDate: savedMetadata?.revDate || getDefaultRevDate(),
      scale: savedMetadata?.scale || 'Not to be Scaled',
      designedBy: savedMetadata?.designedBy || '',
      checkedBy: savedMetadata?.checkedBy || '',
      approvedBy: savedMetadata?.approvedBy || '',
      paperSize: savedMetadata?.paperSize === 'A3' ? 'A3' : 'A4',
      pressureUnit: savedMetadata?.pressureUnit || 'both',
      capacityUnit: savedMetadata?.capacityUnit || 'both',
      showCompanyLogo: savedMetadata?.showCompanyLogo !== false,
    });
  }, [isOpen, projectTitle, savedMetadata]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') closePdfModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, closePdfModal]);

  const sensingLineFactor = calcResults?.regulatorSizing?.sensingLineFactor || 10;
  const sensingLineInches = calcResults?.regulatorSizing?.sensingLineInches || 60;

  const canvasBom = useMemo(
    () =>
      aggregateCanvasBom(
        nodes,
        edges,
        sensingLineFactor,
        sensingLineInches,
        bomExtraQtyByKey,
        customBomItems
      ),
    [nodes, edges, sensingLineFactor, sensingLineInches, bomExtraQtyByKey, customBomItems]
  );

  const selectedBomKeySet = useMemo(
    () => resolveActiveSelectedBomKeySet(canvasBom.items, pdfSelectedBomKeys),
    [canvasBom.items, pdfSelectedBomKeys]
  );

  const page1Layout = useMemo(
    () =>
      buildBalancedPage1BomLayout(canvasBom.items, selectedBomKeySet, {
        showSpareTag: showSpareTagOnPdf !== false,
      }),
    [canvasBom.items, selectedBomKeySet, showSpareTagOnPdf]
  );

  const previewCss = useMemo(
    () => getPrintSheetCss(draft.paperSize || 'A4'),
    [draft.paperSize]
  );

  if (!isOpen) return null;

  const setField = (key, value) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleEditSelection = () => {
    closePdfModal();
    setActiveTab('simulator');
    setSimField({ activeRightTab: 'materials' });
  };

  const handleGeneratePdf = () => {
    updatePdfMetadata(draft);
    const bomSummary = `Page 1: ${page1Layout.selectedCount}/${canvasBom.uniqueCount} Major${
      includeFullBomPage ? ` · Page 2: All ${canvasBom.uniqueCount} Items` : ''
    }`;
    exportPdfSheetFromElement(sheetRef.current, {
      title: draft.customerName || projectTitle || 'Official CMS P&ID',
      paperSize: draft.paperSize || 'A4',
      bomSummary,
    });
    closePdfModal();
  };

  const isExportBlocked =
    canvasBom.uniqueCount > 0 &&
    page1Layout.selectedCount === 0 &&
    !includeFullBomPage;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-md no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closePdfModal();
      }}
    >
      {/* Inject sheet styling for optional live preview */}
      {showPreview && <style>{previewCss}</style>}

      <div
        className={`bg-surface border border-outline rounded-md floating-bar-shadow flex flex-col max-h-[92vh] w-full transition-all ${
          showPreview ? 'max-w-5xl' : 'max-w-2xl'
        }`}
      >
        {/* Modal Header */}
        <div className="px-lg py-md border-b border-outline flex items-center justify-between gap-md shrink-0">
          <div className="flex items-center gap-sm min-w-0">
            <div className="w-9 h-9 rounded-sm bg-primary-container border border-outline flex items-center justify-center text-on-primary-container shrink-0">
              <span className="material-symbols-outlined text-headline-md">
                architecture
              </span>
            </div>
            <div className="min-w-0">
              <h2
                id="pdf-modal-title"
                className="font-headline text-headline-md text-on-surface truncate"
              >
                Export Official PDF — Report Metadata
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant truncate">
                BGDCL 4-Zone Landscape Vector CAD Sheet (1169 × 827)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-sm shrink-0">
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className={`inline-flex items-center gap-xs px-sm py-xs rounded-sm border font-label text-label-sm transition-colors ${
                showPreview
                  ? 'bg-primary-container border-primary text-on-primary-container'
                  : 'bg-surface border-outline text-on-surface hover:bg-surface-container'
              }`}
            >
              <span className="material-symbols-outlined text-body-md">
                {showPreview ? 'visibility_off' : 'preview'}
              </span>
              <span>{showPreview ? 'Hide Preview' : 'Preview Sheet'}</span>
            </button>
            <button
              type="button"
              onClick={closePdfModal}
              aria-label="Close modal"
              className="w-8 h-8 rounded-sm flex items-center justify-center text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors"
            >
              <span className="material-symbols-outlined text-headline-md">close</span>
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-lg overflow-y-auto flex flex-col gap-md">
          {/* Bill of Materials Output Control Card */}
          <div className="rounded-sm bg-surface-container-low border border-outline p-md flex flex-col gap-sm">
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <div className="flex items-center gap-xs">
                <span className="material-symbols-outlined text-body-lg text-primary">
                  checklist
                </span>
                <span className="font-label text-label-md text-on-surface">
                  Bill of Materials Output
                </span>
              </div>
              <button
                type="button"
                onClick={handleEditSelection}
                className="inline-flex items-center gap-xs px-sm py-0.5 rounded-xs border border-outline bg-surface hover:border-primary hover:bg-primary-container/50 font-label text-[11px] text-primary transition-colors"
              >
                <span className="material-symbols-outlined text-body-sm">edit</span>
                Edit Selection
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-xs font-body text-body-sm text-on-surface">
              <span>
                Page 1 (Major Components):{' '}
                <strong className="font-mono text-on-primary-container">
                  {page1Layout.selectedCount} of {canvasBom.uniqueCount}
                </strong>{' '}
                items selected
              </span>
              {canvasBom.uniqueCount > 0 && page1Layout.selectedCount > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full font-mono text-[11px] ${
                    page1Layout.fitsCleanly
                      ? 'bg-secondary-container text-on-secondary-container'
                      : 'bg-tertiary-container text-on-tertiary-container'
                  }`}
                >
                  {page1Layout.fitsCleanly
                    ? 'Fits Page 1 cleanly'
                    : 'Tight fit — consider fewer Page 1 items'}
                </span>
              )}
            </div>

            <label className="inline-flex items-center gap-sm cursor-pointer select-none pt-xs border-t border-outline/70">
              <input
                type="checkbox"
                checked={includeFullBomPage}
                onChange={(e) => setIncludeFullBomPage(e.target.checked)}
                className="rounded-xs border-outline text-primary focus:ring-0"
              />
              <span className="font-body text-body-sm text-on-surface">
                Include Page 2: Complete Bill of Materials (All{' '}
                <strong className="font-mono">{canvasBom.uniqueCount}</strong> items)
              </span>
            </label>

            <label className="inline-flex items-center gap-sm cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showSpareTagOnPdf !== false}
                onChange={(e) => setShowSpareTagOnPdf(e.target.checked)}
                className="rounded-xs border-outline text-primary focus:ring-0"
              />
              <span className="font-body text-body-sm text-on-surface">
                Show &quot;+spare&quot; tag on Page 1 BOM{' '}
                <span className="font-mono text-[11px] text-on-surface-variant">
                  {showSpareTagOnPdf !== false ? '(12 NOS, +2 spare)' : '(12 NOS)'}
                </span>
              </span>
            </label>

            {canvasBom.totalExtraQty > 0 && (
              <p className="font-mono text-[11px] px-sm py-xs rounded-xs border bg-amber-50 border-amber-200 text-amber-900">
                +{canvasBom.totalExtraQty} extra safety/spare units across{' '}
                {canvasBom.adjustedCount} row(s) · Order Qty {canvasBom.totalFinalQty} Nos.
                (Base {canvasBom.totalCanvasQty} + {canvasBom.totalExtraQty} extra). Page 2
                always prints the full Design / Extra / Order breakdown.
              </p>
            )}

            {canvasBom.uniqueCount === 0 && (
              <span className="font-label text-label-sm text-tertiary">
                Canvas is empty — BOM will be blank until components are placed.
              </span>
            )}

            {canvasBom.uniqueCount > 0 && page1Layout.selectedCount === 0 && (
              <p
                className={`font-body text-[11px] px-sm py-xs rounded-xs border ${
                  includeFullBomPage
                    ? 'bg-primary-container/40 border-primary/30 text-on-surface'
                    : 'bg-error-container border-error text-on-error-container'
                }`}
              >
                {includeFullBomPage
                  ? 'Page 1 BOM box will show "See Complete Bill of Materials on Page 2."'
                  : 'Select at least 1 Page 1 BOM item or enable Page 2 Complete BOM to export.'}
              </p>
            )}
          </div>

          {/* Optional Live Scaled Monochrome CAD Sheet Preview */}
          {showPreview && (
            <div className="border border-outline rounded-sm bg-slate-200 p-sm overflow-x-auto max-h-[420px] overflow-y-auto">
              <div
                style={{
                  width: '100%',
                  maxWidth: '940px',
                  margin: '0 auto',
                  transform: draft.paperSize === 'A3' ? 'scale(0.61)' : 'scale(0.84)',
                  transformOrigin: 'top left',
                }}
              >
                <PrintPidSheet
                  projectTitle={projectTitle}
                  nodes={nodes}
                  edges={edges}
                  inputs={{ sourcePressure, reqPressure, constants }}
                  calcResults={calcResults}
                  metadata={draft}
                  selectedBomKeys={Array.from(selectedBomKeySet)}
                  includeFullBomPage={includeFullBomPage}
                  bomExtraQtyByKey={bomExtraQtyByKey}
                  customBomItems={customBomItems}
                  showSpareTag={showSpareTagOnPdf !== false}
                />
              </div>
            </div>
          )}

          {/* Metadata Form Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Customer / Station Name
              </span>
              <input
                type="text"
                value={draft.customerName}
                onChange={(e) => setField('customerName', e.target.value)}
                placeholder="e.g. Laksham DRS / M/S Example Ltd."
                className="bg-surface border border-outline rounded-xs px-sm py-xs font-body text-body-sm text-on-surface focus:border-primary focus:ring-0"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Customer Address (Optional)
              </span>
              <input
                type="text"
                value={draft.customerAddress}
                onChange={(e) => setField('customerAddress', e.target.value)}
                placeholder="e.g. Cumilla, Bangladesh"
                className="bg-surface border border-outline rounded-xs px-sm py-xs font-body text-body-sm text-on-surface focus:border-primary focus:ring-0"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Title Block Subtitle (P&amp;ID OF ...)
              </span>
              <input
                type="text"
                list="station-type-presets"
                value={draft.stationTypeTitle}
                onChange={(e) => setField('stationTypeTitle', e.target.value)}
                placeholder="CUSTOMER METERING STATION"
                className="bg-surface border border-outline rounded-xs px-sm py-xs font-body text-body-sm text-on-surface focus:border-primary focus:ring-0"
              />
              <datalist id="station-type-presets">
                {STATION_TYPE_PRESETS.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">
                Drawing No.
              </span>
              <input
                type="text"
                value={draft.drawingNo}
                onChange={(e) => setField('drawingNo', e.target.value)}
                placeholder="BGDCL/CMS/2026-01"
                className="bg-surface border border-outline rounded-xs px-sm py-xs font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
              />
            </label>

            <div className="grid grid-cols-3 gap-sm sm:col-span-2">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Area
                </span>
                <input
                  type="text"
                  value={draft.area}
                  onChange={(e) => setField('area', e.target.value)}
                  placeholder="CMS / DRS"
                  className="bg-surface border border-outline rounded-xs px-sm py-xs font-body text-body-sm text-on-surface focus:border-primary focus:ring-0"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Rev. Date
                </span>
                <input
                  type="text"
                  value={draft.revDate}
                  onChange={(e) => setField('revDate', e.target.value)}
                  placeholder="DD/MM/YYYY"
                  className="bg-surface border border-outline rounded-xs px-sm py-xs font-mono text-mono-sm text-on-surface focus:border-primary focus:ring-0"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Scale
                </span>
                <input
                  type="text"
                  value={draft.scale}
                  onChange={(e) => setField('scale', e.target.value)}
                  placeholder="Not to be Scaled"
                  className="bg-surface border border-outline rounded-xs px-sm py-xs font-body text-body-sm text-on-surface focus:border-primary focus:ring-0"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-sm sm:col-span-2">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Designed By
                </span>
                <input
                  type="text"
                  value={draft.designedBy}
                  onChange={(e) => setField('designedBy', e.target.value)}
                  placeholder="Engineer Name"
                  className="bg-surface border border-outline rounded-xs px-sm py-xs font-body text-body-sm text-on-surface focus:border-primary focus:ring-0"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Checked By
                </span>
                <input
                  type="text"
                  value={draft.checkedBy}
                  onChange={(e) => setField('checkedBy', e.target.value)}
                  placeholder="Senior Engineer"
                  className="bg-surface border border-outline rounded-xs px-sm py-xs font-body text-body-sm text-on-surface focus:border-primary focus:ring-0"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Approved By
                </span>
                <input
                  type="text"
                  value={draft.approvedBy}
                  onChange={(e) => setField('approvedBy', e.target.value)}
                  placeholder="Manager / DGM"
                  className="bg-surface border border-outline rounded-xs px-sm py-xs font-body text-body-sm text-on-surface focus:border-primary focus:ring-0"
                />
              </label>
            </div>

            {/* Sheet Format & Engineering Unit Preferences */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-sm sm:col-span-2 pt-xs border-t border-outline">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Paper Size
                </span>
                <select
                  value={draft.paperSize}
                  onChange={(e) => setField('paperSize', e.target.value)}
                  className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-xs font-body text-body-sm text-on-surface focus:border-primary focus:ring-0"
                >
                  <option value="A4">A4 Landscape</option>
                  <option value="A3">A3 Landscape</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Pressure Unit
                </span>
                <select
                  value={draft.pressureUnit}
                  onChange={(e) => setField('pressureUnit', e.target.value)}
                  className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-xs font-body text-body-sm text-on-surface focus:border-primary focus:ring-0"
                >
                  <option value="both">barg &amp; psig</option>
                  <option value="barg">barg only</option>
                  <option value="psig">psig only</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">
                  Capacity Unit
                </span>
                <select
                  value={draft.capacityUnit}
                  onChange={(e) => setField('capacityUnit', e.target.value)}
                  className="bg-surface-container-low border border-outline rounded-xs pl-2.5 pr-8 py-xs font-body text-body-sm text-on-surface focus:border-primary focus:ring-0"
                >
                  <option value="both">m³/hr &amp; MMSCFD</option>
                  <option value="m3hr">m³/hr only</option>
                  <option value="mmscfd">MMSCFD only</option>
                </select>
              </label>
            </div>

            <label className="inline-flex items-center gap-sm sm:col-span-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={draft.showCompanyLogo}
                onChange={(e) => setField('showCompanyLogo', e.target.checked)}
                className="rounded-xs border-outline text-primary focus:ring-0"
              />
              <span className="font-body text-body-sm text-on-surface">
                Include monochrome BGDCL company emblem in Title Block
              </span>
            </label>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-lg py-md border-t border-outline bg-surface-container-low flex items-center justify-end gap-sm shrink-0">
          <button
            type="button"
            onClick={closePdfModal}
            className="px-md py-xs rounded-sm border border-outline bg-surface text-on-surface hover:bg-surface-container font-label text-label-md transition-colors"
          >
            Cancel
          </button>
          <button
            id="btn-generate-official-pdf"
            type="button"
            disabled={isExportBlocked}
            onClick={handleGeneratePdf}
            className={`inline-flex items-center gap-xs px-lg py-xs rounded-sm font-label text-label-md transition-colors ${
              isExportBlocked
                ? 'bg-surface-container text-muted border border-outline cursor-not-allowed'
                : 'bg-primary text-on-primary hover:bg-on-primary-container'
            }`}
          >
            <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
              picture_as_pdf
            </span>
            <span>Generate PDF</span>
          </button>
        </div>
      </div>

      {/* Dedicated Offscreen Vector CAD PrintPidSheet mounted for exact DOM/SVG serialization */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: '-99999px',
          top: 0,
          pointerEvents: 'none',
          opacity: 0,
        }}
      >
        <PrintPidSheet
          ref={sheetRef}
          projectTitle={projectTitle}
          nodes={nodes}
          edges={edges}
          inputs={{ sourcePressure, reqPressure, constants }}
          calcResults={calcResults}
          metadata={draft}
          selectedBomKeys={Array.from(selectedBomKeySet)}
          includeFullBomPage={includeFullBomPage}
          bomExtraQtyByKey={bomExtraQtyByKey}
          customBomItems={customBomItems}
          showSpareTag={showSpareTagOnPdf !== false}
        />
      </div>
    </div>
  );
}
