import * as XLSX from 'xlsx';
import { resolveEdgePolyline } from './portUtils.js';
export { exportOfficialCadPdf, buildOfficialPdfHtml } from './officialPdfExporter.js';
export { exportPdfSheetFromElement, buildPrintSheetDocumentHtml } from './pdfSheetExporter.js';

function sanitizeFilename(name) {
  return (name || 'cms-design')
    .replace(/[^a-z0-9\-_]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
}

/**
 * Builds a BOM worksheet with an explicit procurement audit trail:
 * Design Qty (Canvas) | Extra / Spare Qty | Final Order Qty (=Design + Extra formula) | Status.
 */
function buildBomAuditSheet(headerRows, bomItems = [], selectedKeySet = null) {
  const hasSelection = selectedKeySet instanceof Set;
  const columns = [
    'Item No.',
    'Equipment Description',
    'Specification',
    'Rating / Standard',
    'Design Qty (Canvas)',
    'Extra / Spare Qty',
    'Final Order Qty',
    'Unit',
    'Category',
    'Source',
    'Status',
    'PDF Page 1',
  ];

  const dataRows = bomItems.map((b) => {
    const designQty = Number(b.canvasQty ?? b.qty) || 0;
    const extraQty = Math.max(0, Math.floor(Number(b.extraQty) || 0));
    const sourceLabel = b.isCustom ? 'Manual' : b.isAuto ? 'Auto' : 'Canvas';
    return [
      b.itemNo,
      b.name,
      b.spec,
      b.rating,
      designQty,
      extraQty,
      designQty + extraQty,
      b.unit,
      b.category,
      sourceLabel,
      extraQty > 0 ? `Adjusted (+${extraQty} spare)` : 'Exact',
      !hasSelection || selectedKeySet.has(b.key) ? 'Major' : 'Full Report',
    ];
  });

  const headerRowIdx = headerRows.length; // 0-based row index of the column header
  const firstDataIdx = headerRowIdx + 1;
  const lastDataIdx = headerRowIdx + dataRows.length;
  const totalDesign = dataRows.reduce((s, r) => s + r[4], 0);
  const totalExtra = dataRows.reduce((s, r) => s + r[5], 0);

  const rows = [
    ...headerRows,
    columns,
    ...dataRows,
    ...(dataRows.length > 0
      ? [['', 'TOTAL', '', '', totalDesign, totalExtra, totalDesign + totalExtra, '', '', '', '', '']]
      : []),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);

  // Live Excel formulas so the order column always equals Design + Extra after manual edits
  const enc = (r, c) => XLSX.utils.encode_cell({ r, c });
  for (let r = firstDataIdx; r <= lastDataIdx; r++) {
    const cell = ws[enc(r, 6)];
    if (cell) {
      cell.t = 'n';
      cell.f = `${enc(r, 4)}+${enc(r, 5)}`;
    }
  }
  if (dataRows.length > 0) {
    const totalIdx = lastDataIdx + 1;
    [4, 5, 6].forEach((c) => {
      const cell = ws[enc(totalIdx, c)];
      if (cell) {
        cell.t = 'n';
        cell.f = `SUM(${enc(firstDataIdx, c)}:${enc(lastDataIdx, c)})`;
      }
    });
  }

  ws['!cols'] = [
    { wch: 9 },
    { wch: 36 },
    { wch: 38 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 10 },
    { wch: 18 },
    { wch: 11 },
    { wch: 22 },
    { wch: 12 },
  ];
  return { ws, totalDesign, totalExtra };
}

/**
 * Exports strictly canvas-driven Materials List (BOM) as a dedicated Excel (.xlsx) sheet.
 * Retains 100% of canvas items, tags each row with `PDF Page 1` ("Major" vs "Full Report"),
 * and records Design / Extra / Final Order quantities as an auditable procurement trail.
 */
export function exportCanvasBomToExcel(
  projectTitle,
  canvasBomItems = [],
  selectedKeySet = null
) {
  const wb = XLSX.utils.book_new();
  const hasSelection = selectedKeySet instanceof Set;
  const page1Count = hasSelection
    ? canvasBomItems.filter((b) => selectedKeySet.has(b.key)).length
    : canvasBomItems.length;
  const totalDesign = canvasBomItems.reduce(
    (s, r) => s + (Number(r.canvasQty ?? r.qty) || 0),
    0
  );
  const totalExtra = canvasBomItems.reduce((s, r) => s + (Number(r.extraQty) || 0), 0);

  const headerRows = [
    ['Natural Gas CMS P&ID — Live Canvas Materials List (BOM)'],
    ['Project Title', projectTitle],
    ['Exported At', new Date().toLocaleString()],
    ['Unique Line Items', canvasBomItems.length],
    ['Page 1 Major BOM Items', page1Count],
    ['Total Design Qty (Canvas)', `${totalDesign} Nos.`],
    ['Extra / Spare Qty', `+${totalExtra} Nos.`],
    ['Total Final Order Qty', `${totalDesign + totalExtra} Nos.`],
    [],
  ];
  const { ws } = buildBomAuditSheet(headerRows, canvasBomItems, selectedKeySet);
  XLSX.utils.book_append_sheet(wb, ws, 'Canvas Materials List');
  XLSX.writeFile(wb, `${sanitizeFilename(projectTitle)}_canvas_bom.xlsx`);
}

/**
 * Exports full CMS Calculation Report & BOM as a multi-sheet Excel (.xlsx) workbook.
 */
export function exportToExcel(
  projectTitle,
  inputs,
  calcResults,
  bom,
  selectedKeySet = null
) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Executive Summary & Given Data
  const summaryRows = [
    ['Natural Gas CMS Auto-Designer — Engineering Calculation Datasheet'],
    ['Project Title', projectTitle],
    ['Generated At', new Date().toLocaleString()],
    [],
    ['STATION CLASSIFICATION'],
    ['CMS Type', calcResults.cmsClass.code],
    ['Max Station Capacity', `${calcResults.cmsClass.maxCapacity} m³/hr`],
    ['Pressure Rating', calcResults.cmsClass.ansiClass],
    ['Total Connected Load', `${calcResults.totalLoad} m³/hr`],
    ['Design Flow (with Safety Margin)', `${calcResults.pipeSizing.designFlowM3Hr} m³/hr (${calcResults.pipeSizing.designFlowScfh} SCFH)`],
    [],
    ['GIVEN DATA & CONSTANTS'],
    ['Source Pressure (Outlet of DRS)', `${inputs.sourcePressure} psig`],
    ['Required Outlet Pressure', `${inputs.reqPressure} psig`],
    ['Min Operating Press. (Inlet Pipe)', `${calcResults.pipeSizing.minOperatingPressurePsig} psig`],
    ['Regulator Inlet Pressure (P1)', `${calcResults.regulatorSizing.p1Psig} psig`],
    ['Regulator Outlet Pressure (P2)', `${calcResults.regulatorSizing.p2Psig} psig`],
    ['Limiting Gas Velocity', `${inputs.constants.limitingVelocity} ft/sec`],
    ['Safety Margin Factor', `${inputs.constants.safetyMargin}x`],
    ['Natural Gas Specific Gravity', inputs.constants.specificGravity],
    ['Regulator Brand', calcResults.regulatorSizing.brandName || calcResults.regulatorSizing.selectedRegulator.brandName],
    [
      'Valve Sizing Coefficient C1',
      `${calcResults.regulatorSizing.effectiveC1 ?? calcResults.regulatorSizing.c1} (${
        calcResults.regulatorSizing.c1Mode === 'table' ? 'Table Auto' : 'Fixed'
      })`,
    ],
    ['Max Meter Load Factor', `${inputs.constants.maxMeterLoadFactor}%`],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 34 }, { wch: 42 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // Sheet 2: Pipe & Regulator Sizing
  const sizingRows = [
    ['PIPE SIZING (VELOCITY FORMULA: D = sqrt((0.75 * Q) / (P * V)))'],
    ['Pipeline Section', 'Operating Pressure', 'Calculated ID (in)', 'Selected Pipe', 'Actual ID (in)', 'Actual Velocity (ft/s)'],
    ...calcResults.pipeSizing.sections.map((s) => [
      s.name,
      s.pressureLabel,
      s.calculatedId,
      s.selectedPipe,
      s.actualId,
      s.actualVelocity,
    ]),
    [],
    ['REGULATOR SIZING (Cg & SENSING LINE)'],
    ['Regulator Brand', calcResults.regulatorSizing.brandName || calcResults.regulatorSizing.selectedRegulator.brandName],
    ['Selected Size', `${calcResults.regulatorSizing.selectedSizeInch ?? calcResults.regulatorSizing.selectedRegulator.nominalSize}" (${calcResults.regulatorSizing.selectedRegulator.ansiClass})`],
    ['Inlet Pressure P1', `${calcResults.regulatorSizing.p1Psig} psig (${calcResults.regulatorSizing.p1Psia} psia)`],
    ['Outlet Pressure P2', `${calcResults.regulatorSizing.p2Psig} psig (${calcResults.regulatorSizing.p2Psia} psia)`],
    ['Pressure Drop Ratio (P1-P2)/P1', calcResults.regulatorSizing.dropRatio],
    ['Flow Regime', calcResults.regulatorSizing.flowRegime],
    [
      'Active Valve Coeff. C1',
      `${calcResults.regulatorSizing.effectiveC1 ?? calcResults.regulatorSizing.c1} (${
        calcResults.regulatorSizing.c1Mode === 'table' ? 'Table Auto' : 'Fixed'
      } · Table C1 = ${calcResults.regulatorSizing.modelC1 ?? calcResults.regulatorSizing.tableC1})`,
    ],
    ['Required Cg', calcResults.regulatorSizing.requiredCg],
    ['Max Cg', calcResults.regulatorSizing.maxCg ?? calcResults.regulatorSizing.selectedRegulator.ratedCg],
    ['Regulator Load %', `${(calcResults.regulatorSizing.regulatorLoadPct ?? calcResults.regulatorSizing.selectedRegulator.utilizationPct).toFixed(1)}%`],
    ['Selected Regulator Body', calcResults.regulatorSizing.selectedRegulator.displayName],
    ['SSV Sensing Line', calcResults.regulatorSizing.sensingLineLabel],
  ];
  const wsSizing = XLSX.utils.aoa_to_sheet(sizingRows);
  wsSizing['!cols'] = [{ wch: 28 }, { wch: 22 }, { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, wsSizing, 'Pipe & Regulator');

  // Sheet 3: Meter Runs
  const meterRows = [
    ['METER RUN SIZING'],
    ['Meter Base Pressure (psia)', calcResults.meterSizing.basePsia ?? 14.73],
    ['Global Meter Line Pressure (psig)', calcResults.meterSizing.meterLinePressurePsig],
    ['Global PF Mode', calcResults.meterSizing.pressureFactorMode],
    [],
    [
      'Run #',
      'Run Name',
      'Meter Type',
      'Std Flow (m³/hr)',
      'Line Press. (psia)',
      'Pressure Factor',
      'PF Source',
      'Equiv. Line Flow (m³/hr)',
      'Rec. Capacity (m³/hr)',
      'Selected Meter',
      'Straight Pipe',
    ],
    ...calcResults.meterSizing.runs.map((r) => [
      r.index,
      r.label,
      r.selectedMeter?.familyLabel || 'Turbine Meter',
      r.stdFlowM3Hr,
      r.linePressurePsia,
      r.pressureFactor,
      r.pfSource,
      r.equivalentLineFlow,
      r.recommendedCapacity,
      r.selectedMeter.displayLabel,
      r.straightPipeSummary || `${r.beforeInches}" / ${r.afterInches}"`,
    ]),
  ];
  const wsMeters = XLSX.utils.aoa_to_sheet(meterRows);
  wsMeters['!cols'] = [
    { wch: 8 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 15 },
    { wch: 14 },
    { wch: 22 },
    { wch: 20 },
    { wch: 24 },
    { wch: 12 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMeters, 'Meter Sizing');

  // Sheet 4: Bill of Materials (Design / Extra / Final Order audit trail)
  const { ws: wsBom } = buildBomAuditSheet(
    [['BILL OF MATERIALS (BOM)']],
    bom,
    selectedKeySet
  );
  XLSX.utils.book_append_sheet(wb, wsBom, 'Materials List');

  XLSX.writeFile(wb, `${sanitizeFilename(projectTitle)}_cms_report.xlsx`);
}

/**
 * Generates a crisp print-ready engineering PDF report in a dedicated print window.
 */
export function exportToPdfReport(projectTitle, inputs, calcResults, bom) {
  const win = window.open('', '_blank', 'width=960,height=780');
  if (!win) {
    window.print();
    return;
  }

  const pipeRows = calcResults.pipeSizing.sections
    .map(
      (s) => `
      <tr>
        <td>${s.name}</td>
        <td class="mono">${s.pressureLabel}</td>
        <td class="mono">${s.calculatedId}"</td>
        <td class="mono"><strong>${s.selectedPipe}</strong></td>
        <td class="mono">${s.actualVelocity} ft/s</td>
      </tr>`
    )
    .join('');

  const meterRows = calcResults.meterSizing.runs
    .map(
      (r) => `
      <tr>
        <td>Run ${r.index} — ${r.label}</td>
        <td class="mono">${r.stdFlowM3Hr.toLocaleString()} m³/hr</td>
        <td class="mono">${r.equivalentLineFlow} m³/hr</td>
        <td class="mono">${r.recommendedCapacity} m³/hr</td>
        <td class="mono"><strong>${r.selectedMeter.displayLabel}</strong></td>
        <td class="mono">${r.beforeInches}" / ${r.afterInches}"</td>
      </tr>`
    )
    .join('');

  const bomRows = bom
    .map(
      (b) => `
      <tr>
        <td class="mono">${b.itemNo}</td>
        <td>${b.name}</td>
        <td class="mono">${b.spec}</td>
        <td class="mono">${b.rating}</td>
        <td class="mono">${b.qty} ${b.unit}</td>
      </tr>`
    )
    .join('');

  win.document.write(`<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>${projectTitle} — CMS Engineering Datasheet</title>
    <style>
      body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; color: #0F172A; margin: 32px; font-size: 12px; line-height: 1.5; }
      .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #2563EB; padding-bottom: 12px; margin-bottom: 20px; }
      h1 { font-size: 18px; margin: 0 0 4px 0; }
      h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.4px; color: #1E40AF; margin: 20px 0 8px 0; border-bottom: 1px solid #E2E8F0; padding-bottom: 4px; }
      .badge { background: #EFF6FF; color: #1E40AF; border: 1px solid #BFDBFE; padding: 4px 10px; border-radius: 999px; font-family: monospace; font-weight: 600; font-size: 12px; }
      .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
      .kpi { border: 1px solid #E2E8F0; border-radius: 6px; padding: 10px; background: #F8FAFC; }
      .kpi-label { font-size: 10px; text-transform: uppercase; color: #475569; font-weight: 600; }
      .kpi-val { font-family: monospace; font-size: 14px; font-weight: 700; margin-top: 2px; }
      table { width: 100%; border-collapse: collapse; margin-top: 6px; }
      th, td { border: 1px solid #E2E8F0; padding: 6px 8px; text-align: left; }
      th { background: #F1F5F9; font-size: 11px; text-transform: uppercase; color: #475569; }
      .mono { font-family: 'JetBrains Mono', monospace; }
      @media print { body { margin: 16px; } }
    </style>
  </head>
  <body>
    <div class="header">
      <div>
        <h1>${projectTitle}</h1>
        <div style="color:#475569;">Natural Gas Customer Metering Station (CMS) Auto-Design Calculation Report</div>
      </div>
      <div class="badge">${calcResults.cmsClass.code}</div>
    </div>

    <div class="grid">
      <div class="kpi"><div class="kpi-label">Total Load</div><div class="kpi-val">${calcResults.totalLoad.toLocaleString()} m³/hr</div></div>
      <div class="kpi"><div class="kpi-label">Pipe Sizing</div><div class="kpi-val">${calcResults.pipeSizing.kpiSummary}</div></div>
      <div class="kpi"><div class="kpi-label">Regulator</div><div class="kpi-val">${calcResults.regulatorSizing.selectedRegulator.shortKpi} (Cg ${calcResults.regulatorSizing.requiredCg})</div></div>
      <div class="kpi"><div class="kpi-label">Meters</div><div class="kpi-val">${calcResults.meterSizing.kpiHeadline}</div></div>
    </div>

    <h2>1. Pipe Sizing (Velocity Formula)</h2>
    <table>
      <thead><tr><th>Section</th><th>Pressure</th><th>Calc. ID</th><th>Selected Pipe</th><th>Actual Velocity</th></tr></thead>
      <tbody>${pipeRows}</tbody>
    </table>

    <h2>2. Regulator Sizing (${calcResults.regulatorSizing.selectedRegulator.brandName})</h2>
    <table>
      <thead><tr><th>Series / Model</th><th>P1 / P2 (psia)</th><th>Drop Ratio</th><th>Regime</th><th>Required Cg</th><th>${calcResults.regulatorSizing.sensingLineFactor || 10}D Sensing Line</th></tr></thead>
      <tbody>
        <tr>
          <td>${calcResults.regulatorSizing.selectedRegulator.displayName} — ${calcResults.regulatorSizing.selectedRegulator.series}</td>
          <td class="mono">${calcResults.regulatorSizing.p1Psia} / ${calcResults.regulatorSizing.p2Psia}</td>
          <td class="mono">${calcResults.regulatorSizing.dropRatio}</td>
          <td>${calcResults.regulatorSizing.flowRegime}</td>
          <td class="mono"><strong>${calcResults.regulatorSizing.requiredCg}</strong></td>
          <td class="mono">${calcResults.regulatorSizing.sensingLineLabel}</td>
        </tr>
      </tbody>
    </table>

    <h2>3. Meter Run Sizing (Load Factor: ${inputs.constants.maxMeterLoadFactor}%)</h2>
    <table>
      <thead><tr><th>Run</th><th>Std Flow</th><th>Equiv. Line Flow</th><th>Rec. Capacity</th><th>Selected Meter</th><th>Straight Pipe (3D / 5D)</th></tr></thead>
      <tbody>${meterRows}</tbody>
    </table>

    <h2>4. Bill of Materials (BOM)</h2>
    <table>
      <thead><tr><th>#</th><th>Equipment</th><th>Specification</th><th>Rating</th><th>Quantity</th></tr></thead>
      <tbody>${bomRows}</tbody>
    </table>

    <script>window.onload = () => { window.print(); };</script>
  </body>
  </html>`);
  win.document.close();
}

/**
 * Exports the interactive P&ID SVG element as a high-resolution PNG image.
 */
export function exportCanvasPng(svgElement, projectTitle) {
  if (!svgElement) return;
  const worldGroup = svgElement.querySelector('#pid-world-layer');
  let x = 0;
  let y = 0;
  let width = svgElement.viewBox?.baseVal?.width || 1120;
  let height = svgElement.viewBox?.baseVal?.height || 460;

  const clone = svgElement.cloneNode(true);
  if (worldGroup && typeof worldGroup.getBBox === 'function') {
    const bbox = worldGroup.getBBox();
    const pad = 40;
    x = Math.floor(bbox.x - pad);
    y = Math.floor(bbox.y - pad);
    width = Math.ceil(bbox.width + pad * 2);
    height = Math.ceil(bbox.height + pad * 2);
    const clonedWorld = clone.querySelector('#pid-world-layer');
    if (clonedWorld) clonedWorld.removeAttribute('transform');
    clone.setAttribute('viewBox', `${x} ${y} ${width} ${height}`);
  }

  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));

  // Add background rectangle covering the exported bounding box
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('x', String(x));
  bg.setAttribute('y', String(y));
  bg.setAttribute('width', String(width));
  bg.setAttribute('height', String(height));
  bg.setAttribute('fill', '#F8FAFC');
  clone.insertBefore(bg, clone.firstChild);

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    URL.revokeObjectURL(url);

    const a = document.createElement('a');
    a.download = `${sanitizeFilename(projectTitle)}_pid_schematic.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  };
  img.src = url;
}

/**
 * Exports the current P&ID node/edge graph to valid Draw.io (.drawio) mxGraph XML.
 */
export function exportToDrawio(nodes, edges, projectTitle) {
  const esc = (str) =>
    String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const styleByType = {
    drs: 'rounded=1;whiteSpace=wrap;html=1;fillColor=#EFF6FF;strokeColor=#2563EB;fontStyle=1;',
    outlet: 'rounded=1;whiteSpace=wrap;html=1;fillColor=#ECFDF5;strokeColor=#059669;fontStyle=1;',
    bv: 'shape=collate;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#2563EB;',
    check_valve: 'shape=mxgraph.pid2valves.valve;valveType=check;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#000000;',
    globe_valve: 'shape=mxgraph.pid2valves.valve;valveType=globe;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#000000;',
    butterfly_valve: 'shape=mxgraph.pid2valves.valve;valveType=butterfly;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#000000;',
    ssv: 'rounded=1;whiteSpace=wrap;html=1;fillColor=#FEF2F2;strokeColor=#DC2626;fontStyle=1;',
    reg: 'rounded=1;whiteSpace=wrap;html=1;fillColor=#ECFDF5;strokeColor=#059669;fontStyle=1;',
    reg_ssv: 'rounded=1;whiteSpace=wrap;html=1;fillColor=#ECFDF5;strokeColor=#059669;fontStyle=1;',
    fs: 'shape=mxgraph.fluid_power.x12190;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#475569;',
    dgf: 'rounded=0;whiteSpace=wrap;html=1;fillColor=#F1F5F9;strokeColor=#475569;',
    tm: 'shape=mxgraph.pid.flow_sensors.turbine;whiteSpace=wrap;html=1;fillColor=#ECFDF5;strokeColor=#059669;fontStyle=1;',
    diaphragm_meter: 'rounded=0;whiteSpace=wrap;html=1;fillColor=#EEF2FF;strokeColor=#4F46E5;fontStyle=1;',
    rotary_meter: 'rounded=0;whiteSpace=wrap;html=1;fillColor=#ECFEFF;strokeColor=#0891B2;fontStyle=1;',
    pg: 'ellipse;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#0F172A;',
    rv: 'triangle;direction=north;whiteSpace=wrap;html=1;fillColor=#FFFBEB;strokeColor=#D97706;',
    ij: 'rounded=0;whiteSpace=wrap;html=1;fillColor=#FFFBEB;strokeColor=#D97706;',
    elbow: 'rounded=0;whiteSpace=wrap;html=1;fillColor=#F1F5F9;strokeColor=#475569;',
    tee: 'ellipse;whiteSpace=wrap;html=1;fillColor=#059669;strokeColor=#FFFFFF;',
    reducer: 'shape=trapezoid;direction=east;whiteSpace=wrap;html=1;fillColor=#F1F5F9;strokeColor=#475569;',
    expander: 'shape=trapezoid;direction=west;whiteSpace=wrap;html=1;fillColor=#F1F5F9;strokeColor=#475569;',
  };

  const nodeCells = nodes
    .map((n) => {
      const rot = Number(n.rotation) || 0;
      const rotStyle = rot ? `rotation=${rot};` : '';

      // Standard vertical flanged valve + circle/blind-cap mxCell groups for Purging & Offtake Points
      if (n.type === 'purging_point') {
        const w = 44;
        const h = 68;
        const gx = Math.round(n.x - w / 2);
        const gy = Math.round(n.y - h / 2);
        const stroke = n.isOpen ? '#D97706' : '#475569';
        const fill = n.isOpen ? '#FFFBEB' : '#FFFFFF';
        return `        <mxCell id="${esc(n.id)}" value="" style="group;${rotStyle}" vertex="1" connectable="1" parent="1">
          <mxGeometry x="${gx}" y="${gy}" width="${w}" height="${h}" as="geometry" />
        </mxCell>
        <mxCell id="${esc(n.id)}-cap" value="" style="ellipse;whiteSpace=wrap;html=1;fillColor=${fill};strokeColor=${stroke};strokeWidth=1.5;" vertex="1" parent="${esc(n.id)}">
          <mxGeometry x="15" y="2" width="14" height="14" as="geometry" />
        </mxCell>
        <mxCell id="${esc(n.id)}-valve" value="${esc(n.sizeOption || `${n.nominalSize}"`)}" style="shape=collate;whiteSpace=wrap;html=1;fillColor=${fill};strokeColor=${stroke};strokeWidth=1.5;fontSize=9;" vertex="1" parent="${esc(n.id)}">
          <mxGeometry x="10" y="22" width="24" height="24" as="geometry" />
        </mxCell>
        <mxCell id="${esc(n.id)}-lbl" value="${esc(n.label || 'PURGE')}" style="text;html=1;align=center;verticalAlign=middle;fontSize=9;fontColor=${stroke};" vertex="1" parent="${esc(n.id)}">
          <mxGeometry x="-6" y="50" width="56" height="16" as="geometry" />
        </mxCell>`;
      }

      if (n.type === 'offtake_point') {
        const w = 48;
        const h = 68;
        const gx = Math.round(n.x - w / 2);
        const gy = Math.round(n.y - h / 2);
        const stroke = n.isOpen ? '#059669' : '#475569';
        const fill = n.isOpen ? '#ECFDF5' : '#FFFFFF';
        return `        <mxCell id="${esc(n.id)}" value="" style="group;${rotStyle}" vertex="1" connectable="1" parent="1">
          <mxGeometry x="${gx}" y="${gy}" width="${w}" height="${h}" as="geometry" />
        </mxCell>
        <mxCell id="${esc(n.id)}-valve" value="${esc(n.sizeOption || `${n.nominalSize}"`)}" style="shape=collate;whiteSpace=wrap;html=1;fillColor=${fill};strokeColor=${stroke};strokeWidth=1.5;fontSize=9;" vertex="1" parent="${esc(n.id)}">
          <mxGeometry x="12" y="10" width="24" height="26" as="geometry" />
        </mxCell>
        <mxCell id="${esc(n.id)}-cap" value="" style="line;strokeWidth=3;fillColor=none;strokeColor=${stroke};" vertex="1" parent="${esc(n.id)}">
          <mxGeometry x="10" y="40" width="28" height="6" as="geometry" />
        </mxCell>
        <mxCell id="${esc(n.id)}-lbl" value="${esc(n.label || 'OFFTAKE')}" style="text;html=1;align=center;verticalAlign=middle;fontSize=9;fontColor=${stroke};" vertex="1" parent="${esc(n.id)}">
          <mxGeometry x="-10" y="50" width="68" height="16" as="geometry" />
        </mxCell>`;
      }

      const w = n.type === 'drs' || n.type === 'outlet' ? 100 : n.type === 'tee' ? 20 : 64;
      const h = n.type === 'tee' ? 20 : 44;
      const baseStyle =
        styleByType[n.type] ||
        'rounded=1;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor=#475569;';
      const style = rot ? `${baseStyle}rotation=${rot};` : baseStyle;
      return `        <mxCell id="${esc(n.id)}" value="${esc(n.label)}" style="${style}" vertex="1" parent="1">
          <mxGeometry x="${Math.round(n.x - w / 2)}" y="${Math.round(n.y - h / 2)}" width="${w}" height="${h}" as="geometry" />
        </mxCell>`;
    })
    .join('\n');

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const edgeMap = new Map(edges.map((e) => [e.id, e]));

  const edgeCells = edges
    .map((e) => {
      const isSensing = e.wireType === 'sensing' || e.kind === 'sensing';
      const stroke = isSensing
        ? '#D97706;dashed=1'
        : e.zone === 'inlet'
        ? '#2563EB;strokeWidth=2'
        : '#059669;strokeWidth=2';

      const srcId = e.sourceNodeId || e.from;
      const dstId = e.targetNodeId || e.to;
      const label = isSensing && e.showLabel !== false ? e.label || '' : '';

      // If anchored via a pipe tap (sourceTap), serialize explicit start point + waypoints!
      if (e.sourceTap?.edgeId) {
        const res = resolveEdgePolyline(e, nodeMap, edgeMap);
        const startPt = res?.points?.[0];
        const midPts = res?.points ? res.points.slice(1, -1) : [];
        const pointsXml =
          midPts.length > 0
            ? `<Array as="points">${midPts
                .map((p) => `<mxPoint x="${Math.round(p.x)}" y="${Math.round(p.y)}" />`)
                .join('')}</Array>`
            : '';
        const srcPtXml = startPt
          ? `<mxPoint x="${Math.round(startPt.x)}" y="${Math.round(startPt.y)}" as="sourcePoint" />`
          : '';
        return `        <mxCell id="${esc(e.id)}" value="${esc(label)}" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;strokeColor=${stroke};" edge="1" parent="1" target="${esc(dstId)}">
          <mxGeometry relative="1" as="geometry">${srcPtXml}${pointsXml}</mxGeometry>
        </mxCell>`;
      }

      const waypoints = Array.isArray(e.waypoints) ? e.waypoints : [];
      const pointsXml =
        waypoints.length > 0
          ? `<Array as="points">${waypoints
              .map((p) => `<mxPoint x="${Math.round(p.x)}" y="${Math.round(p.y)}" />`)
              .join('')}</Array>`
          : '';

      return `        <mxCell id="${esc(e.id)}" value="${esc(label)}" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;strokeColor=${stroke};" edge="1" parent="1" source="${esc(srcId)}" target="${esc(dstId)}">
          <mxGeometry relative="1" as="geometry">${pointsXml}</mxGeometry>
        </mxCell>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<mxfile host="CMS Auto-Designer" modified="${new Date().toISOString()}" version="1.0">
  <diagram id="cms-pid" name="${esc(projectTitle)}">
    <mxGraphModel dx="1200" dy="700" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827">
      <root>
        <mxCell id="0" />
        <mxCell id="1" parent="0" />
${nodeCells}
${edgeCells}
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`;

  const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFilename(projectTitle)}_pid.drawio`;
  a.click();
  URL.revokeObjectURL(url);
}
