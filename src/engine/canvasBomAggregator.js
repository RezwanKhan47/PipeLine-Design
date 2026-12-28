import { resolveEdgePolyline } from '../simulator/portUtils.js';

/**
 * Strictly Canvas-Driven Smart Bill of Materials (BOM) Aggregator
 *
 * Derives procurement quantities EXCLUSIVELY from the physical components,
 * wired process pipes, elbows, and sensing lines currently placed on the
 * P&ID Simulator canvas — automatically calculating mating RF Flanges,
 * branch OLETs (TOL/WOL/SOL), Nipples, Purging Flanges/Elbows, and Sensing
 * Line Isolation Ball Valves.
 */

const CATEGORY_ORDER = {
  ij: 1,
  bv: 2,
  check_valve: 2.2,
  globe_valve: 2.4,
  butterfly_valve: 2.6,
  flange: 3,
  fs: 4,
  dgf: 5,
  reducer: 6,
  expander: 6,
  ssv: 7,
  reg: 8,
  reg_ssv: 8,
  rv: 9,
  tm: 10,
  meter: 10,
  diaphragm_meter: 10.2,
  rotary_meter: 10.4,
  pg: 11,
  purging_point: 12,
  offtake_point: 13,
  sensing_line: 14,
  olet: 15,
  nipple: 16,
  elbow: 17,
  tee: 18,
  line_pipe: 19,
};

const EXCLUDED_VIRTUAL_TYPES = new Set(['drs', 'outlet']);
const FLANGEABLE_TYPES = new Set([
  'bv',
  'check_valve',
  'globe_valve',
  'butterfly_valve',
  'fs',
  'dgf',
  'tm',
  'meter',
  'diaphragm_meter',
  'rotary_meter',
  'reg_ssv',
  'ssv',
  'reg',
]);
const VALID_OLETS = new Set(['TOL', 'WOL', 'SOL']);

export function parseSizeInches(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const s = String(val || '').replace(/"/g, '').trim();
  if (s === '1/2') return 0.5;
  if (s === '3/4') return 0.75;
  if (s === '1-1/2' || s === '1.5') return 1.5;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 4;
}

export function normalizeDiaString(val, fallback = '4"') {
  if (val === null || val === undefined || val === '') return fallback;
  const s = String(val).trim();
  if (!s) return fallback;
  return s.endsWith('"') ? s : `${s}"`;
}

export function normalizePgSize(node) {
  if (node?.pgSize) return normalizeDiaString(node.pgSize, '1/2"');
  if (node?.sizeOption && !/psig/i.test(node.sizeOption)) {
    return normalizeDiaString(node.sizeOption, '1/2"');
  }
  return '1/2"';
}

export function normalizeOletType(val) {
  const up = String(val || 'TOL').toUpperCase().trim();
  return VALID_OLETS.has(up) ? up : 'TOL';
}

function formatSize(node) {
  if (node.type === 'pg') {
    return normalizePgSize(node);
  }
  if (node.sizeOption && !/psig/i.test(node.sizeOption)) return node.sizeOption;
  if (node.nominalSize !== undefined && node.nominalSize !== null) {
    const n = Number(node.nominalSize);
    if (Math.abs(n - 0.75) < 0.01) return '3/4"';
    if (Math.abs(n - 0.5) < 0.01) return '1/2"';
    return `${node.nominalSize}"`;
  }
  return '4"';
}

/**
 * Auto-detects host pipe diameter for a Pressure Gauge (`pg`) from its connected
 * pipe/edge or parent component node; falls back to `4"` if unconnected.
 */
export function detectHostPipeDiaForPg(pgNode, edges = [], nodeMap = new Map()) {
  if (!pgNode) return '4"';
  if (pgNode.hostPipeDia) return normalizeDiaString(pgNode.hostPipeDia, '4"');

  const edgeMap = new Map(edges.map((e) => [e.id, e]));

  for (const e of edges) {
    const u = e.sourceNodeId || e.from;
    const v = e.targetNodeId || e.to;
    if (u !== pgNode.id && v !== pgNode.id) continue;

    // If pipe-tapped directly onto a process pipe via sourceTap, read the host pipe's diameter
    if (e.sourceTap?.edgeId) {
      const hostEdge = edgeMap.get(e.sourceTap.edgeId);
      if (hostEdge) {
        const hostDia = Number(hostEdge.pipeSizeInch || hostEdge.nominalSize);
        if (Number.isFinite(hostDia) && hostDia >= 1) {
          return `${hostDia}"`;
        }
        const hFrom = nodeMap.get(hostEdge.sourceNodeId || hostEdge.from);
        const hTo = nodeMap.get(hostEdge.targetNodeId || hostEdge.to);
        const candidate = hFrom?.nominalSize || hTo?.nominalSize;
        if (Number(candidate) >= 1) return `${candidate}"`;
      }
    }

    // Prefer explicit host pipe diameter on connecting edge if >= 1"
    const edgeDia = Number(e.pipeSizeInch || e.nominalSize);
    if (Number.isFinite(edgeDia) && edgeDia >= 1) {
      return `${edgeDia}"`;
    }

    const peerId = u === pgNode.id ? v : u;
    const peer = nodeMap.get(peerId);
    if (peer) {
      if (peer.sizeOption && !/psig/i.test(peer.sizeOption)) {
        return normalizeDiaString(peer.sizeOption, '4"');
      }
      if (Number(peer.nominalSize) >= 1) {
        return `${peer.nominalSize}"`;
      }
    }
  }

  return '4"';
}

/**
 * Auto-detects tapped host pipe diameter for a Sensing Line (`wireType === 'sensing'`)
 * by walking `sourceTap.edgeId` (supports T-branched sensing lines too) or source node.
 */
export function detectHostPipeDiaForSensing(
  edge,
  nodeMap = new Map(),
  edgeMap = new Map(),
  depth = 0
) {
  if (!edge || depth > 5) return '4"';
  if (edge.hostPipeDia) return normalizeDiaString(edge.hostPipeDia, '4"');

  if (edge.sourceTap?.edgeId) {
    const hostEdge = edgeMap.get(edge.sourceTap.edgeId);
    if (hostEdge) {
      const isHostSensing =
        hostEdge.wireType === 'sensing' || hostEdge.kind === 'sensing';
      if (isHostSensing) {
        return detectHostPipeDiaForSensing(hostEdge, nodeMap, edgeMap, depth + 1);
      }
      const edgeDia = Number(hostEdge.pipeSizeInch || hostEdge.nominalSize);
      if (Number.isFinite(edgeDia) && edgeDia >= 1) {
        return `${edgeDia}"`;
      }
      const hFrom = nodeMap.get(hostEdge.sourceNodeId || hostEdge.from);
      const hTo = nodeMap.get(hostEdge.targetNodeId || hostEdge.to);
      const candidate = hFrom?.nominalSize || hTo?.nominalSize;
      if (Number(candidate) >= 1) return `${candidate}"`;
    }
  }

  const srcId = edge.sourceNodeId || edge.from;
  const srcNode = srcId ? nodeMap.get(srcId) : null;
  if (srcNode && Number(srcNode.nominalSize) >= 1) {
    return `${srcNode.nominalSize}"`;
  }

  return '4"';
}

function addOrMergeGroup(groups, item) {
  const existing = groups.get(item.key);
  if (!existing) {
    groups.set(item.key, {
      ...item,
      qty: Number(item.qty) || 0,
      nodeIds: Array.isArray(item.nodeIds) ? [...item.nodeIds] : [],
      edgeIds: Array.isArray(item.edgeIds) ? [...item.edgeIds] : [],
      isAuto: Boolean(item.isAuto),
    });
    return;
  }

  existing.qty += Number(item.qty) || 0;
  if (Array.isArray(item.nodeIds)) {
    for (const id of item.nodeIds) {
      if (id && !existing.nodeIds.includes(id)) existing.nodeIds.push(id);
    }
  }
  if (Array.isArray(item.edgeIds)) {
    for (const id of item.edgeIds) {
      if (id && !existing.edgeIds.includes(id)) existing.edgeIds.push(id);
    }
  }
  // If any manual node contributes to this row, clear pure-auto flag
  if (!item.isAuto) {
    existing.isAuto = false;
  }
}

function isNodeFlanged(node) {
  if (typeof node.withFlange === 'boolean') return node.withFlange;
  if (node.type === 'diaphragm_meter') return (Number(node.nominalSize) || 1) >= 2;
  return true;
}

function describeNode(node) {
  const size = formatSize(node);
  const ansi = node.ansiClass || '150#';
  const withFlange = isNodeFlanged(node);
  const endConnLabel = withFlange ? 'Flanged' : 'Welded / Threaded';
  const rating = node.type === 'pg' ? '4" Dial SS316' : `ANSI ${ansi}`;

  switch (node.type) {
    case 'ij':
      return {
        groupType: 'ij',
        keyExtra: '',
        name: 'Insulating Joint (Monolithic)',
        officialName: `${size} ${ansi} Insulating Joint`,
        spec: `${size} ANSI ${ansi}`,
        rating,
        category: 'Piping',
      };
    case 'bv':
      return {
        groupType: 'bv',
        keyExtra: withFlange ? 'flanged' : 'non-flanged',
        name: withFlange ? 'Flanged Ball Valve' : 'Ball Valve (Welded / Threaded)',
        officialName: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Ball Valve`,
        spec: `${size} ANSI ${ansi} Full Bore · ${endConnLabel}`,
        rating,
        category: 'Valves',
      };
    case 'check_valve':
      return {
        groupType: 'check_valve',
        keyExtra: withFlange ? 'flanged' : 'non-flanged',
        name: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Check Valve`,
        officialName: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Check Valve`,
        spec: `${size} ANSI ${ansi} Swing Non-Return · ${endConnLabel}`,
        rating,
        category: 'Valves',
      };
    case 'globe_valve':
      return {
        groupType: 'globe_valve',
        keyExtra: withFlange ? 'flanged' : 'non-flanged',
        name: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Globe Valve`,
        officialName: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Globe Valve`,
        spec: `${size} ANSI ${ansi} Throttling Globe · ${endConnLabel}`,
        rating,
        category: 'Valves',
      };
    case 'butterfly_valve':
      return {
        groupType: 'butterfly_valve',
        keyExtra: withFlange ? 'flanged' : 'non-flanged',
        name: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Butterfly Valve`,
        officialName: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Butterfly Valve`,
        spec: `${size} ANSI ${ansi} Quarter-Turn Wafer/Lug · ${endConnLabel}`,
        rating,
        category: 'Valves',
      };
    case 'fs':
      return {
        groupType: 'fs',
        keyExtra: withFlange ? 'flanged' : 'non-flanged',
        name: withFlange
          ? 'Flanged Filter Separator'
          : 'Filter Separator (Welded)',
        officialName: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Filter Separator`,
        spec: `${size} ANSI ${ansi} Coalescing · ${endConnLabel}`,
        rating,
        category: 'Filtration',
      };
    case 'dgf':
      return {
        groupType: 'dgf',
        keyExtra: withFlange ? 'flanged' : 'non-flanged',
        name: withFlange
          ? '5-Micron Dry Gas Filter (Flanged)'
          : '5-Micron Dry Gas Filter (Welded)',
        officialName: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Dry Gas Filter`,
        spec: `${size} ANSI ${ansi} w/ ΔP Gauge · ${endConnLabel}`,
        rating,
        category: 'Filtration',
      };
    case 'reducer':
    case 'expander':
      return {
        groupType: 'reducer',
        keyExtra: '',
        name: 'Concentric Reducer / Expander',
        officialName: `${size} Reducer Sch-40`,
        spec: `${size} Sch-40 Butt-Weld`,
        rating: 'ASTM A234 WPB',
        category: 'Piping',
      };
    case 'ssv':
      return {
        groupType: 'ssv',
        keyExtra: withFlange ? 'flanged' : 'non-flanged',
        name: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Slam-Shut Valve (SSV)`,
        officialName: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Slam-Shut Valve (SSV)`,
        spec: `${size} ANSI ${ansi} Overpressure Trip · ${endConnLabel}`,
        rating,
        category: 'Safety',
      };
    case 'reg':
      return {
        groupType: 'reg',
        keyExtra: `${node.series || ''}|${withFlange ? 'flanged' : 'non-flanged'}`,
        name: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Pilot Regulator${node.brandName ? ` (${node.brandName})` : ''}`,
        officialName: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Pilot Regulator`,
        spec: `${size} ANSI ${ansi}${node.series ? ` · ${node.series}` : ''} · ${endConnLabel}`,
        rating,
        category: 'Regulation',
      };
    case 'reg_ssv':
      return {
        groupType: 'reg_ssv',
        keyExtra: withFlange ? 'flanged' : 'non-flanged',
        name: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Regulator with SSV`,
        officialName: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}Regulator with SSV`,
        spec: `${size} ANSI ${ansi} Combined Pilot Reg + SSV · ${endConnLabel}`,
        rating,
        category: 'Regulation / Safety',
      };
    case 'rv':
      return {
        groupType: 'rv',
        keyExtra: '',
        name: `${size} ${ansi} Relief Valve (RV)`,
        officialName: `${size} ${ansi} Relief Valve (RV)`,
        spec: `${size} ANSI ${ansi} Spring-Loaded`,
        rating,
        category: 'Safety',
      };
    case 'tm':
    case 'meter': {
      const gSize = node.gSize || node.rating || 'G-250';
      return {
        groupType: 'tm',
        keyExtra: `${gSize}|${withFlange ? 'flanged' : 'non-flanged'}`,
        name: withFlange
          ? 'Turbine Gas Meter + EVC (Flanged)'
          : 'Turbine Gas Meter + EVC (Non-Flanged)',
        officialName: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}${gSize} Turbine Meter`,
        spec: `${size} ${gSize} ANSI ${ansi} · ${endConnLabel}`,
        rating,
        category: 'Metering',
      };
    }
    case 'diaphragm_meter': {
      const gSize = node.gSize || node.rating || 'G-10';
      return {
        groupType: 'diaphragm_meter',
        keyExtra: `${gSize}|${withFlange ? 'flanged' : 'non-flanged'}`,
        name: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}${gSize} Diaphragm Meter`,
        officialName: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}${gSize} Diaphragm Meter`,
        spec: `${size} ${gSize} PD Diaphragm · ${endConnLabel}`,
        rating,
        category: 'Metering',
      };
    }
    case 'rotary_meter': {
      const gSize = node.gSize || node.rating || 'G-40';
      return {
        groupType: 'rotary_meter',
        keyExtra: `${gSize}|${withFlange ? 'flanged' : 'non-flanged'}`,
        name: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}${gSize} Rotary Meter`,
        officialName: `${size} ${ansi} ${withFlange ? 'Flanged ' : ''}${gSize} Rotary Meter`,
        spec: `${size} ${gSize} Rotary PD · ${endConnLabel}`,
        rating,
        category: 'Metering',
      };
    }
    case 'pg': {
      const range = node.maxScale ? `0–${node.maxScale} psig` : '0–100 psig';
      return {
        groupType: 'pg',
        keyExtra: range,
        name: `${size} ${range} Pressure Gauge (PG)`,
        officialName: `${size} ${range} Pressure Gauge (PG)`,
        spec: `${size} NPT · ${range} Dial Gauge`,
        rating: '4" Dial SS316',
        category: 'Instrumentation',
      };
    }
    case 'purging_point':
      return {
        groupType: 'purging_point',
        keyExtra: '',
        name: `${size} ${ansi} Purging Point Valve`,
        officialName: `${size} ${ansi} Purging Point Valve`,
        spec: `${size} ANSI ${ansi} w/ Vent Cap`,
        rating,
        category: 'Safety / Maintenance',
      };
    case 'offtake_point':
      return {
        groupType: 'offtake_point',
        keyExtra: '',
        name: 'Offtake Valve w/ Blind Flange',
        officialName: `${size} ${ansi} Offtake Valve w/ Blind Flange`,
        spec: `${size} ANSI ${ansi} Spare Branch`,
        rating,
        category: 'Piping / Branch',
      };
    case 'elbow': {
      const sch = node.schedule || 'Sch-40';
      return {
        groupType: 'elbow',
        keyExtra: '',
        keyRating: sch,
        name: `${size} 90° Elbow (${sch})`,
        officialName: `${size} 90 Deg Elbow ${sch}`,
        spec: `${size} ${sch} Butt-Weld Carbon Steel`,
        rating: 'ASTM A234 WPB',
        category: 'Piping',
      };
    }
    case 'tee': {
      const sch = node.schedule || 'Sch-40';
      return {
        groupType: 'tee',
        keyExtra: '',
        keyRating: sch,
        name: `${size} Equal Tee (${sch})`,
        officialName: `${size} Equal Tee ${sch}`,
        spec: `${size} ${sch} Butt-Weld Carbon Steel`,
        rating: 'ASTM A234 WPB',
        category: 'Piping',
      };
    }
    default:
      return {
        groupType: node.type || 'other',
        keyExtra: '',
        name: node.label || 'Process Component',
        officialName: `${size} ${ansi} ${node.label || 'Component'}`,
        spec: `${size} ANSI ${ansi}`,
        rating,
        category: 'General',
      };
  }
}

function addFlange(groups, sizeStr, ansi, qty, nodeId) {
  const normSize = normalizeDiaString(sizeStr, '4"');
  const normAnsi = ansi || '150#';
  addOrMergeGroup(groups, {
    key: `flange|${normSize}|${normAnsi}|`,
    groupType: 'flange',
    sortOrder: CATEGORY_ORDER.flange,
    size: normSize,
    nominalSize: parseSizeInches(normSize),
    ansiClass: normAnsi,
    name: `${normSize} ${normAnsi} RF Flange`,
    officialName: `${normSize} ${normAnsi} RF Flange`,
    spec: `${normSize} ANSI ${normAnsi} Raised Face Mating Flange`,
    rating: `ANSI ${normAnsi}`,
    category: 'Flanges',
    qty,
    customUnit: null,
    isAuto: true,
    nodeIds: nodeId ? [nodeId] : [],
    edgeIds: [],
  });
}

function addOlet(groups, sizeSpec, oletType, sourceCtx = {}) {
  const normOlet = normalizeOletType(oletType);
  addOrMergeGroup(groups, {
    key: `olet|${sizeSpec}|${normOlet}|`,
    groupType: 'olet',
    sortOrder: CATEGORY_ORDER.olet,
    size: sizeSpec,
    nominalSize: parseSizeInches(sizeSpec),
    ansiClass: '3000#',
    name: `${sizeSpec} ${normOlet}`,
    officialName: `${sizeSpec} ${normOlet}`,
    spec: `${sizeSpec} Forged Branch ${normOlet}`,
    rating: 'ASTM A105',
    category: 'Branch Fittings',
    qty: 1,
    customUnit: null,
    isAuto: true,
    nodeIds: sourceCtx.nodeId ? [sourceCtx.nodeId] : [],
    edgeIds: sourceCtx.edgeId ? [sourceCtx.edgeId] : [],
  });
}

function addNipple(groups, sizeSpec, sourceCtx = {}) {
  addOrMergeGroup(groups, {
    key: `nipple|${sizeSpec}|Sch-80|`,
    groupType: 'nipple',
    sortOrder: CATEGORY_ORDER.nipple,
    size: sizeSpec,
    nominalSize: parseSizeInches(sizeSpec),
    ansiClass: 'Sch-80',
    name: `${sizeSpec} Nipple`,
    officialName: `${sizeSpec} Nipple`,
    spec: `${sizeSpec} Sch-80 Carbon Steel Nipple`,
    rating: 'ASTM A106 Gr-B',
    category: 'Branch Fittings',
    qty: 1,
    customUnit: null,
    isAuto: true,
    nodeIds: sourceCtx.nodeId ? [sourceCtx.nodeId] : [],
    edgeIds: sourceCtx.edgeId ? [sourceCtx.edgeId] : [],
  });
}

function addElbow(groups, sizeStr, qty, sourceCtx = {}) {
  const normSize = normalizeDiaString(sizeStr, '2"');
  addOrMergeGroup(groups, {
    key: `elbow|${normSize}|Sch-40|`,
    groupType: 'elbow',
    sortOrder: CATEGORY_ORDER.elbow,
    size: normSize,
    nominalSize: parseSizeInches(normSize),
    ansiClass: 'Sch-40',
    name: `${normSize} 90° Elbow (Sch-40)`,
    officialName: `${normSize} 90 Deg Elbow Sch-40`,
    spec: `${normSize} Butt-Weld Carbon Steel`,
    rating: 'ASTM A234 WPB',
    category: 'Piping',
    qty,
    customUnit: null,
    isAuto: Boolean(sourceCtx.isAuto),
    nodeIds: sourceCtx.nodeId ? [sourceCtx.nodeId] : [],
    edgeIds: sourceCtx.edgeId ? [sourceCtx.edgeId] : [],
  });
}

/**
 * Aggregates all placed physical components, auto-derived mating flanges,
 * branch OLETs, nipples, elbows, line pipes, and sensing line accessories
 * into a clean, sorted, grouped Bill of Materials.
 */
/**
 * Sanitizes a user-entered extra/spare qty value to a non-negative integer.
 */
export function sanitizeExtraQty(value) {
  const num = Math.floor(Number(value) || 0);
  return num > 0 ? num : 0;
}

/**
 * Formats an uppercase official quantity string (`1 NO`, `12 NOS`, `12 METER`, `10 SET`, `12.5 FT`).
 */
export function formatOfficialQty(qty, customUnit = null) {
  const num = Number(qty) || 0;
  const cleanQty = Number.isInteger(num) ? num : Number(num.toFixed(2));
  if (customUnit) {
    const u = String(customUnit).trim().toUpperCase();
    if (u === 'NOS' || u === 'NO') {
      return cleanQty === 1 ? '1 NO' : `${cleanQty} NOS`;
    }
    return `${cleanQty} ${u}`;
  }
  return cleanQty === 1 ? '1 NO' : `${cleanQty} NOS`;
}

export const CUSTOM_BOM_UNITS = ['METER', 'FT', 'NOS', 'NO', 'SET', 'LOT'];
export const CUSTOM_BOM_CATEGORIES = [
  'Line Pipe',
  'Fittings',
  'Valves',
  'Accessories',
  'Custom',
];

function customCategoryToGroupType(category) {
  const norm = String(category || '').toLowerCase();
  if (norm.includes('pipe')) return 'custom_line_pipe';
  if (norm.includes('fitting')) return 'custom_fittings';
  if (norm.includes('valve')) return 'custom_valves';
  if (norm.includes('accessor')) return 'custom_accessories';
  return 'custom_item';
}

export function aggregateCanvasBom(
  nodes = [],
  edges = [],
  sensingLineFactor = 10,
  sensingLineInches = null,
  bomExtraQtyByKey = {},
  customBomItems = []
) {
  const groups = new Map();
  let boundaryCount = 0;

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const edgeMap = new Map(edges.map((e) => [e.id, e]));

  for (const node of nodes) {
    if (EXCLUDED_VIRTUAL_TYPES.has(node.type)) {
      boundaryCount++;
      continue;
    }

    const size = formatSize(node);
    const ansi = node.ansiClass || '150#';
    const desc = describeNode(node);
    const keyRating = desc.keyRating || ansi;
    const key = `${desc.groupType}|${size}|${keyRating}|${desc.keyExtra || ''}`;

    addOrMergeGroup(groups, {
      key,
      groupType: desc.groupType,
      sortOrder: CATEGORY_ORDER[desc.groupType] ?? 50,
      size,
      nominalSize: parseSizeInches(size),
      ansiClass: keyRating,
      name: desc.name,
      officialName: desc.officialName,
      spec: desc.spec,
      rating: desc.rating,
      category: desc.category,
      qty: 1,
      customUnit: null,
      isAuto: false,
      nodeIds: [node.id],
      edgeIds: [],
    });

    // Rule 1: Flanged vs. Non-Flanged (+2 matching RF Flanges per unit for BV, FS, DGF, Turbine Meter)
    if (FLANGEABLE_TYPES.has(node.type) && isNodeFlanged(node)) {
      addFlange(groups, size, ansi, 2, node.id);
    }

    // Rule 2: Pressure Gauge (`pg`) Auto-BOM (OLET + Nipple matching `${pgSize} x ${hostPipeDia}`)
    if (node.type === 'pg') {
      const pgSize = normalizePgSize(node);
      const oletType = normalizeOletType(node.oletType);
      const hostDia = detectHostPipeDiaForPg(node, edges, nodeMap);
      const branchSpec = `${pgSize} x ${hostDia}`;
      addOlet(groups, branchSpec, oletType, { nodeId: node.id });
      addNipple(groups, branchSpec, { nodeId: node.id });
    }

    // Rule 3: Purging Point (`purging_point`) & Relief Valve (`rv`) Auto-BOM
    // Adds: OLET (`${size} ${oletType}`), Nipple (`${size} Nipple`), 1" Flange, 2" Flange, 2" 90° Elbow
    if (node.type === 'purging_point' || node.type === 'rv') {
      const oletType = normalizeOletType(node.oletType);
      addOlet(groups, size, oletType, { nodeId: node.id });
      addNipple(groups, size, { nodeId: node.id });
      addFlange(groups, '1"', ansi, 1, node.id);
      addFlange(groups, '2"', ansi, 1, node.id);
      addElbow(groups, '2"', 1, { nodeId: node.id, isAuto: true });
    }
  }

  // Count non-length 90° Elbow bends from routed canvas pipe wires
  // (P&ID drawings are schematic / "Not to be Scaled" — never auto-calculate pipe lengths from pixels)
  const pipeEdges = edges.filter(
    (e) => e.wireType !== 'sensing' && e.kind !== 'sensing' && e.kind !== 'instrument'
  );

  const elbowsBySize = new Map();

  for (const edge of pipeEdges) {
    const res = resolveEdgePolyline(edge, nodeMap, edgeMap);
    if (!res?.points || res.points.length < 2) continue;
    const pts = res.points;
    const fromNode = nodeMap.get(edge.sourceNodeId || edge.from);
    const toNode = nodeMap.get(edge.targetNodeId || edge.to);
    const sz =
      Number(edge.pipeSizeInch || edge.nominalSize) ||
      Number(fromNode?.nominalSize) ||
      Number(toNode?.nominalSize) ||
      4;

    let bends = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const c = pts[i + 1];
      const d1 = Math.hypot(b.x - a.x, b.y - a.y);
      const d2 = Math.hypot(c.x - b.x, c.y - b.y);
      if (d1 < 6 || d2 < 6) continue;
      const dot = ((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)) / (d1 * d2);
      if (Math.abs(dot) < 0.35) {
        bends += 1;
      }
    }
    if (bends > 0) {
      if (!elbowsBySize.has(sz)) elbowsBySize.set(sz, { count: 0, edgeIds: [] });
      const elEntry = elbowsBySize.get(sz);
      elEntry.count += bends;
      elEntry.edgeIds.push(edge.id);
    }
  }

  for (const [sz, info] of elbowsBySize.entries()) {
    const sizeStr = `${sz}"`;
    for (const edgeId of info.edgeIds) {
      // merge edgeIds cleanly
      addOrMergeGroup(groups, {
        key: `elbow|${sizeStr}|Sch-40|`,
        groupType: 'elbow',
        sortOrder: CATEGORY_ORDER.elbow,
        size: sizeStr,
        nominalSize: sz,
        ansiClass: 'Sch-40',
        name: `${sizeStr} 90° Elbow (Sch-40)`,
        officialName: `${sizeStr} 90 Deg Elbow Sch-40`,
        spec: `${sizeStr} Butt-Weld Carbon Steel`,
        rating: 'ASTM A234 WPB',
        category: 'Piping',
        qty: 0,
        customUnit: null,
        isAuto: true,
        nodeIds: [],
        edgeIds: [edgeId],
      });
    }
    addElbow(groups, sizeStr, info.count, { isAuto: true });
  }

  // Rule 4: Sensing Line (`wireType === 'sensing'`) Auto-BOM
  // For each sensing wire: Sensing Line Assembly + OLET + Nipple + Isolation Ball Valve
  const factor = [4, 5, 7, 10].includes(Number(sensingLineFactor))
    ? Number(sensingLineFactor)
    : 10;
  const resolvedLenInch =
    Number(sensingLineInches) > 0 ? Number(sensingLineInches) : factor * 6;
  const sensingEdges = edges.filter(
    (e) => e.wireType === 'sensing' || e.kind === 'sensing'
  );

  for (const sEdge of sensingEdges) {
    const sensingSize = normalizeDiaString(sEdge.sensingSize, '1/2"');
    const oletType = normalizeOletType(sEdge.oletType);
    const hostDia = detectHostPipeDiaForSensing(sEdge, nodeMap, edgeMap);
    const branchSpec = `${sensingSize} x ${hostDia}`;

    // 1. Sensing Line Assembly
    addOrMergeGroup(groups, {
      key: `sensing_line|${sensingSize}|${factor}D-${resolvedLenInch}|`,
      groupType: 'sensing_line',
      sortOrder: CATEGORY_ORDER.sensing_line,
      size: sensingSize,
      nominalSize: parseSizeInches(sensingSize),
      ansiClass: 'SS316',
      name: `${factor}D Sensing Line (${sensingSize}, ${resolvedLenInch}")`,
      officialName: `${factor}D Sensing Line (${sensingSize}, ${resolvedLenInch}")`,
      spec: `${sensingSize} OD SS316 Impulse Tubing w/ Fittings`,
      rating: 'SS316 Tube',
      category: 'Instrumentation',
      qty: 1,
      customUnit: null,
      isAuto: false,
      nodeIds: [],
      edgeIds: [sEdge.id],
    });

    // 2. Sensing OLET (`${sensingSize} x ${hostPipeDia} ${oletType}`)
    addOlet(groups, branchSpec, oletType, { edgeId: sEdge.id });

    // 3. Sensing Nipple (`${sensingSize} x ${hostPipeDia} Nipple`)
    addNipple(groups, branchSpec, { edgeId: sEdge.id });

    // 4. Sensing Isolation Ball Valve (`${sensingSize} (${branchSpec}) Isolation Ball Valve`)
    addOrMergeGroup(groups, {
      key: `bv|${branchSpec}|150#|sensing-iso`,
      groupType: 'bv',
      sortOrder: CATEGORY_ORDER.bv,
      size: branchSpec,
      nominalSize: parseSizeInches(sensingSize),
      ansiClass: '150#',
      name: `${branchSpec} Isolation Ball Valve`,
      officialName: `${sensingSize} (${branchSpec}) Isolation Ball Valve`,
      spec: `${sensingSize} (${branchSpec}) Sensing Isolation Ball Valve`,
      rating: 'ANSI 150#',
      category: 'Valves',
      qty: 1,
      customUnit: null,
      isAuto: true,
      nodeIds: [],
      edgeIds: [sEdge.id],
    });
  }

  const sorted = Array.from(groups.values()).sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    if (a.nominalSize !== b.nominalSize) return b.nominalSize - a.nominalSize;
    return a.name.localeCompare(b.name);
  });

  // Additive safety/spare delta map: stale keys of deleted components are naturally ignored
  const extrasMap =
    bomExtraQtyByKey && typeof bomExtraQtyByKey === 'object' ? bomExtraQtyByKey : {};

  const canvasItems = sorted.map((item) => {
    const canvasQty = Number(item.qty) || 0;
    const extraQty = sanitizeExtraQty(extrasMap[item.key]);
    const finalQty = canvasQty + extraQty;
    return {
      ...item,
      canvasQty,
      extraQty,
      qty: finalQty,
      finalQty,
      isAdjusted: extraQty > 0,
      isCustom: false,
      unit: item.customUnit || (finalQty === 1 ? 'No.' : 'Nos.'),
    };
  });

  // Append user-entered Manual / Custom BOM items (e.g., Line Pipe lengths, gasket/bolt sets)
  const safeCustomList = Array.isArray(customBomItems) ? customBomItems : [];
  const manualItems = safeCustomList
    .filter((c) => c && c.id && String(c.description || '').trim())
    .map((c) => {
      const desc = String(c.description).trim();
      const category = String(c.category || 'Line Pipe & Custom').trim();
      const rawUnit = String(c.unit || 'NOS').trim().toUpperCase();
      const unit = CUSTOM_BOM_UNITS.includes(rawUnit) ? rawUnit : 'NOS';
      const baseQty = Math.max(0.01, Number(c.qty) || 1);
      const canvasQty = Number.isInteger(baseQty) ? baseQty : Number(baseQty.toFixed(2));
      const extraQty = sanitizeExtraQty(extrasMap[c.id]);
      const finalQtyRaw = canvasQty + extraQty;
      const finalQty = Number.isInteger(finalQtyRaw)
        ? finalQtyRaw
        : Number(finalQtyRaw.toFixed(2));
      return {
        key: c.id,
        id: c.id,
        groupType: customCategoryToGroupType(category),
        sortOrder: 99,
        size: '',
        nominalSize: 0,
        ansiClass: '',
        name: desc,
        description: desc,
        officialName: desc,
        spec: category,
        rating: 'Manual Entry',
        category,
        canvasQty,
        extraQty,
        qty: finalQty,
        finalQty,
        isAdjusted: extraQty > 0,
        isAuto: false,
        isCustom: true,
        customUnit: unit,
        unit,
        nodeIds: [],
        edgeIds: [],
      };
    });

  const items = [...canvasItems, ...manualItems].map((item, idx) => ({
    ...item,
    itemNo: String(idx + 1).padStart(2, '0'),
  }));

  const round2 = (n) => (Number.isInteger(n) ? n : Number(n.toFixed(2)));
  const totalCanvasQty = round2(items.reduce((sum, item) => sum + item.canvasQty, 0));
  const totalExtraQty = round2(items.reduce((sum, item) => sum + item.extraQty, 0));
  const totalFinalQty = round2(totalCanvasQty + totalExtraQty);

  return {
    items,
    uniqueCount: items.length,
    customCount: manualItems.length,
    totalQty: totalFinalQty,
    totalCanvasQty,
    totalExtraQty,
    totalFinalQty,
    adjustedCount: items.filter((i) => i.isAdjusted).length,
    boundaryCount,
  };
}

/**
 * Core/Major equipment families pre-selected by "Major Only" and by smart default
 * when total BOM items exceed 12.
 */
export const MAJOR_BOM_GROUP_TYPES = new Set([
  'ij',
  'bv',
  'check_valve',
  'globe_valve',
  'butterfly_valve',
  'fs',
  'dgf',
  'ssv',
  'reg',
  'reg_ssv',
  'rv',
  'tm',
  'meter',
  'diaphragm_meter',
  'rotary_meter',
  'pg',
  'sensing_line',
]);

/**
 * Returns true if an aggregated BOM row is considered a core/major component
 * (excluding secondary auto-accessories such as RF Flanges, OLETs, Nipples,
 * Elbows, Line Pipes, and auto-derived sensing isolation ball valves).
 */
export function isMajorBomItem(item) {
  if (!item) return false;
  if (item.isCustom) return true;
  return MAJOR_BOM_GROUP_TYPES.has(item.groupType) && !item.isAuto;
}

/**
 * Smart default selection when `pdfSelectedBomKeys === null`:
 * - If total items <= 12: select all items.
 * - If total items > 12: pre-select only core/major equipment so Page 1 stays clean.
 */
export function getDefaultSelectedBomKeys(items = []) {
  if (!Array.isArray(items) || items.length === 0) return [];
  if (items.length <= 12) return items.map((i) => i.key);
  return items.filter(isMajorBomItem).map((i) => i.key);
}

/**
 * Returns the keys for the "Major Only" quick preset button regardless of total count.
 */
export function getMajorOnlyBomKeys(items = []) {
  if (!Array.isArray(items) || items.length === 0) return [];
  return items.filter(isMajorBomItem).map((i) => i.key);
}

/**
 * Resolves the active selected BOM key Set for the current live canvas items:
 * - When `pdfSelectedBomKeys === null`, applies the smart default.
 * - When `pdfSelectedBomKeys` is an array, intersects strictly with current live keys
 *   (ignoring stale keys of deleted components and never silently auto-adding new minor accessories).
 */
export function resolveActiveSelectedBomKeySet(items = [], pdfSelectedBomKeys = null) {
  const validKeys = new Set(items.map((i) => i.key));
  if (pdfSelectedBomKeys === null || pdfSelectedBomKeys === undefined) {
    return new Set(getDefaultSelectedBomKeys(items));
  }
  const active = new Set();
  for (const key of pdfSelectedBomKeys) {
    if (validKeys.has(key)) active.add(key);
  }
  return active;
}

/**
 * Groups selected BOM items by category (`groupType`), omits empty categories,
 * dynamically re-numbers sequentially (`01`, `02`... and `a.`, `b.`...), and
 * balances them across 2 columns by visual line height weight so nothing clips.
 */
export function buildBalancedPage1BomLayout(
  items = [],
  selectedKeySet = null,
  options = {}
) {
  const showSpareTag = options?.showSpareTag !== false;
  const totalCount = items.length;
  const filtered = selectedKeySet
    ? items.filter((item) => selectedKeySet.has(item.key))
    : items;

  const familyOrder = [];
  const byFamily = new Map();

  for (const item of filtered) {
    const fam = item.groupType || item.key;
    if (!byFamily.has(fam)) {
      byFamily.set(fam, []);
      familyOrder.push(fam);
    }
    byFamily.get(fam).push(item);
  }

  const groups = familyOrder.map((fam, idx) => {
    const list = byFamily.get(fam);
    const itemNo = String(idx + 1).padStart(2, '0');
    const lines = list.map((it, subIdx) => {
      const qtyUnit = formatOfficialQty(it.qty, it.customUnit);
      const extra = Number(it.extraQty) || 0;
      const spareTag = showSpareTag && extra > 0 ? `, +${extra} spare` : '';
      const baseDesc = it.officialName || `${it.spec} ${it.name}`;
      const prefix = list.length > 1 ? `${String.fromCharCode(97 + subIdx)}. ` : '';
      return `${prefix}${baseDesc} (${qtyUnit}${spareTag})`;
    });
    const weight = lines.length + 0.35;
    return { itemNo, groupType: fam, lines, weight };
  });

  // Visual line-height-balanced 2-column split preserving strict sequential order 01..N
  let splitIdx = groups.length;
  let bestDiff = Infinity;
  const totalWeight = groups.reduce((s, g) => s + g.weight, 0);

  if (groups.length <= 1) {
    splitIdx = groups.length;
  } else {
    let running = 0;
    for (let i = 1; i < groups.length; i++) {
      running += groups[i - 1].weight;
      const rightWeight = totalWeight - running;
      const diff = Math.abs(running - rightWeight);
      if (diff < bestDiff) {
        bestDiff = diff;
        splitIdx = i;
      }
    }
  }

  const left = groups.slice(0, splitIdx);
  const right = groups.slice(splitIdx);

  const leftWeight = left.reduce((s, g) => s + g.weight, 0);
  const rightWeight = right.reduce((s, g) => s + g.weight, 0);
  const leftLines = left.reduce((s, g) => s + g.lines.length, 0);
  const rightLines = right.reduce((s, g) => s + g.lines.length, 0);
  const maxColLines = Math.max(leftLines, rightLines);
  const maxColWeight = Math.max(leftWeight, rightWeight);
  const totalVisualLines = leftLines + rightLines;

  // Adaptive compact typography tier matching Page 1 BOM box vertical budget
  let fontProfile;
  if (maxColWeight <= 10) {
    fontProfile = { tier: 'normal', fontSizePx: 8.4, lineHeight: 1.32, cellPadY: 1.5 };
  } else if (maxColWeight <= 13.5) {
    fontProfile = { tier: 'compact', fontSizePx: 7.4, lineHeight: 1.2, cellPadY: 1.0 };
  } else {
    fontProfile = { tier: 'tight', fontSizePx: 6.7, lineHeight: 1.14, cellPadY: 0.65 };
  }

  const fitsCleanly = maxColWeight <= 15.5 && totalVisualLines <= 26;

  return {
    left,
    right,
    showSpareTag,
    adjustedSelectedCount: filtered.filter((it) => Number(it.extraQty) > 0).length,
    totalGroups: groups.length,
    selectedCount: filtered.length,
    totalCount,
    leftLines,
    rightLines,
    maxColLines,
    maxColWeight: Number(maxColWeight.toFixed(2)),
    totalVisualLines,
    fitsCleanly,
    fontProfile,
  };
}
