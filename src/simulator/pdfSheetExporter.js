import { resolveEdgePolyline } from './portUtils.js';
import { psigToBargLabel } from './cadSvgRenderer.js';
import { aggregateCanvasBom } from '../engine/canvasBomAggregator.js';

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
 * lettered rows (`a. 6" 150# Insulating Joint (2 NOS)`, `b. 4" 150# ...`) split
 * cleanly into left (01–06) and right (07–12+) columns.
 */
export function buildOfficialBomColumns(
  nodes = [],
  edges = [],
  sensingLineFactor = 10,
  sensingLineInches = null
) {
  const aggregated = aggregateCanvasBom(
    nodes,
    edges,
    sensingLineFactor,
    sensingLineInches
  );
  const familyOrder = [];
  const byFamily = new Map();

  for (const item of aggregated.items) {
    const fam = item.groupType || item.key;
    if (!byFamily.has(fam)) {
      byFamily.set(fam, []);
      familyOrder.push(fam);
    }
    byFamily.get(fam).push(item);
  }

  const grouped = familyOrder.map((fam, idx) => {
    const list = byFamily.get(fam);
    const itemNo = String(idx + 1).padStart(2, '0');
    const lines = list.map((it, subIdx) => {
      const qtyUnit =
        it.customUnit === 'METER'
          ? `${it.qty} METER`
          : it.qty === 1
          ? '1 NO'
          : `${it.qty} NOS`;
      const baseDesc = it.officialName || `${it.spec} ${it.name}`;
      const prefix = `${String.fromCharCode(97 + subIdx)}. `;
      return `${prefix}${baseDesc} (${qtyUnit})`;
    });
    return { itemNo, lines };
  });

  // Match official BGDCL sheet: 01-06 on left, 07-12+ on right (or balanced split if >12)
  const splitIndex = grouped.length <= 12 ? Math.min(6, Math.ceil(grouped.length / 2)) : Math.ceil(grouped.length / 2);
  const left = grouped.slice(0, splitIndex);
  const right = grouped.slice(splitIndex);

  return {
    left,
    right,
    totalGroups: grouped.length,
    uniqueCount: aggregated.uniqueCount,
    totalQty: aggregated.totalQty,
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
      justify-content: center;
      padding: 18px;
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
      flex: 0 0 73%;
      height: 73%;
      min-height: 0;
      display: flex;
      border-bottom: 1.5px solid #000000;
    }

    .bgdcl-viewport {
      width: 78%;
      height: 100%;
      border-right: 1.5px solid #000000;
      padding: 4mm;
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
      font-size: ${(7.3 * scaleFactor).toFixed(2)}pt;
      line-height: 1.26;
    }

    .bgdcl-param-cell {
      padding: 1.9mm 2.3mm;
      border-bottom: 1px solid #000000;
    }
    .bgdcl-param-header {
      font-weight: 700;
      font-size: ${(7.6 * scaleFactor).toFixed(2)}pt;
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
      padding: 1.8mm 2mm;
      font-size: ${(6.7 * scaleFactor).toFixed(2)}pt;
      line-height: 1.24;
    }
    .bgdcl-param-split > div:first-child {
      border-right: 1px solid #000000;
    }

    .bgdcl-sign-box {
      flex: 1 1 0;
      min-height: 14mm;
      display: flex;
      flex-direction: column;
      border-bottom: 1px solid #000000;
    }
    .bgdcl-sign-box:last-child {
      border-bottom: none;
    }
    .bgdcl-sign-label {
      padding: 1mm 2.3mm;
      border-bottom: 1px solid #000000;
      font-weight: 600;
      font-size: ${(7 * scaleFactor).toFixed(2)}pt;
    }
    .bgdcl-sign-body {
      flex: 1;
      display: flex;
      align-items: flex-end;
      padding: 1mm 2.3mm;
      font-size: ${(7 * scaleFactor).toFixed(2)}pt;
      color: #111111;
    }

    /* BOTTOM ZONE (27% height): 69% BOM + 31% Title Block */
    .bgdcl-bottom-zone {
      flex: 0 0 27%;
      height: 27%;
      min-height: 0;
      display: flex;
    }

    .bgdcl-bom-zone {
      width: 69%;
      height: 100%;
      border-right: 1.5px solid #000000;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .bgdcl-bom-title {
      text-align: center;
      font-weight: 600;
      font-size: ${(8.3 * scaleFactor).toFixed(2)}pt;
      padding: 1.1mm 2mm;
      border-bottom: 1px solid #000000;
      letter-spacing: 0.15px;
    }

    .bgdcl-bom-wrap {
      flex: 1;
      min-height: 0;
      overflow: hidden;
    }

    table.bgdcl-bom-table {
      width: 100%;
      height: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      font-size: ${(6.7 * scaleFactor).toFixed(2)}pt;
      line-height: 1.22;
    }
    table.bgdcl-bom-table th {
      font-weight: 600;
      font-size: ${(6.8 * scaleFactor).toFixed(2)}pt;
      padding: 1mm 1.6mm;
      border-bottom: 1px solid #000000;
      border-right: 1px solid #000000;
      text-align: left;
    }
    table.bgdcl-bom-table th.col-no {
      width: 7.5%;
      text-align: center;
    }
    table.bgdcl-bom-table th.col-desc {
      width: 42.5%;
    }
    table.bgdcl-bom-table th:last-child {
      border-right: none;
    }
    table.bgdcl-bom-table td {
      padding: 0.85mm 1.6mm;
      vertical-align: top;
      border-right: 1px solid #000000;
    }
    table.bgdcl-bom-table td:last-child {
      border-right: none;
    }
    table.bgdcl-bom-table td.bom-no {
      text-align: center;
      font-weight: 600;
      white-space: nowrap;
    }
    table.bgdcl-bom-table td.bom-desc div {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    table.bgdcl-bom-table td.bom-empty {
      text-align: center;
      vertical-align: middle;
      font-style: italic;
      padding: 6mm 4mm;
      border-right: none;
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
      .bgdcl-pid-sheet {
        width: 100%;
        height: ${isA3 ? '284mm' : '199mm'};
        box-shadow: none;
        page-break-inside: avoid;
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
