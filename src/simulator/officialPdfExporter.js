import { aggregateCanvasBom } from '../engine/canvasBomAggregator.js';
import { renderCadPrintSvg, psigToBargLabel } from './cadSvgRenderer.js';

/**
 * Official 4-Zone BGDCL Landscape CAD P&ID PDF Exporter
 *
 * Generates a print-ready A4 Landscape engineering drawing sheet matching the
 * exact 4-zone Laksham DRS / Bakhrabad Gas Distribution Co. Ltd. layout:
 *  - Zone 1 (Top-Left):  Auto-fitted monochrome CAD P&ID vector SVG
 *  - Zone 2 (Top-Right): Design Parameters & Engineering Sign-off blocks
 *  - Zone 3 (Bottom-Left): 2-Column Bill of Materials strictly derived from live canvas
 *  - Zone 4 (Bottom-Right): BGDCL Official Drawing Title Block
 */

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Groups strictly canvas-driven BOM items by equipment family (`groupType`),
 * mirroring the Laksham DRS numbered/lettered major components table format
 * (e.g., 01 a. 6" 150# Insulating Joint (2 NOS) / b. 4" 150# Insulating Joint (1 NO)).
 */
function buildGroupedBomEntries(canvasBomItems = []) {
  const familyOrder = [];
  const byFamily = new Map();

  for (const item of canvasBomItems) {
    const fam = item.groupType || item.key;
    if (!byFamily.has(fam)) {
      byFamily.set(fam, []);
      familyOrder.push(fam);
    }
    byFamily.get(fam).push(item);
  }

  return familyOrder.map((fam, idx) => {
    const list = byFamily.get(fam);
    const itemNo = String(idx + 1).padStart(2, '0');
    const lines = list.map((it, subIdx) => {
      const qtyTag = it.qty === 1 ? '1 NO' : `${it.qty} NOS`;
      const desc = `${it.spec} ${it.name} (${qtyTag})`;
      const prefix = list.length > 1 ? `${String.fromCharCode(97 + subIdx)}. ` : '';
      return `${prefix}${desc}`;
    });
    return { itemNo, lines };
  });
}

function deriveConnectionSummary(nodes = [], calcResults = {}) {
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
 * Pure HTML builder for the Official 4-Zone BGDCL Landscape CAD Drawing Sheet.
 * Exported directly so automated tests and previews can verify the generated markup.
 */
export function buildOfficialPdfHtml({
  projectTitle = 'CMS Station',
  nodes = [],
  edges = [],
  inputs = {},
  calcResults = {},
}) {
  const cleanTitle = (projectTitle || 'Natural Gas CMS').trim();
  const titleUpper = cleanTitle.toUpperCase();
  const sensingLineFactor = calcResults?.regulatorSizing?.sensingLineFactor || 10;
  const sensingLineInches = calcResults?.regulatorSizing?.sensingLineInches || 60;

  // Strictly canvas-driven BOM (never uses unplaced or hardcoded items)
  const canvasBom = aggregateCanvasBom(nodes, edges, sensingLineFactor, sensingLineInches);
  const groupedBom = buildGroupedBomEntries(canvasBom.items);

  // Split grouped BOM evenly across Left and Right columns
  const splitIdx = Math.ceil(groupedBom.length / 2);
  const leftBom = groupedBom.slice(0, splitIdx);
  const rightBom = groupedBom.slice(splitIdx);
  const rowCount = Math.max(leftBom.length, rightBom.length);

  const inletPsig = Number(inputs?.sourcePressure) || 60;
  const outletPsig = Number(inputs?.reqPressure) || 15;
  const inletBarg = psigToBargLabel(inletPsig);
  const outletBarg = psigToBargLabel(outletPsig);

  const totalLoad = Number(calcResults?.totalLoad) || 0;
  const mmscfd = ((totalLoad * 35.3147 * 24) / 1_000_000).toFixed(2);
  const connectionText = deriveConnectionSummary(nodes, calcResults);

  const today = new Date();
  const revDate = `${String(today.getDate()).padStart(2, '0')}/${String(today.getMonth() + 1).padStart(2, '0')}/${today.getFullYear()}`;
  const drawingNo = `BGDCL/CMS/${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

  // Generate crisp monochrome CAD SVG in renderMode="cad-print"
  const cadSvg = renderCadPrintSvg(nodes, edges, {
    inletPressurePsig: inletPsig,
    outletPressurePsig: outletPsig,
  });

  const bomBodyHtml =
    rowCount === 0
      ? `<tr>
          <td colspan="4" class="bom-empty">
            No physical P&amp;ID components placed on canvas. Add equipment in the P&amp;ID Simulator to populate the Bill of Materials.
          </td>
        </tr>`
      : Array.from({ length: rowCount })
          .map((_, i) => {
            const L = leftBom[i];
            const R = rightBom[i];
            return `<tr>
              <td class="bom-no">${L ? escHtml(L.itemNo) : ''}</td>
              <td class="bom-desc">${L ? L.lines.map((l) => `<div>${escHtml(l)}</div>`).join('') : ''}</td>
              <td class="bom-no">${R ? escHtml(R.itemNo) : ''}</td>
              <td class="bom-desc">${R ? R.lines.map((l) => `<div>${escHtml(l)}</div>`).join('') : ''}</td>
            </tr>`;
          })
          .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escHtml(cleanTitle)} — Official CAD P&amp;ID Drawing</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 5mm;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: #E5E7EB;
      color: #000000;
      font-family: Arial, Helvetica, 'Liberation Sans', sans-serif;
    }

    /* Screen preview toolbar (hidden on print/PDF) */
    .preview-bar {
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
    .preview-bar .meta {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .preview-bar .pill {
      background: #1E293B;
      border: 1px solid #475569;
      padding: 2px 8px;
      border-radius: 4px;
      font-family: monospace;
      font-size: 11px;
    }
    .preview-bar .actions {
      display: flex;
      gap: 8px;
    }
    .preview-bar button {
      cursor: pointer;
      border-radius: 4px;
      padding: 6px 14px;
      font-size: 12px;
      font-weight: 600;
      border: 1px solid transparent;
    }
    .btn-print {
      background: #2563EB;
      color: #FFFFFF;
    }
    .btn-print:hover {
      background: #1D4ED8;
    }
    .btn-close {
      background: transparent;
      color: #CBD5E1;
      border-color: #475569;
    }
    .btn-close:hover {
      background: #1E293B;
    }

    /* Landscape A4 Engineering Sheet Frame */
    .sheet-wrapper {
      display: flex;
      justify-content: center;
      padding: 16px;
    }

    .drawing-sheet {
      width: 287mm;
      height: 198mm;
      background: #FFFFFF;
      border: 1.6px solid #000000;
      display: flex;
      flex-direction: column;
      box-shadow: 0 8px 28px rgba(15, 23, 42, 0.22);
      overflow: hidden;
    }

    /* TOP HALF: Zone 1 (Main Drawing) + Zone 2 (Design Parameters) */
    .top-band {
      flex: 1 1 70%;
      min-height: 0;
      display: flex;
      border-bottom: 1.5px solid #000000;
    }

    .zone-canvas {
      width: 77%;
      height: 100%;
      border-right: 1.5px solid #000000;
      padding: 4mm;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #FFFFFF;
      overflow: hidden;
    }

    .zone-params {
      width: 23%;
      height: 100%;
      display: flex;
      flex-direction: column;
      font-size: 7.5pt;
      line-height: 1.28;
    }

    .param-row {
      padding: 2.2mm 2.5mm;
      border-bottom: 1px solid #000000;
    }
    .param-title {
      font-weight: 700;
      font-size: 7.8pt;
      letter-spacing: 0.15px;
    }
    .param-label {
      font-weight: 600;
    }
    .param-split {
      display: grid;
      grid-template-columns: 1fr 1fr;
      border-bottom: 1px solid #000000;
    }
    .param-split > div {
      padding: 2mm 2.2mm;
      font-size: 6.9pt;
      line-height: 1.25;
    }
    .param-split > div:first-child {
      border-right: 1px solid #000000;
    }

    .sign-block {
      flex: 1 1 0;
      display: flex;
      flex-direction: column;
      border-bottom: 1px solid #000000;
      min-height: 16mm;
    }
    .sign-block:last-child {
      border-bottom: none;
    }
    .sign-header {
      padding: 1.2mm 2.5mm;
      border-bottom: 1px solid #000000;
      font-weight: 600;
      font-size: 7.2pt;
    }
    .sign-space {
      flex: 1;
    }

    /* BOTTOM HALF: Zone 3 (2-Column BOM) + Zone 4 (Official BGDCL Title Block) */
    .bottom-band {
      flex: 0 0 30%;
      display: flex;
      min-height: 0;
    }

    .zone-bom {
      width: 68%;
      height: 100%;
      border-right: 1.5px solid #000000;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .bom-banner {
      text-align: center;
      font-weight: 600;
      font-size: 8.5pt;
      padding: 1.3mm 2mm;
      border-bottom: 1px solid #000000;
      letter-spacing: 0.2px;
    }

    .bom-table-wrap {
      flex: 1;
      overflow: hidden;
    }

    table.bom-table {
      width: 100%;
      height: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      font-size: 6.9pt;
      line-height: 1.24;
    }
    table.bom-table th {
      font-weight: 600;
      font-size: 7pt;
      padding: 1.1mm 1.8mm;
      border-bottom: 1px solid #000000;
      border-right: 1px solid #000000;
      text-align: left;
    }
    table.bom-table th.col-no {
      width: 8%;
      text-align: center;
    }
    table.bom-table th.col-desc {
      width: 42%;
    }
    table.bom-table th:last-child {
      border-right: none;
    }

    table.bom-table td {
      padding: 1mm 1.8mm;
      vertical-align: top;
      border-right: 1px solid #000000;
    }
    table.bom-table td:last-child {
      border-right: none;
    }
    table.bom-table td.bom-no {
      text-align: center;
      font-weight: 600;
      white-space: nowrap;
    }
    table.bom-table td.bom-desc div {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    table.bom-table td.bom-empty {
      text-align: center;
      vertical-align: middle;
      font-style: italic;
      padding: 8mm 4mm;
      border-right: none;
    }

    /* Zone 4: Official BGDCL Title Block */
    .zone-titleblock {
      width: 32%;
      height: 100%;
      display: flex;
      flex-direction: column;
      font-size: 7.4pt;
    }

    .tb-company {
      text-align: center;
      font-weight: 700;
      font-size: 9.8pt;
      padding: 2.2mm 2mm 1.8mm 2mm;
      border-bottom: 1px solid #000000;
      letter-spacing: 0.25px;
    }

    .tb-subtitle {
      text-align: center;
      font-weight: 600;
      font-size: 7pt;
      padding: 1.3mm 2mm;
      border-bottom: 1px solid #000000;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .tb-meta-grid {
      display: grid;
      grid-template-columns: 34% 32% 34%;
      border-bottom: 1px solid #000000;
      text-align: center;
      font-size: 6.9pt;
    }
    .tb-meta-cell {
      padding: 1.1mm 1.5mm;
      border-right: 1px solid #000000;
      border-bottom: 1px solid #000000;
      min-height: 4.8mm;
    }
    .tb-meta-cell:nth-child(3n) {
      border-right: none;
    }
    .tb-meta-cell:nth-child(n+4) {
      border-bottom: none;
      font-weight: 600;
    }

    .tb-rows {
      flex: 1;
      display: flex;
      flex-direction: column;
    }
    .tb-row {
      flex: 1;
      display: grid;
      grid-template-columns: 34% 66%;
      border-bottom: 1px solid #000000;
      align-items: center;
    }
    .tb-row:last-child {
      border-bottom: none;
    }
    .tb-row-label {
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 600;
      font-size: 7pt;
      border-right: 1px solid #000000;
      padding: 0 1.5mm;
    }
    .tb-row-val {
      padding: 0 2.5mm;
      font-size: 7.4pt;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    @media print {
      html, body {
        background: #FFFFFF;
      }
      .preview-bar {
        display: none !important;
      }
      .sheet-wrapper {
        padding: 0;
        display: block;
      }
      .drawing-sheet {
        width: 100%;
        height: 199mm;
        box-shadow: none;
        page-break-inside: avoid;
      }
    }
  </style>
</head>
<body>
  <div class="preview-bar">
    <div class="meta">
      <strong>Official CAD P&amp;ID Drawing Sheet</strong>
      <span class="pill">A4 Landscape · Monochrome CAD</span>
      <span class="pill">${canvasBom.uniqueCount} BOM Groups · ${canvasBom.totalQty} Nos.</span>
    </div>
    <div class="actions">
      <button type="button" class="btn-print" onclick="window.print()">Print / Save as PDF</button>
      <button type="button" class="btn-close" onclick="window.close()">Close</button>
    </div>
  </div>

  <div class="sheet-wrapper">
    <div class="drawing-sheet">
      <!-- TOP BAND: ZONE 1 (CAD SCHEMATIC) + ZONE 2 (DESIGN PARAMETERS) -->
      <div class="top-band">
        <div class="zone-canvas">
          ${cadSvg}
        </div>
        <div class="zone-params">
          <div class="param-row">
            <div class="param-title">DESIGN PARAMETERS FOR</div>
            <div class="param-title">${escHtml(titleUpper)}</div>
          </div>
          <div class="param-row">
            <div class="param-label">INLET/OUTLET CONNECTION:</div>
            <div>${escHtml(connectionText)}</div>
          </div>
          <div class="param-row">
            <div class="param-label">INLET/OUTLET PRESSURE:</div>
            <div>${escHtml(inletBarg)} / ${escHtml(outletBarg)} (${inletPsig} / ${outletPsig} psig)</div>
          </div>
          <div class="param-row">
            <div class="param-label">CAPACITY RANGE:</div>
            <div>${totalLoad > 0 ? `${totalLoad.toLocaleString()} m³/hr (${mmscfd} MMSCFD)` : 'MMSCFD'}</div>
          </div>
          <div class="param-split">
            <div>INSULATING JOINT<br/>MONOBLOCK TYPE<br/>AT INLET &amp; OUTLET</div>
            <div>FILTER 5<br/>MICRON MESH<br/>OR SMALLER</div>
          </div>
          <div class="param-row">
            SHUT OFF / REGULATING VALVE, 100% CAPACITY
          </div>
          <div class="param-row">
            RELIEF VALVE 5% STREAM CAPACITY
          </div>
          <div class="param-row">
            FLOW METER TURBINE TYPE WITH BUILT-IN STRAIGHTENING VANE, 100% STREAM CAPACITY
          </div>
          <div class="sign-block">
            <div class="sign-header">DESIGNED BY:</div>
            <div class="sign-space"></div>
          </div>
          <div class="sign-block">
            <div class="sign-header">CHECKED BY:</div>
            <div class="sign-space"></div>
          </div>
          <div class="sign-block">
            <div class="sign-header">APPROVED BY:</div>
            <div class="sign-space"></div>
          </div>
        </div>
      </div>

      <!-- BOTTOM BAND: ZONE 3 (2-COL CANVAS BOM) + ZONE 4 (BGDCL TITLE BLOCK) -->
      <div class="bottom-band">
        <div class="zone-bom">
          <div class="bom-banner">Bill Of Materials ( Major Components)</div>
          <div class="bom-table-wrap">
            <table class="bom-table">
              <thead>
                <tr>
                  <th class="col-no">ITEM NO</th>
                  <th class="col-desc">ITEM DESCRIPTION</th>
                  <th class="col-no">ITEM NO</th>
                  <th class="col-desc">ITEM DESCRIPTION</th>
                </tr>
              </thead>
              <tbody>
                ${bomBodyHtml}
              </tbody>
            </table>
          </div>
        </div>

        <div class="zone-titleblock">
          <div class="tb-company">BAKHRABAD GAS DISTRIBUTION CO. LTD.</div>
          <div class="tb-subtitle">P&amp;ID OF ${escHtml(titleUpper)}</div>
          <div class="tb-meta-grid">
            <div class="tb-meta-cell">${escHtml(revDate)}</div>
            <div class="tb-meta-cell">CMS / DRS</div>
            <div class="tb-meta-cell">Not to be Scaled</div>
            <div class="tb-meta-cell">REV. DATE</div>
            <div class="tb-meta-cell">AREA</div>
            <div class="tb-meta-cell">SCALE</div>
          </div>
          <div class="tb-rows">
            <div class="tb-row">
              <div class="tb-row-label">CUSTOMER:</div>
              <div class="tb-row-val">${escHtml(cleanTitle)}</div>
            </div>
            <div class="tb-row">
              <div class="tb-row-label">DESIGNED BY:</div>
              <div class="tb-row-val"></div>
            </div>
            <div class="tb-row">
              <div class="tb-row-label">CHECKED BY:</div>
              <div class="tb-row-val"></div>
            </div>
            <div class="tb-row">
              <div class="tb-row-label">APPROVED BY:</div>
              <div class="tb-row-val"></div>
            </div>
            <div class="tb-row">
              <div class="tb-row-label">DRAWING NO:</div>
              <div class="tb-row-val">${escHtml(drawingNo)}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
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
 * Opens a dedicated Landscape A4 official CAD P&ID PDF sheet window and invokes print/Save-as-PDF.
 */
export function exportOfficialCadPdf({
  projectTitle,
  nodes = [],
  edges = [],
  inputs = {},
  calcResults = {},
}) {
  const html = buildOfficialPdfHtml({
    projectTitle,
    nodes,
    edges,
    inputs,
    calcResults,
  });

  const win = window.open('', '_blank', 'width=1280,height=860');
  if (!win) {
    // Fallback if popup blocker prevents new window: download HTML sheet cleanly or alert
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(projectTitle || 'cms_pid').replace(/[^a-z0-9\-_]+/gi, '_').toLowerCase()}_official_cad_pid.html`;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  win.document.open();
  win.document.write(html);
  win.document.close();
}
