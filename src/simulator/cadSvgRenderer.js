import { resolveEdgePolyline, pointsToSvgPath, pointAtNormalizedT } from './portUtils.js';

/**
 * Pure Monochrome Engineering CAD SVG Renderer (renderMode = "cad-print")
 *
 * Maps live simulator nodes & orthogonal edges (including pipe-tap sensing lines,
 * custom waypoints, and node rotations) to exact Draw.io / BGDCL monochrome CAD symbols
 * matching the Laksham DRS reference drawing.
 *
 * Never mutates or affects the colorful interactive live P&ID simulator.
 */

const CAD_FONT = "'Arial', 'Helvetica Neue', 'Inter', sans-serif";

function escXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isNodeFlanged(node) {
  if (typeof node.withFlange === 'boolean') return node.withFlange;
  if (node.type === 'diaphragm_meter') return (Number(node.nominalSize) || 1) >= 2;
  return true;
}

function formatNominalSize(node) {
  if (node.sizeOption && !/psig/i.test(node.sizeOption)) {
    return node.sizeOption;
  }
  if (node.nominalSize !== undefined && node.nominalSize !== null) {
    const n = Number(node.nominalSize);
    if (Math.abs(n - 0.75) < 0.01) return '3/4"';
    if (Math.abs(n - 0.5) < 0.01) return '1/2"';
    return `${node.nominalSize}"`;
  }
  return '4"';
}

export function psigToBargLabel(psig) {
  const num = Number(psig);
  if (!Number.isFinite(num) || num <= 0) return '0 barg';
  const barg = num / 14.5037738;
  const rounded = Math.abs(barg - Math.round(barg)) < 0.08 ? Math.round(barg) : Number(barg.toFixed(1));
  return `${rounded} barg`;
}

/**
 * Detects SSV + Regulator pairs placed side-by-side horizontally so they get a clean
 * unified CAD label ("4\" Regulator with SSV") just like Laksham DRS.pdf.
 */
function findSsvRegPairs(nodes) {
  const pairedSsvIds = new Set();
  const regPairedMap = new Map(); // regId -> ssvNode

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

  return { pairedSsvIds, regPairedMap };
}

/**
 * Collects which port IDs of each node are actually connected by edges,
 * so Tee junctions render razor-sharp corners/branches with zero dangling stubs,
 * and SSV/Regulator top sensing stubs appear cleanly when wired overhead.
 */
function collectConnectedPorts(nodes, edges, nodeMap, edgeMap) {
  const map = new Map();
  nodes.forEach((n) => map.set(n.id, new Set()));

  for (const edge of edges) {
    const res = resolveEdgePolyline(edge, nodeMap, edgeMap);
    if (!res) continue;
    if (res.srcPort?.nodeId && map.has(res.srcPort.nodeId)) {
      map.get(res.srcPort.nodeId).add(res.srcPort.id);
    }
    if (res.dstPort?.nodeId && map.has(res.dstPort.nodeId)) {
      map.get(res.dstPort.nodeId).add(res.dstPort.id);
    }
  }
  return map;
}

/**
 * Renders tiny inline vertical bow-tie isolation valve on a sensing line vertical riser.
 */
function renderInlineSensingValve(x, y) {
  const x1 = (x - 3.2).toFixed(1);
  const x2 = (x + 3.2).toFixed(1);
  const yTop = (y - 3.6).toFixed(1);
  const yBot = (y + 3.6).toFixed(1);
  const cx = x.toFixed(1);
  const cy = y.toFixed(1);
  return `
    <g class="cad-sensing-valve">
      <polygon points="${x1},${yTop} ${x2},${yTop} ${cx},${cy}" fill="#FFFFFF" stroke="#000000" stroke-width="0.85" />
      <polygon points="${x1},${yBot} ${x2},${yBot} ${cx},${cy}" fill="#FFFFFF" stroke="#000000" stroke-width="0.85" />
    </g>`;
}

/**
 * Renders a single edge (Main Gas Pipe or Sensing / Impulse Line) in monochrome CAD mode.
 */
function renderCadEdge(edge, resolved, isSensing) {
  if (!resolved?.points || resolved.points.length < 2) return '';
  const pts = resolved.points;
  const d = pointsToSvgPath(pts);

  if (!isSensing) {
    // 1. Pipes & pipe-tapped risers: Straight crisp orthogonal black line + tap junction dot when tapped onto a host pipe
    const sw = edge.kind === 'instrument' ? '1.1' : '1.25';
    const tapDot = edge.sourceTap?.edgeId
      ? `<circle cx="${pts[0].x.toFixed(1)}" cy="${pts[0].y.toFixed(1)}" r="1.8" fill="#000000" />`
      : '';
    return `<g><path d="${d}" fill="none" stroke="#000000" stroke-width="${sw}" stroke-linejoin="miter" stroke-linecap="square" />${tapDot}</g>`;
  }

  // 2. Sensing / Impulse Lines: Thin solid black line (0.9px) + tiny inline isolation bow-tie valves on vertical risers
  const valves = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const isVert = Math.abs(b.x - a.x) < 1.5 && Math.abs(b.y - a.y) >= 16;
    if (isVert && (i === 0 || i === pts.length - 2)) {
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      valves.push(renderInlineSensingValve(midX, midY));
    }
  }

  // Tap junction dot where sensing line taps into host pipe
  const tapDot = edge.sourceTap?.edgeId
    ? `<circle cx="${pts[0].x.toFixed(1)}" cy="${pts[0].y.toFixed(1)}" r="1.8" fill="#000000" />`
    : '';

  // Optional clean monochrome label (no colored pill box)
  let labelSvg = '';
  if (edge.showLabel !== false && edge.label) {
    const t = typeof edge.labelT === 'number' ? edge.labelT : 0.5;
    const lp = pointAtNormalizedT(pts, t);
    labelSvg = `<text x="${lp.x.toFixed(1)}" y="${(lp.y - 4).toFixed(1)}" text-anchor="middle" font-family="${CAD_FONT}" font-size="8" font-weight="500" fill="#000000">${escXml(edge.label)}</text>`;
  }

  return `
    <g class="cad-sensing-line">
      <path d="${d}" fill="none" stroke="#000000" stroke-width="0.9" stroke-linejoin="miter" stroke-linecap="square" />
      ${tapDot}
      ${valves.join('')}
      ${labelSvg}
    </g>`;
}

/**
 * Renders a single P&ID node using exact Draw.io monochrome CAD symbol mapping.
 */
function renderCadNode(node, ctx) {
  const {
    inletPressurePsig,
    outletPressurePsig,
    pairedSsvIds,
    regPairedMap,
    connectedPortsMap,
  } = ctx;

  const rot = Number(node.rotation) || 0;
  const rotAttr = rot ? ` transform="rotate(${rot})"` : '';
  const size = formatNominalSize(node);
  const connected = connectedPortsMap.get(node.id) || new Set();

  let body = '';
  let label = '';

  switch (node.type) {
    // 11. Source / Outlet Arrows — Classic horizontal arrow + clean 2-line label (NO rounded UI cards)
    case 'drs': {
      const topLine =
        !node.label || /^(drs inlet|inlet source|cms inlet source)$/i.test(node.label.trim())
          ? 'GTCL'
          : node.label.trim();
      const bargText = `${size} ${psigToBargLabel(inletPressurePsig)}`;
      body = `
        <g${rotAttr}>
          <line x1="-42" y1="0" x2="36" y2="0" stroke="#000000" stroke-width="1.25" />
          <polygon points="44,0 34,-4 36.5,0 34,4" fill="#000000" />
          <line x1="42" y1="0" x2="46" y2="0" stroke="#000000" stroke-width="1.25" />
        </g>`;
      label = `
        <text x="0" y="-7" text-anchor="middle" font-family="${CAD_FONT}" font-size="9.5" font-weight="600" fill="#000000">${escXml(topLine)}</text>
        <text x="0" y="13" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">${escXml(bargText)}</text>`;
      break;
    }

    case 'outlet': {
      const topLine =
        !node.label || /^outlet source$/i.test(node.label.trim())
          ? 'Customer Outlet'
          : node.label.trim();
      const bargText = `${size} ${psigToBargLabel(outletPressurePsig)}`;
      body = `
        <g${rotAttr}>
          <line x1="-57" y1="0" x2="22" y2="0" stroke="#000000" stroke-width="1.25" />
          <polygon points="30,0 20,-4 22.5,0 20,4" fill="#000000" />
        </g>`;
      label = `
        <text x="-14" y="-7" text-anchor="middle" font-family="${CAD_FONT}" font-size="9.5" font-weight="600" fill="#000000">${escXml(topLine)}</text>
        <text x="-14" y="13" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">${escXml(bargText)}</text>`;
      break;
    }

    // 3. Ball Valve (bv) — opposing hollow triangles meeting at center circle + optional outer vertical flanges
    case 'bv': {
      const isFlanged = node.withFlange !== false;
      body = `
        <g${rotAttr}>
          <line x1="-20" y1="0" x2="-13" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="13" y1="0" x2="20" y2="0" stroke="#000000" stroke-width="1.25" />
          ${isFlanged ? '<line x1="-16.5" y1="-9.5" x2="-16.5" y2="9.5" stroke="#000000" stroke-width="1.6" /><line x1="16.5" y1="-9.5" x2="16.5" y2="9.5" stroke="#000000" stroke-width="1.6" />' : ''}
          <polygon points="-13,-9 0,0 -13,9" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" stroke-linejoin="miter" />
          <polygon points="13,-9 0,0 13,9" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" stroke-linejoin="miter" />
          <circle cx="0" cy="0" r="3.6" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" />
        </g>`;
      label = `<text x="0" y="-14" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">${escXml(`${size} BV`)}</text>`;
      break;
    }

    // 3b. Check Valve (check_valve) — left/right bars + top-left hinge circle + diagonal swing disc + top flow arrow
    case 'check_valve': {
      const isFlanged = node.withFlange !== false;
      body = `
        <g${rotAttr}>
          <line x1="-22" y1="0" x2="-12" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="12" y1="0" x2="22" y2="0" stroke="#000000" stroke-width="1.25" />
          ${isFlanged ? '<line x1="-16" y1="-10" x2="-16" y2="10" stroke="#000000" stroke-width="1.6" /><line x1="16" y1="-10" x2="16" y2="10" stroke="#000000" stroke-width="1.6" />' : ''}
          <line x1="-12" y1="-9" x2="-12" y2="9" stroke="#000000" stroke-width="1.2" />
          <line x1="12" y1="-9" x2="12" y2="9" stroke="#000000" stroke-width="1.2" />
          <circle cx="-10" cy="-7" r="2" fill="#FFFFFF" stroke="#000000" stroke-width="1.1" />
          <line x1="-8.4" y1="-5.8" x2="12" y2="9" stroke="#000000" stroke-width="1.15" />
          <line x1="-7" y1="-14" x2="6" y2="-14" stroke="#000000" stroke-width="1.05" />
          <polygon points="8.5,-14 4,-16.4 4,-11.6" fill="#000000" />
        </g>`;
      label = `<text x="0" y="21" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">${escXml(`${size} CV`)}</text>`;
      break;
    }

    // 3c. Globe Valve (globe_valve) — opposing hollow triangles + solid filled black center circle
    case 'globe_valve': {
      const isFlanged = node.withFlange !== false;
      body = `
        <g${rotAttr}>
          <line x1="-20" y1="0" x2="-13" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="13" y1="0" x2="20" y2="0" stroke="#000000" stroke-width="1.25" />
          ${isFlanged ? '<line x1="-16.5" y1="-9.5" x2="-16.5" y2="9.5" stroke="#000000" stroke-width="1.6" /><line x1="16.5" y1="-9.5" x2="16.5" y2="9.5" stroke="#000000" stroke-width="1.6" />' : ''}
          <polygon points="-13,-9 0,0 -13,9" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" stroke-linejoin="miter" />
          <polygon points="13,-9 0,0 13,9" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" stroke-linejoin="miter" />
          <circle cx="0" cy="0" r="3.8" fill="#000000" />
        </g>`;
      label = `<text x="0" y="-14" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">${escXml(`${size} GV`)}</text>`;
      break;
    }

    // 3d. Butterfly Valve (butterfly_valve) — left/right vertical bars + bold diagonal disc + center circle
    case 'butterfly_valve': {
      const isFlanged = node.withFlange !== false;
      body = `
        <g${rotAttr}>
          <line x1="-20" y1="0" x2="-12" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="12" y1="0" x2="20" y2="0" stroke="#000000" stroke-width="1.25" />
          ${isFlanged ? '<line x1="-16" y1="-10" x2="-16" y2="10" stroke="#000000" stroke-width="1.6" /><line x1="16" y1="-10" x2="16" y2="10" stroke="#000000" stroke-width="1.6" />' : ''}
          <line x1="-12" y1="-9" x2="-12" y2="9" stroke="#000000" stroke-width="1.2" />
          <line x1="12" y1="-9" x2="12" y2="9" stroke="#000000" stroke-width="1.2" />
          <line x1="-12" y1="9" x2="12" y2="-9" stroke="#000000" stroke-width="2.8" stroke-linecap="butt" />
          <circle cx="0" cy="0" r="3.6" fill="#000000" />
          <line x1="-2.2" y1="1.65" x2="2.2" y2="-1.65" stroke="#FFFFFF" stroke-width="0.9" />
        </g>`;
      label = `<text x="0" y="-14" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">${escXml(`${size} BFV`)}</text>`;
      break;
    }

    // 4. Insulating Joint (ij) — vertical double-flange rectangular block with center divider line
    case 'ij': {
      body = `
        <g${rotAttr}>
          <line x1="-16" y1="0" x2="-5" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="5" y1="0" x2="16" y2="0" stroke="#000000" stroke-width="1.25" />
          <rect x="-5" y="-11" width="10" height="22" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" />
          <line x1="0" y1="-11" x2="0" y2="11" stroke="#000000" stroke-width="1.1" />
        </g>`;
      label = `<text x="0" y="23" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">${escXml(`${size} IJ`)}</text>`;
      break;
    }

    // 5a. Filter Separator (fs) — mxgraph.fluid_power.x12190 diamond separator vessel w/ optional flanges
    case 'fs': {
      const isFlanged = node.withFlange !== false;
      body = `
        <g${rotAttr}>
          <line x1="-22" y1="0" x2="-13" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="13" y1="0" x2="22" y2="0" stroke="#000000" stroke-width="1.25" />
          ${isFlanged ? '<line x1="-17" y1="-11" x2="-17" y2="11" stroke="#000000" stroke-width="1.6" /><line x1="17" y1="-11" x2="17" y2="11" stroke="#000000" stroke-width="1.6" />' : ''}
          <polygon points="0,-13 13,0 0,13 -13,0" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" />
          <line x1="0" y1="-12" x2="0" y2="12" stroke="#000000" stroke-width="0.95" stroke-dasharray="2.5 2" />
          <line x1="0" y1="13" x2="0" y2="21" stroke="#000000" stroke-width="1.1" />
          <line x1="-4" y1="21" x2="4" y2="21" stroke="#000000" stroke-width="1.1" />
        </g>`;
      label = `<text x="0" y="-18" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">${escXml(`${size} FS`)}</text>`;
      break;
    }

    // 5b. Dry Gas Filter (dgf) — mxgraph.pid.filters.gas_filter vertical cylindrical box w/ optional flanges
    case 'dgf': {
      const isFlanged = node.withFlange !== false;
      body = `
        <g${rotAttr}>
          <line x1="-22" y1="0" x2="-12" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="12" y1="0" x2="22" y2="0" stroke="#000000" stroke-width="1.25" />
          ${isFlanged ? '<line x1="-16" y1="-11" x2="-16" y2="11" stroke="#000000" stroke-width="1.6" /><line x1="16" y1="-11" x2="16" y2="11" stroke="#000000" stroke-width="1.6" />' : ''}
          <rect x="-12" y="-17" width="24" height="34" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" />
          <line x1="-4.5" y1="-14" x2="-4.5" y2="14" stroke="#000000" stroke-width="0.9" stroke-dasharray="3 2" />
          <line x1="4.5" y1="-14" x2="4.5" y2="14" stroke="#000000" stroke-width="0.9" stroke-dasharray="3 2" />
        </g>`;
      label = `<text x="0" y="-21" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">${escXml(`${size} DGF`)}</text>`;
      break;
    }

    // 6. Reducer / Expander — mxgraph.pid.piping.concentric_reducer hollow trapezoid inline
    case 'reducer': {
      body = `
        <g${rotAttr}>
          <line x1="-18" y1="0" x2="-11" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="11" y1="0" x2="18" y2="0" stroke="#000000" stroke-width="1.25" />
          <polygon points="-11,-10 11,-5.5 11,5.5 -11,10" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" stroke-linejoin="miter" />
        </g>`;
      break;
    }

    case 'expander': {
      body = `
        <g${rotAttr}>
          <line x1="-18" y1="0" x2="-11" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="11" y1="0" x2="18" y2="0" stroke="#000000" stroke-width="1.25" />
          <polygon points="-11,-5.5 11,-10 11,10 -11,5.5" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" stroke-linejoin="miter" />
        </g>`;
      break;
    }

    // 7a. Slam-Shut Valve (ssv) — hollow bow-tie + vertical stem w/ 3 diagonal spring ticks + flat rectangular actuator box
    case 'ssv': {
      const hasTopSensing = connected.has('sensingTop');
      const hasBottomSensing = connected.has('sensingBottom');
      const isFlanged = node.withFlange !== false;
      body = `
        <g${rotAttr}>
          <line x1="-18" y1="0" x2="-12" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="12" y1="0" x2="18" y2="0" stroke="#000000" stroke-width="1.25" />
          ${isFlanged ? '<line x1="-15.5" y1="-9" x2="-15.5" y2="9" stroke="#000000" stroke-width="1.6" />' : ''}
          ${isFlanged && !pairedSsvIds.has(node.id) ? '<line x1="15.5" y1="-9" x2="15.5" y2="9" stroke="#000000" stroke-width="1.6" />' : ''}
          <polygon points="-12,-8.5 0,0 -12,8.5" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" stroke-linejoin="miter" />
          <polygon points="12,-8.5 0,0 12,8.5" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" stroke-linejoin="miter" />
          <line x1="0" y1="0" x2="0" y2="-28" stroke="#000000" stroke-width="1.1" />
          <line x1="-4" y1="-10" x2="4" y2="-13" stroke="#000000" stroke-width="0.95" />
          <line x1="-4" y1="-14.5" x2="4" y2="-17.5" stroke="#000000" stroke-width="0.95" />
          <line x1="-4" y1="-19" x2="4" y2="-22" stroke="#000000" stroke-width="0.95" />
          <rect x="-8" y="-33" width="16" height="5" fill="#FFFFFF" stroke="#000000" stroke-width="1.1" />
          ${hasTopSensing ? '<line x1="0" y1="-33" x2="0" y2="-44" stroke="#000000" stroke-width="0.9" />' : ''}
          ${hasBottomSensing ? '<line x1="0" y1="0" x2="0" y2="16" stroke="#000000" stroke-width="0.9" />' : ''}
        </g>`;
      if (!pairedSsvIds.has(node.id)) {
        label = `<text x="0" y="-38" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">${escXml(`${size} SSV`)}</text>`;
      }
      break;
    }

    // 7b. Pilot Regulator (reg) — hollow bow-tie + vertical stem + semi-circular dome (shape=or)
    case 'reg': {
      const pairedSsv = regPairedMap.get(node.id);
      const hasTopSensing = connected.has('sensingTop');
      const hasBottomSensing = connected.has('sensingBottom');
      const isFlanged = node.withFlange !== false;
      body = `
        <g${rotAttr}>
          <line x1="-22" y1="0" x2="-14" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="14" y1="0" x2="22" y2="0" stroke="#000000" stroke-width="1.25" />
          ${isFlanged && !pairedSsv ? '<line x1="-18" y1="-9" x2="-18" y2="9" stroke="#000000" stroke-width="1.6" />' : ''}
          ${isFlanged ? '<line x1="18" y1="-9" x2="18" y2="9" stroke="#000000" stroke-width="1.6" />' : ''}
          <polygon points="-14,-8.5 0,0 -14,8.5" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" stroke-linejoin="miter" />
          <polygon points="14,-8.5 0,0 14,8.5" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" stroke-linejoin="miter" />
          <line x1="0" y1="0" x2="0" y2="-18" stroke="#000000" stroke-width="1.1" />
          <path d="M -11 -18 A 11 11 0 0 1 11 -18 Z" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" />
          ${hasTopSensing ? '<line x1="0" y1="-29" x2="0" y2="-37" stroke="#000000" stroke-width="0.9" />' : ''}
          ${hasBottomSensing ? '<line x1="0" y1="0" x2="0" y2="16" stroke="#000000" stroke-width="0.9" />' : ''}
        </g>`;
      if (pairedSsv) {
        const midX = (pairedSsv.x - node.x) / 2;
        label = `
          <text x="${midX.toFixed(1)}" y="-47" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">${escXml(`${size} Regulator`)}</text>
          <text x="${midX.toFixed(1)}" y="-37" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">with SSV</text>`;
      } else {
        label = `<text x="0" y="-34" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">${escXml(`${size} Regulator`)}</text>`;
      }
      break;
    }

    case 'reg_ssv': {
      const hasTopSensing = connected.has('sensingTop');
      const hasBottomSensing = connected.has('sensingBottom');
      const isFlanged = node.withFlange !== false;
      body = `
        <g${rotAttr}>
          <line x1="-34" y1="0" x2="-27" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="27" y1="0" x2="34" y2="0" stroke="#000000" stroke-width="1.25" />
          ${isFlanged ? '<line x1="-30.5" y1="-9.5" x2="-30.5" y2="9.5" stroke="#000000" stroke-width="1.6" /><line x1="30.5" y1="-9.5" x2="30.5" y2="9.5" stroke="#000000" stroke-width="1.6" />' : ''}
          <polygon points="-27,-8.5 -14,0 -27,8.5" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" stroke-linejoin="miter" />
          <polygon points="-1,-8.5 -14,0 -1,8.5" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" stroke-linejoin="miter" />
          <line x1="-14" y1="0" x2="-14" y2="-28" stroke="#000000" stroke-width="1.1" />
          <line x1="-18" y1="-10" x2="-10" y2="-13" stroke="#000000" stroke-width="0.95" />
          <line x1="-18" y1="-14.5" x2="-10" y2="-17.5" stroke="#000000" stroke-width="0.95" />
          <line x1="-18" y1="-19" x2="-10" y2="-22" stroke="#000000" stroke-width="0.95" />
          <rect x="-22" y="-33" width="16" height="5" fill="#FFFFFF" stroke="#000000" stroke-width="1.1" />
          <polygon points="1,-8.5 14,0 1,8.5" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" stroke-linejoin="miter" />
          <polygon points="27,-8.5 14,0 27,8.5" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" stroke-linejoin="miter" />
          <line x1="14" y1="0" x2="14" y2="-18" stroke="#000000" stroke-width="1.1" />
          <path d="M 3 -18 A 11 11 0 0 1 25 -18 Z" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" />
          ${hasTopSensing ? '<line x1="-14" y1="-33" x2="-14" y2="-42" stroke="#000000" stroke-width="0.9" /><line x1="14" y1="-29" x2="14" y2="-42" stroke="#000000" stroke-width="0.9" /><line x1="-14" y1="-42" x2="14" y2="-42" stroke="#000000" stroke-width="0.9" />' : ''}
          ${hasBottomSensing ? '<line x1="-14" y1="0" x2="-14" y2="16" stroke="#000000" stroke-width="0.9" /><line x1="14" y1="0" x2="14" y2="16" stroke="#000000" stroke-width="0.9" /><line x1="-14" y1="16" x2="14" y2="16" stroke="#000000" stroke-width="0.9" />' : ''}
        </g>`;
      label = `
        <text x="0" y="-47" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">${escXml(`${size} Regulator`)}</text>
        <text x="0" y="-37" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="500" fill="#000000">with SSV</text>`;
      break;
    }

    // 8. Relief Valve (rv) — vertical isolation ball valve + upward relief valve + curved downward gooseneck vent stack
    case 'rv': {
      body = `
        <g${rotAttr}>
          <!-- Lower riser + flange -->
          <line x1="0" y1="4" x2="0" y2="-3" stroke="#000000" stroke-width="1.1" />
          <line x1="-5" y1="-3" x2="5" y2="-3" stroke="#000000" stroke-width="1.15" />
          <!-- Miniature vertical isolation ball valve -->
          <polygon points="-4,-3 4,-3 0,-8" fill="#FFFFFF" stroke="#000000" stroke-width="1" />
          <polygon points="-4,-13 4,-13 0,-8" fill="#FFFFFF" stroke="#000000" stroke-width="1" />
          <circle cx="0" cy="-8" r="1.8" fill="#FFFFFF" stroke="#000000" stroke-width="0.9" />
          <line x1="-5" y1="-13" x2="5" y2="-13" stroke="#000000" stroke-width="1.15" />
          <!-- Upward arrowed relief valve -->
          <line x1="0" y1="-13" x2="0" y2="-26" stroke="#000000" stroke-width="1.1" />
          <polygon points="0,-27 -2.6,-22 2.6,-22" fill="#000000" />
          <!-- Right-angle relief body discharge into gooseneck vent stack -->
          <line x1="0" y1="-27" x2="11" y2="-27" stroke="#000000" stroke-width="1.1" />
          <polygon points="1,-27 5.5,-29.4 5.5,-24.6" fill="#000000" />
          <line x1="11" y1="-31" x2="11" y2="-23" stroke="#000000" stroke-width="1.1" />
          <!-- Curved gooseneck vent stack turning downward -->
          <path d="M 11 -27 L 11 -40 C 11 -48, 21 -48, 21 -40 L 21 -35" fill="none" stroke="#000000" stroke-width="1.15" />
        </g>`;
      label = `<text x="16" y="-12" text-anchor="start" font-family="${CAD_FONT}" font-size="8.5" font-weight="500" fill="#000000">${escXml(`${size} Relief Valve`)}</text>`;
      break;
    }

    // 9. Pressure Gauge (pg) — mxgraph.fluid_power.x11820 vertical stem + dial circle w/ diagonal pointer + PG
    case 'pg': {
      body = `
        <g${rotAttr}>
          <line x1="0" y1="20" x2="0" y2="6" stroke="#000000" stroke-width="1.15" />
          <circle cx="0" cy="-4" r="10" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" />
          <line x1="-5" y1="1" x2="4.5" y2="-8.5" stroke="#000000" stroke-width="1.05" />
          <polygon points="6,-10 1.8,-8.8 4.8,-5.8" fill="#000000" />
        </g>`;
      label = `<text x="0" y="-18" text-anchor="middle" font-family="${CAD_FONT}" font-size="9" font-weight="600" fill="#000000">PG</text>`;
      break;
    }

    // 10. Turbine Meter (tm / meter) — square box + vertical propeller/figure-8 + optional outer flanges
    case 'tm':
    case 'meter': {
      const portSpan = (Number(node.nominalSize) || 4) < 4 ? 22 : 26;
      const gSize = node.gSize || node.rating || 'G-250';
      const isFlanged = node.withFlange !== false;
      body = `
        <g${rotAttr}>
          <line x1="${-portSpan}" y1="0" x2="-13" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="13" y1="0" x2="${portSpan}" y2="0" stroke="#000000" stroke-width="1.25" />
          ${isFlanged ? '<line x1="-17" y1="-12" x2="-17" y2="12" stroke="#000000" stroke-width="1.6" /><line x1="17" y1="-12" x2="17" y2="12" stroke="#000000" stroke-width="1.6" />' : ''}
          <rect x="-13" y="-13" width="26" height="26" fill="#FFFFFF" stroke="#000000" stroke-width="1.2" />
          <path d="M 0 -9.5 C 4.5 -9.5, 4.5 -2, 0 0 C -4.5 2, -4.5 9.5, 0 9.5 C 4.5 9.5, 4.5 2, 0 0 C -4.5 -2, -4.5 -9.5, 0 -9.5 Z" fill="none" stroke="#000000" stroke-width="1.05" />
          <circle cx="0" cy="0" r="1.5" fill="#000000" />
        </g>`;
      label = `
        <text x="0" y="25" text-anchor="middle" font-family="${CAD_FONT}" font-size="8.5" font-weight="500" fill="#000000">${escXml(`${size} ${gSize}`)}</text>
        <text x="0" y="35" text-anchor="middle" font-family="${CAD_FONT}" font-size="8.5" font-weight="500" fill="#000000">Turbine Meter</text>`;
      break;
    }

    // 10b. Diaphragm Meter — square box + centered uppercase D + optional outer flanges
    case 'diaphragm_meter': {
      const gSize = node.gSize || node.rating || 'G-10';
      const isFlanged = isNodeFlanged(node);
      body = `
        <g${rotAttr}>
          <line x1="-24" y1="0" x2="-13" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="13" y1="0" x2="24" y2="0" stroke="#000000" stroke-width="1.25" />
          ${isFlanged ? '<line x1="-17" y1="-12" x2="-17" y2="12" stroke="#000000" stroke-width="1.6" /><line x1="17" y1="-12" x2="17" y2="12" stroke="#000000" stroke-width="1.6" />' : ''}
          <rect x="-13" y="-13" width="26" height="26" fill="#FFFFFF" stroke="#000000" stroke-width="1.2" />
          <text x="0" y="5" text-anchor="middle" font-family="${CAD_FONT}" font-size="14" font-weight="600" fill="#000000">D</text>
        </g>`;
      label = `
        <text x="0" y="25" text-anchor="middle" font-family="${CAD_FONT}" font-size="8.5" font-weight="500" fill="#000000">${escXml(`${size} ${gSize}`)}</text>
        <text x="0" y="35" text-anchor="middle" font-family="${CAD_FONT}" font-size="8.5" font-weight="500" fill="#000000">Diaphragm Meter</text>`;
      break;
    }

    // 10c. Rotary Meter — square box + centered uppercase R + optional outer flanges
    case 'rotary_meter': {
      const gSize = node.gSize || node.rating || 'G-40';
      const isFlanged = node.withFlange !== false;
      body = `
        <g${rotAttr}>
          <line x1="-24" y1="0" x2="-13" y2="0" stroke="#000000" stroke-width="1.25" />
          <line x1="13" y1="0" x2="24" y2="0" stroke="#000000" stroke-width="1.25" />
          ${isFlanged ? '<line x1="-17" y1="-12" x2="-17" y2="12" stroke="#000000" stroke-width="1.6" /><line x1="17" y1="-12" x2="17" y2="12" stroke="#000000" stroke-width="1.6" />' : ''}
          <rect x="-13" y="-13" width="26" height="26" fill="#FFFFFF" stroke="#000000" stroke-width="1.2" />
          <text x="0" y="5" text-anchor="middle" font-family="${CAD_FONT}" font-size="14" font-weight="600" fill="#000000">R</text>
        </g>`;
      label = `
        <text x="0" y="25" text-anchor="middle" font-family="${CAD_FONT}" font-size="8.5" font-weight="500" fill="#000000">${escXml(`${size} ${gSize}`)}</text>
        <text x="0" y="35" text-anchor="middle" font-family="${CAD_FONT}" font-size="8.5" font-weight="500" fill="#000000">Rotary Meter</text>`;
      break;
    }

    // Purging Point — vertical flanged valve + open vent circle cap (matching Laksham DRS vertical vents)
    case 'purging_point': {
      body = `
        <g${rotAttr}>
          <line x1="0" y1="26" x2="0" y2="14" stroke="#000000" stroke-width="1.15" />
          <line x1="-6" y1="14" x2="6" y2="14" stroke="#000000" stroke-width="1.2" />
          <polygon points="-5,14 5,14 0,6" fill="#FFFFFF" stroke="#000000" stroke-width="1.05" />
          <polygon points="-5,-2 5,-2 0,6" fill="#FFFFFF" stroke="#000000" stroke-width="1.05" />
          <circle cx="0" cy="6" r="2" fill="#FFFFFF" stroke="#000000" stroke-width="0.95" />
          <line x1="-6" y1="-2" x2="6" y2="-2" stroke="#000000" stroke-width="1.2" />
          <line x1="0" y1="-2" x2="0" y2="-11" stroke="#000000" stroke-width="1.15" />
          <circle cx="0" cy="-16" r="5" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" />
        </g>`;
      label = `<text x="0" y="-25" text-anchor="middle" font-family="${CAD_FONT}" font-size="8.5" font-weight="500" fill="#000000">${escXml(`${size} Purge`)}</text>`;
      break;
    }

    // Offtake Point — vertical drop flanged ball valve + blind flange cap
    case 'offtake_point': {
      body = `
        <g${rotAttr}>
          <line x1="0" y1="-26" x2="0" y2="-14" stroke="#000000" stroke-width="1.15" />
          <line x1="-6.5" y1="-14" x2="6.5" y2="-14" stroke="#000000" stroke-width="1.2" />
          <polygon points="-6,-14 6,-14 0,-4" fill="#FFFFFF" stroke="#000000" stroke-width="1.05" />
          <polygon points="-6,6 6,6 0,-4" fill="#FFFFFF" stroke="#000000" stroke-width="1.05" />
          <circle cx="0" cy="-4" r="2.2" fill="#FFFFFF" stroke="#000000" stroke-width="0.95" />
          <line x1="-6.5" y1="6" x2="6.5" y2="6" stroke="#000000" stroke-width="1.2" />
          <line x1="0" y1="6" x2="0" y2="16" stroke="#000000" stroke-width="1.15" />
          <line x1="-10" y1="16" x2="10" y2="16" stroke="#000000" stroke-width="2" />
          <line x1="-7" y1="20" x2="7" y2="20" stroke="#000000" stroke-width="1.1" />
        </g>`;
      label = `<text x="0" y="32" text-anchor="middle" font-family="${CAD_FONT}" font-size="8.5" font-weight="500" fill="#000000">${escXml(`${size} Offtake`)}</text>`;
      break;
    }

    // 90° Elbow — crisp orthogonal 2-port bend joining left (-16,0) and bottom (0,16)
    case 'elbow': {
      body = `<g${rotAttr}><path d="M -16 0 L 0 0 L 0 16" fill="none" stroke="#000000" stroke-width="1.4" stroke-linejoin="miter" stroke-linecap="square" /></g>`;
      break;
    }

    // Equal Tee — crisp 3-port T-junction joining left, right, and bottom
    case 'tee': {
      body = `<g${rotAttr}><line x1="-16" y1="0" x2="16" y2="0" stroke="#000000" stroke-width="1.4" stroke-linecap="square" /><line x1="0" y1="0" x2="0" y2="16" stroke="#000000" stroke-width="1.4" stroke-linecap="square" /><circle cx="0" cy="0" r="2.4" fill="#000000" /></g>`;
      break;
    }

    default: {
      body = `
        <g${rotAttr}>
          <rect x="-20" y="-12" width="40" height="24" fill="#FFFFFF" stroke="#000000" stroke-width="1.15" />
        </g>`;
      label = `<text x="0" y="3" text-anchor="middle" font-family="${CAD_FONT}" font-size="8.5" fill="#000000">${escXml(node.label || node.type)}</text>`;
      break;
    }
  }

  return `
    <g transform="translate(${Number(node.x || 0).toFixed(1)}, ${Number(node.y || 0).toFixed(1)})" data-cad-node="${escXml(node.id)}" data-cad-type="${escXml(node.type)}">
      ${body}
      ${label}
    </g>`;
}

/**
 * Generates a complete, auto-fitted monochrome CAD vector SVG string for `renderMode="cad-print"`.
 */
export function renderCadPrintSvg(nodes = [], edges = [], options = {}) {
  const {
    inletPressurePsig = 60,
    outletPressurePsig = 15,
  } = options;

  if (!nodes || nodes.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 420" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
      <rect x="0" y="0" width="800" height="420" fill="#FFFFFF" />
      <text x="400" y="210" text-anchor="middle" font-family="${CAD_FONT}" font-size="13" fill="#000000">NO P&amp;ID COMPONENTS PLACED ON CANVAS</text>
    </svg>`;
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const edgeMap = new Map(edges.map((e) => [e.id, e]));
  const { pairedSsvIds, regPairedMap } = findSsvRegPairs(nodes);
  const connectedPortsMap = collectConnectedPorts(nodes, edges, nodeMap, edgeMap);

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
    const padX = n.type === 'drs' || n.type === 'outlet' ? 68 : 42;
    const padY = n.type === 'rv' || n.type === 'reg' || n.type === 'ssv' ? 58 : 44;
    includePt(Number(n.x) || 0, Number(n.y) || 0, padX, padY);
  }

  const pipeEdgeSvgs = [];
  const sensingEdgeSvgs = [];

  for (const edge of edges) {
    const resolved = resolveEdgePolyline(edge, nodeMap, edgeMap);
    if (!resolved?.points || resolved.points.length < 2) continue;
    for (const p of resolved.points) {
      includePt(p.x, p.y, 14, 14);
    }
    const isSensing = edge.wireType === 'sensing' || edge.kind === 'sensing';
    const svgPart = renderCadEdge(edge, resolved, isSensing);
    if (isSensing) {
      sensingEdgeSvgs.push(svgPart);
    } else {
      pipeEdgeSvgs.push(svgPart);
    }
  }

  const margin = 28;
  const vbX = Math.floor(minX - margin);
  const vbY = Math.floor(minY - margin);
  const vbW = Math.max(240, Math.ceil(maxX - minX + margin * 2));
  const vbH = Math.max(160, Math.ceil(maxY - minY + margin * 2));

  const ctx = {
    inletPressurePsig,
    outletPressurePsig,
    pairedSsvIds,
    regPairedMap,
    connectedPortsMap,
  };

  const nodeSvgs = nodes.map((n) => renderCadNode(n, ctx)).join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" data-render-mode="cad-print" style="display:block;width:100%;height:100%;background:#FFFFFF;">
  <g id="cad-pipes">
    ${pipeEdgeSvgs.join('\n    ')}
  </g>
  <g id="cad-sensing-lines">
    ${sensingEdgeSvgs.join('\n    ')}
  </g>
  <g id="cad-nodes">
    ${nodeSvgs}
  </g>
</svg>`;
}
