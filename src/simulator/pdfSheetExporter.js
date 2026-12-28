import { resolveEdgePolyline } from './portUtils.js';
import { psigToBargLabel } from './cadSvgRenderer.js';
import {
  aggregateCanvasBom,
  buildBalancedPage1BomLayout,
  resolveActiveSelectedBomKeySet,
} from '../engine/canvasBomAggregator.js';

/**
 * Official Utility-Grade P&ID PDF Sheet Exporter (BGDCL / Draw.io Sheet Style)
 *
 * Provides pure geometry/formatting utilities shared with `PrintPidSheet.jsx`
 * and serializes the rendered React vector SVG + 4-zone CAD sheet directly into
 * a razor-sharp Landscape A4/A3 print PDF document (`1169 × 827` ISO √2 ratio).
 */

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getDefaultRevDate() {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export function getDefaultDrawingNo() {
  const d = new Date();
  return `BGDCL/CMS/${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function resolveReportMetadata(projectTitle = '', rawMeta = {}) {
  const cleanProject = (projectTitle || 'Natural Gas CMS').trim();
  const customerName = (rawMeta.customerName || '').trim() || cleanProject;
  const customerAddress = (rawMeta.customerAddress || '').trim();
  const customerDisplay = customerAddress
    ? `${customerName}, ${customerAddress}`
    : customerName;

  return {
    stationOrCustomerName: customerName,
    stationTypeTitle: (rawMeta.stationTypeTitle || 'CUSTOMER METERING STATION').trim(),
    customerName,
    customerAddress,
    customerDisplay,
    area: (rawMeta.area || 'CMS / DRS').trim(),
    drawingNo: (rawMeta.drawingNo || '').trim() || getDefaultDrawingNo(),
    revDate: (rawMeta.revDate || '').trim() || getDefaultRevDate(),
    scale: (rawMeta.scale || 'Not to be Scaled').trim(),
    designedBy: (rawMeta.designedBy || '').trim(),
    checkedBy: (rawMeta.checkedBy || '').trim(),
    approvedBy: (rawMeta.approvedBy || '').trim(),
    paperSize: rawMeta.paperSize === 'A3' ? 'A3' : 'A4',
    pressureUnit: ['barg', 'psig', 'both'].includes(rawMeta.pressureUnit)
      ? rawMeta.pressureUnit
      : 'both',
    capacityUnit: ['m3hr', 'mmscfd', 'both'].includes(rawMeta.capacityUnit)
      ? rawMeta.capacityUnit
      : 'both',
    showCompanyLogo: rawMeta.showCompanyLogo !== false,
  };
}

/**
 * Formats inlet/outlet pressure according to user's selected unit preference.
 */
export function formatPressurePair(inletPsig, outletPsig, unitMode = 'both') {
  const inP = Number(inletPsig) || 60;
  const outP = Number(outletPsig) || 15;
  const inBarg = psigToBargLabel(inP);
  const outBarg = psigToBargLabel(outP);

  if (unitMode === 'barg') return `${inBarg} / ${outBarg}`;
  if (unitMode === 'psig') return `${inP} psig / ${outP} psig`;
  return `${inBarg} / ${outBarg} (${inP} / ${outP} psig)`;
}

/**
 * Formats station capacity range in m³/hr and/or MMSCFD.
 */
export function formatCapacityRange(totalLoadM3Hr, unitMode = 'both') {
  const load = Number(totalLoadM3Hr) || 0;
  if (load <= 0) return '— MMSCFD';
  const mmscfd = ((load * 35.3147 * 24) / 1_000_000).toFixed(2);
  if (unitMode === 'm3hr') return `${load.toLocaleString()} m³/hr`;
  if (unitMode === 'mmscfd') return `${mmscfd} MMSCFD`;
  return `${load.toLocaleString()} m³/hr (${mmscfd} MMSCFD)`;
}

/**
 * Derives Inlet/Outlet flange connection sizes from live canvas nodes (falling back to calcResults).
 */
export function deriveInletOutletConnection(nodes = [], calcResults = {}) {
  const drsNode = nodes.find((n) => n.type === 'drs');
  const outletNodes = nodes.filter((n) => n.type === 'outlet');

  const inletSize =
    drsNode?.sizeOption ||
    (drsNode?.nominalSize ? `${drsNode.nominalSize}"` : null) ||
    (calcResults?.pipeSizing?.inletSizeInch ? `${calcResults.pipeSizing.inletSizeInch}"` : '4"');

  const outletSize =
    outletNodes[0]?.sizeOption ||
    (outletNodes[0]?.nominalSize ? `${outletNodes[0].nominalSize}"` : null) ||
    (calcResults?.pipeSizing?.outletSizeInch ? `${calcResults.pipeSizing.outletSizeInch}"` : '6"');

  const ansi = calcResults?.cmsClass?.ansiClass || 'ANSI 150#';
  return `${inletSize} / ${outletSize} RF Flange ${ansi}`;
}

/**
 * Groups strictly canvas-driven BOM items by component family into official utility
 * lettered rows, filtered by `selectedBomKeys` (when provided) and balanced across
 * 2 columns by visual line height weight so zero rows clip on Page 1.
 */
export function buildOfficialBomColumns(
  nodes = [],
  edges = [],
  sensingLineFactor = 10,
  sensingLineInches = null,
  selectedBomKeys = null,
  bomExtraQtyByKey = {},
  options = {},
  customBomItems = []
) {
  const aggregated = aggregateCanvasBom(
    nodes,
    edges,
    sensingLineFactor,
    sensingLineInches,
    bomExtraQtyByKey,
    customBomItems
  );
  const activeKeySet = resolveActiveSelectedBomKeySet(
    aggregated.items,
    selectedBomKeys
  );
  const balanced = buildBalancedPage1BomLayout(aggregated.items, activeKeySet, {
    showSpareTag: options?.showSpareTag !== false,
  });

  return {
    ...balanced,
    allItems: aggregated.items,
    activeKeySet,
    uniqueCount: aggregated.uniqueCount,
    totalQty: aggregated.totalQty,
    totalCanvasQty: aggregated.totalCanvasQty,
    totalExtraQty: aggregated.totalExtraQty,
    totalFinalQty: aggregated.totalFinalQty,
    adjustedCount: aggregated.adjustedCount,
  };
}

/**
 * Computes CAD graph pairing (SSV + Regulator side-by-side pairs), connected ports per node,
 * and tight auto-fitted SVG viewBox for Zone 1.
 */
export function computeCadViewportLayout(nodes = [], edges = []) {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const edgeMap = new Map(edges.map((e) => [e.id, e]));

  // Pair side-by-side SSV + Regulator
  const pairedSsvIds = new Set();
  const regPairedMap = new Map();
  const ssvNodes = nodes.filter((n) => n.type === 'ssv');
  const regNodes = nodes.filter((n) => n.type === 'reg');

  for (const reg of regNodes) {
    let bestSsv = null;
    let bestDist = Infinity;
    for (const ssv of ssvNodes) {
      if (pairedSsvIds.has(ssv.id)) continue;
      const dx = Math.abs(reg.x - ssv.x);
      const dy = Math.abs(reg.y - ssv.y);
      if (dy <= 26 && dx <= 110 && dx < bestDist) {
        bestDist = dx;
        bestSsv = ssv;
      }
    }
    if (bestSsv) {
      pairedSsvIds.add(bestSsv.id);
      regPairedMap.set(reg.id, bestSsv);
    }
  }

  // Collect connected ports per node
  const connectedPortsMap = new Map();
  nodes.forEach((n) => connectedPortsMap.set(n.id, new Set()));

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const includePt = (x, y, padX = 0, padY = 0) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x - padX < minX) minX = x - padX;
    if (x + padX > maxX) maxX = x + padX;
    if (y - padY < minY) minY = y - padY;
    if (y + padY > maxY) maxY = y + padY;
  };

  for (const n of nodes) {
    const padX = n.type === 'drs' || n.type === 'outlet' ? 72 : 46;
    const padY = n.type === 'rv' || n.type === 'reg' || n.type === 'ssv' ? 60 : 46;
    includePt(Number(n.x) || 0, Number(n.y) || 0, padX, padY);
  }

  for (const edge of edges) {
    const res = resolveEdgePolyline(edge, nodeMap, edgeMap);
    if (!res?.points || res.points.length < 2) continue;
    if (res.srcPort?.nodeId && connectedPortsMap.has(res.srcPort.nodeId)) {
      connectedPortsMap.get(res.srcPort.nodeId).add(res.srcPort.id);
    }
    if (res.dstPort?.nodeId && connectedPortsMap.has(res.dstPort.nodeId)) {
      connectedPortsMap.get(res.dstPort.nodeId).add(res.dstPort.id);
    }
    for (const p of res.points) {
      includePt(p.x, p.y, 16, 16);
    }
  }

  if (!Number.isFinite(minX)) {
    return {
      nodeMap,
      edgeMap,
      pairedSsvIds,
      regPairedMap,
      connectedPortsMap,
      viewBox: '0 0 900 580',
    };
  }

  const margin = 30;
  const vbX = Math.floor(minX - margin);
  const vbY = Math.floor(minY - margin);
  const vbW = Math.max(260, Math.ceil(maxX - minX + margin * 2));
  const vbH = Math.max(180, Math.ceil(maxY - minY + margin * 2));

  return {
    nodeMap,
    edgeMap,
    pairedSsvIds,
    regPairedMap,
    connectedPortsMap,
    viewBox: `${vbX} ${vbY} ${vbW} ${vbH}`,
  };
}

/**
 * Shared standalone print stylesheet ensuring crisp 1169 × 827 landscape CAD sheet rendering
 * in both screen preview and native vector PDF printing (`@media print`).
 */
export function getPrintSheetCss(paperSize = 'A4') {
  const isA3 = paperSize === 'A3';
  const pageRule = isA3 ? 'size: A3 landscape; margin: 6mm;' : 'size: A4 landscape; margin: 5mm;';
  const sheetW = isA3 ? '408mm' : '287mm';
  const sheetH = isA3 ? '285mm' : '198mm';
  const scaleFactor = isA3 ? 1.25 : 1;
  const itemNoColW = isA3 ? '68px' : '54px';

  return `
    @page {
      ${pageRule}
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: #E2E8F0;
      color: #000000;
      font-family: Arial, Helvetica, 'Liberation Sans', sans-serif;
    }

    .pdf-preview-bar {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 20px;
      background: #0F172A;
      color: #F8FAFC;
      font-size: 13px;
      border-bottom: 1px solid #334155;
    }
    .pdf-preview-bar .meta {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .pdf-preview-bar .pill {
      background: #1E293B;
      border: 1px solid #475569;
      padding: 2px 8px;
      border-radius: 4px;
      font-family: monospace;
      font-size: 11px;
    }
    .pdf-preview-bar .actions {
      display: flex;
      gap: 8px;
    }
    .pdf-preview-bar button {
      cursor: pointer;
      border-radius: 4px;
      padding: 6px 14px;
      font-size: 12px;
      font-weight: 600;
      border: 1px solid transparent;
    }
    .pdf-btn-print {
      background: #2563EB;
      color: #FFFFFF;
    }
    .pdf-btn-print:hover {
      background: #1D4ED8;
    }
    .pdf-btn-close {
      background: transparent;
      color: #CBD5E1;
      border-color: #475569;
    }
    .pdf-btn-close:hover {
      background: #1E293B;
    }

    .pdf-sheet-stage {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 18px;
      padding: 18px;
    }

    .bgdcl-print-bundle {
      display: flex;
      flex-direction: column;
      gap: 18px;
      align-items: center;
    }

    /* Official 4-zone BGDCL CAD Sheet (1169 x 827 ratio) */
    .bgdcl-pid-sheet {
      width: ${sheetW};
      height: ${sheetH};
      background: #FFFFFF;
      color: #000000;
      border: 1.8px solid #000000;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      font-family: Arial, Helvetica, 'Liberation Sans', sans-serif;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.22);
    }

    .bgdcl-top-zone {
      flex: 0 0 71%;
      height: 71%;
      min-height: 0;
      display: flex;
      border-bottom: 1.5px solid #000000;
    }

    .bgdcl-viewport {
      width: 78%;
      height: 100%;
      border-right: 1.5px solid #000000;
      padding: 3.5mm;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #FFFFFF;
      overflow: hidden;
    }

    .bgdcl-params {
      width: 22%;
      height: 100%;
      display: flex;
      flex-direction: column;
      font-size: ${(7.2 * scaleFactor).toFixed(2)}pt;
      line-height: 1.24;
    }

    .bgdcl-param-cell {
      padding: 1.6mm 2.2mm;
      border-bottom: 1px solid #000000;
    }
    .bgdcl-param-header {
      font-weight: 700;
      font-size: ${(7.5 * scaleFactor).toFixed(2)}pt;
      letter-spacing: 0.12px;
    }
    .bgdcl-param-label {
      font-weight: 600;
    }
    .bgdcl-param-split {
      display: grid;
      grid-template-columns: 1fr 1fr;
      border-bottom: 1px solid #000000;
    }
    .bgdcl-param-split > div {
      padding: 1.5mm 2mm;
      font-size: ${(6.6 * scaleFactor).toFixed(2)}pt;
      line-height: 1.22;
    }
    .bgdcl-param-split > div:first-child {
      border-right: 1px solid #000000;
    }

    .bgdcl-sign-box {
      flex: 1 1 0;
      min-height: 12mm;
      display: flex;
      flex-direction: column;
      border-bottom: 1px solid #000000;
    }
    .bgdcl-sign-box:last-child {
      border-bottom: none;
    }
    .bgdcl-sign-label {
      padding: 0.9mm 2.2mm;
      border-bottom: 1px solid #000000;
      font-weight: 600;
      font-size: ${(6.9 * scaleFactor).toFixed(2)}pt;
    }
    .bgdcl-sign-body {
      flex: 1;
      display: flex;
      align-items: flex-end;
      padding: 0.9mm 2.2mm;
      font-size: ${(6.9 * scaleFactor).toFixed(2)}pt;
      color: #111111;
    }

    /* BOTTOM ZONE (29% height): 69% Balanced 2-Col BOM + 31% Title Block */
    .bgdcl-bottom-zone {
      flex: 0 0 29%;
      height: 29%;
      min-height: 0;
      display: flex;
    }

    .bgdcl-bom-zone {
      width: 69%;
      height: 100%;
      border-right: 1.5px solid #000000;
      display: flex;
      flex-direction: column;
    }

    .bgdcl-bom-title {
      text-align: center;
      font-weight: 600;
      font-size: ${(8.2 * scaleFactor).toFixed(2)}pt;
      padding: 1mm 2mm;
      border-bottom: 1px solid #000000;
      letter-spacing: 0.15px;
      flex-shrink: 0;
    }

    .bgdcl-bom-cols {
      flex: 1;
      min-height: 0;
      display: grid;
      grid-template-columns: 1fr 1fr;
    }

    .bgdcl-bom-col {
      position: relative;
      height: 100%;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .bgdcl-bom-col:first-child {
      border-right: 1px solid #000000;
    }

    /* Full-height structural vertical divider between ITEM NO and ITEM DESCRIPTION */
    .bgdcl-bom-vline {
      position: absolute;
      top: 0;
      bottom: 0;
      left: ${itemNoColW};
      width: 1px;
      background: #000000;
      pointer-events: none;
      z-index: 2;
    }

    .bgdcl-bom-head-row {
      display: grid;
      grid-template-columns: ${itemNoColW} 1fr;
      border-bottom: 1px solid #000000;
      flex-shrink: 0;
      font-weight: 600;
      font-size: ${(6.8 * scaleFactor).toFixed(2)}pt;
    }
    .bgdcl-bom-head-no {
      padding: 0.9mm 1mm;
      text-align: center;
      white-space: nowrap;
    }
    .bgdcl-bom-head-desc {
      padding: 0.9mm 2mm 0.9mm 2.2mm;
      text-align: left;
      white-space: nowrap;
    }

    .bgdcl-bom-rows {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }

    .bgdcl-bom-row {
      display: grid;
      grid-template-columns: ${itemNoColW} 1fr;
      align-items: start;
    }

    .bgdcl-bom-no {
      text-align: center;
      font-weight: 600;
      white-space: nowrap;
    }

    .bgdcl-bom-desc {
      min-width: 0;
      padding-left: 6px !important;
      padding-right: 4px !important;
    }
    .bgdcl-bom-desc div {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bgdcl-bom-footnote {
      flex-shrink: 0;
      border-top: 1px solid #000000;
      padding: 4px 8px;
      display: flex;
      align-items: center;
      font-size: ${(6.2 * scaleFactor).toFixed(2)}pt;
      line-height: 1.25;
      color: #222222;
      font-style: italic;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* PAGE 2+ COMPLETE BILL OF MATERIALS ANNEXURE */
    .bgdcl-annex-sheet {
      width: ${sheetW};
      min-height: ${sheetH};
      background: #FFFFFF;
      color: #000000;
      border: 1.8px solid #000000;
      display: flex;
      flex-direction: column;
      font-family: Arial, Helvetica, 'Liberation Sans', sans-serif;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.22);
      page-break-before: always;
      break-before: page;
    }

    .bgdcl-annex-header {
      display: flex;
      justify-content: space-between;
      align-items: stretch;
      border-bottom: 1.5px solid #000000;
    }

    .bgdcl-annex-brand {
      flex: 1;
      padding: 2.5mm 3.5mm;
      border-right: 1.5px solid #000000;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 0.8mm;
    }
    .bgdcl-annex-company {
      font-weight: 700;
      font-size: ${(10.5 * scaleFactor).toFixed(2)}pt;
      letter-spacing: 0.2px;
    }
    .bgdcl-annex-title {
      font-weight: 600;
      font-size: ${(8.2 * scaleFactor).toFixed(2)}pt;
      letter-spacing: 0.15px;
    }

    .bgdcl-annex-meta {
      width: 34%;
      display: grid;
      grid-template-columns: 35% 65%;
      font-size: ${(7.2 * scaleFactor).toFixed(2)}pt;
    }
    .bgdcl-annex-meta > div {
      padding: 1.1mm 2mm;
      border-bottom: 1px solid #000000;
      border-right: 1px solid #000000;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .bgdcl-annex-meta > div:nth-child(2n) {
      border-right: none;
    }
    .bgdcl-annex-meta > div:nth-last-child(-n+2) {
      border-bottom: none;
    }
    .bgdcl-annex-meta .k {
      font-weight: 600;
    }

    .bgdcl-annex-body {
      flex: 1;
      padding: 3mm 3.5mm;
    }

    table.bgdcl-full-bom-table {
      width: 100%;
      border-collapse: collapse;
      font-size: ${(7.4 * scaleFactor).toFixed(2)}pt;
      line-height: 1.28;
    }
    table.bgdcl-full-bom-table thead {
      display: table-header-group;
    }
    table.bgdcl-full-bom-table tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    table.bgdcl-full-bom-table th {
      font-weight: 700;
      font-size: ${(7.2 * scaleFactor).toFixed(2)}pt;
      text-align: left;
      padding: 1.4mm 2mm;
      border: 1px solid #000000;
      background: #F3F4F6;
    }
    table.bgdcl-full-bom-table td {
      padding: 1.2mm 2mm;
      border: 1px solid #000000;
      vertical-align: middle;
    }
    table.bgdcl-full-bom-table td.c-center,
    table.bgdcl-full-bom-table th.c-center {
      text-align: center;
    }
    table.bgdcl-full-bom-table td.c-qty {
      text-align: center;
      font-weight: 600;
      white-space: nowrap;
    }
    table.bgdcl-full-bom-table td.c-tag {
      text-align: center;
      font-size: ${(6.8 * scaleFactor).toFixed(2)}pt;
      white-space: nowrap;
    }
    table.bgdcl-full-bom-table td.c-extra {
      text-align: center;
      white-space: nowrap;
    }
    table.bgdcl-full-bom-table tr.adjusted-row td {
      background: #F5F5F5;
    }
    table.bgdcl-full-bom-table tr.adjusted-row td.c-extra,
    table.bgdcl-full-bom-table tr.adjusted-row td.c-order {
      font-weight: 800;
    }
    table.bgdcl-full-bom-table tr.summary-row td {
      font-weight: 700;
      background: #F9FAFB;
      padding: 1.6mm 2mm;
    }

    .bgdcl-annex-footer {
      border-top: 1.5px solid #000000;
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      font-size: ${(7 * scaleFactor).toFixed(2)}pt;
    }
    .bgdcl-annex-footer > div {
      padding: 1.8mm 2.2mm;
      border-right: 1px solid #000000;
      min-height: 10mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .bgdcl-annex-footer > div:last-child {
      border-right: none;
    }
    .bgdcl-annex-footer .fk {
      font-weight: 700;
      font-size: ${(6.6 * scaleFactor).toFixed(2)}pt;
    }

    /* Official BGDCL Title Block (31% width) */
    .bgdcl-title-zone {
      width: 31%;
      height: 100%;
      display: flex;
      flex-direction: column;
      font-size: ${(7.2 * scaleFactor).toFixed(2)}pt;
    }

    .bgdcl-company-bar {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 2mm;
      padding: 1.6mm 2mm 1.3mm 2mm;
      border-bottom: 1px solid #000000;
    }
    .bgdcl-company-name {
      font-weight: 700;
      font-size: ${(9.2 * scaleFactor).toFixed(2)}pt;
      letter-spacing: 0.15px;
      text-align: center;
    }

    .bgdcl-subtitle-bar {
      text-align: center;
      font-weight: 600;
      font-size: ${(6.9 * scaleFactor).toFixed(2)}pt;
      padding: 1mm 2mm;
      border-bottom: 1px solid #000000;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bgdcl-meta-grid {
      display: grid;
      grid-template-columns: 33% 32% 35%;
      border-bottom: 1px solid #000000;
      text-align: center;
      font-size: ${(6.7 * scaleFactor).toFixed(2)}pt;
    }
    .bgdcl-meta-cell {
      padding: 0.9mm 1.3mm;
      border-right: 1px solid #000000;
      border-bottom: 1px solid #000000;
      min-height: 4.3mm;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .bgdcl-meta-cell:nth-child(3n) {
      border-right: none;
    }
    .bgdcl-meta-cell:nth-child(n+4) {
      border-bottom: none;
      font-weight: 600;
    }

    .bgdcl-tb-rows {
      flex: 1;
      display: flex;
      flex-direction: column;
    }
    .bgdcl-tb-row {
      flex: 1;
      display: grid;
      grid-template-columns: 34% 66%;
      border-bottom: 1px solid #000000;
      align-items: center;
      min-height: 0;
    }
    .bgdcl-tb-row:last-child {
      border-bottom: none;
    }
    .bgdcl-tb-key {
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 600;
      font-size: ${(6.8 * scaleFactor).toFixed(2)}pt;
      border-right: 1px solid #000000;
      padding: 0 1.4mm;
    }
    .bgdcl-tb-val {
      padding: 0 2mm;
      font-size: ${(7.1 * scaleFactor).toFixed(2)}pt;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    @media print {
      html, body {
        background: #FFFFFF;
      }
      .pdf-preview-bar {
        display: none !important;
      }
      .pdf-sheet-stage {
        padding: 0;
        display: block;
      }
      .bgdcl-print-bundle {
        display: block;
        gap: 0;
      }
      .bgdcl-pid-sheet {
        width: 100%;
        height: ${isA3 ? '284mm' : '198mm'};
        box-shadow: none;
        page-break-inside: avoid;
      }
      .bgdcl-annex-sheet {
        width: 100%;
        min-height: ${isA3 ? '284mm' : '198mm'};
        box-shadow: none;
      }
    }
  `;
}

/**
 * Builds the standalone vector-print HTML document wrapping the rendered `PrintPidSheet` DOM markup.
 */
export function buildPrintSheetDocumentHtml({
  sheetMarkup,
  title = 'CMS Official P&ID',
  paperSize = 'A4',
  bomSummary = '',
}) {
  const css = getPrintSheetCss(paperSize);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escHtml(title)} — Official BGDCL P&amp;ID Sheet (${paperSize} Landscape)</title>
  <style>${css}</style>
</head>
<body>
  <div class="pdf-preview-bar">
    <div class="meta">
      <strong>Official Engineering P&amp;ID Sheet</strong>
      <span class="pill">${escHtml(paperSize)} Landscape · 1169×827 Vector CAD</span>
      ${bomSummary ? `<span class="pill">${escHtml(bomSummary)}</span>` : ''}
    </div>
    <div class="actions">
      <button type="button" class="pdf-btn-print" onclick="window.print()">Print / Save as PDF</button>
      <button type="button" class="pdf-btn-close" onclick="window.close()">Close</button>
    </div>
  </div>
  <div class="pdf-sheet-stage">
    ${sheetMarkup}
  </div>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () {
        window.print();
      }, 220);
    });
  </script>
</body>
</html>`;
}

/**
 * Opens a dedicated print-ready vector PDF window from the rendered offscreen `PrintPidSheet` element.
 */
export function exportPdfSheetFromElement(sheetElement, options = {}) {
  if (!sheetElement) return;
  const { title = 'CMS Official P&ID', paperSize = 'A4', bomSummary = '' } = options;

  // Clone and strip any preview transform wrapper styles so print dimensions are exact
  const clone = sheetElement.cloneNode(true);
  clone.removeAttribute('style');

  const html = buildPrintSheetDocumentHtml({
    sheetMarkup: clone.outerHTML,
    title,
    paperSize,
    bomSummary,
  });

  const win = window.open('', '_blank', 'width=1320,height=880');
  if (!win) {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^a-z0-9\-_]+/gi, '_').toLowerCase()}_official_pid_sheet.html`;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  win.document.open();
  win.document.write(html);
  win.document.close();
}
