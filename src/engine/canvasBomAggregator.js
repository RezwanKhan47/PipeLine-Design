/**
 * Strictly Canvas-Driven Live Materials List (BOM) Aggregator
 * Derives procurement quantities EXCLUSIVELY from the physical components
 * and sensing lines currently placed on the P&ID Simulator canvas.
 */

const CATEGORY_ORDER = {
  ij: 1,
  bv: 2,
  dgf: 3,
  reducer: 4,
  expander: 4,
  ssv: 5,
  reg: 6,
  rv: 7,
  tm: 8,
  pg: 9,
  purging_point: 10,
  offtake_point: 11,
  tee: 12,
  sensing_line: 13,
};

const EXCLUDED_VIRTUAL_TYPES = new Set(['drs', 'outlet']);

function formatSize(node) {
  if (node.type === 'pg') {
    if (node.maxScale) return `0–${node.maxScale} psig`;
    return node.sizeOption || '0–100 psig';
  }
  if (node.sizeOption) return node.sizeOption;
  if (node.nominalSize !== undefined && node.nominalSize !== null) {
    return `${node.nominalSize}"`;
  }
  return '4"';
}

function describeNode(node) {
  const size = formatSize(node);
  const ansi = node.ansiClass || '150#';
  const rating = node.type === 'pg' ? '4" Dial SS316' : `ANSI ${ansi}`;

  switch (node.type) {
    case 'ij':
      return {
        groupType: 'ij',
        name: 'Insulating Joint (Monolithic)',
        spec: `${size} ANSI ${ansi}`,
        rating,
        meterRating: '',
        category: 'Piping',
      };
    case 'bv':
      return {
        groupType: 'bv',
        name: 'Flanged Ball Valve',
        spec: `${size} ANSI ${ansi} Full Bore`,
        rating,
        meterRating: '',
        category: 'Valves',
      };
    case 'dgf':
      return {
        groupType: 'dgf',
        name: '5-Micron Dry Gas Filter',
        spec: `${size} ANSI ${ansi} w/ ΔP Gauge`,
        rating,
        meterRating: '',
        category: 'Filtration',
      };
    case 'reducer':
    case 'expander':
      return {
        groupType: 'reducer',
        name: 'Concentric Reducer / Expander',
        spec: `${size} Sch-40 Butt-Weld`,
        rating: 'ASTM A234 WPB',
        meterRating: '',
        category: 'Piping',
      };
    case 'ssv':
      return {
        groupType: 'ssv',
        name: 'Slam-Shut Safety Valve (SSV)',
        spec: `${size} ANSI ${ansi} Overpressure Trip`,
        rating,
        meterRating: '',
        category: 'Safety',
      };
    case 'reg':
      return {
        groupType: 'reg',
        name: `Pilot Pressure Regulator${node.brandName ? ` (${node.brandName})` : ''}`,
        spec: `${size} ANSI ${ansi}${node.series ? ` · ${node.series}` : ''}`,
        rating,
        meterRating: node.series || '',
        category: 'Regulation',
      };
    case 'rv':
      return {
        groupType: 'rv',
        name: 'Token Relief Valve (RV)',
        spec: `${size} ANSI ${ansi} Spring-Loaded`,
        rating,
        meterRating: '',
        category: 'Safety',
      };
    case 'tm': {
      const gSize = node.gSize || 'G-250';
      return {
        groupType: 'tm',
        name: 'Turbine Gas Meter + EVC',
        spec: `${size} ${gSize} ANSI ${ansi}`,
        rating,
        meterRating: gSize,
        category: 'Metering',
      };
    }
    case 'pg':
      return {
        groupType: 'pg',
        name: 'Bourdon Pressure Gauge w/ Siphon',
        spec: `${size} Dial Gauge`,
        rating: '4" Dial SS316',
        meterRating: '',
        category: 'Instrumentation',
      };
    case 'purging_point':
      return {
        groupType: 'purging_point',
        name: 'Purging Valve Assembly',
        spec: `${size} ANSI ${ansi} w/ Vent Cap`,
        rating,
        meterRating: '',
        category: 'Safety / Maintenance',
      };
    case 'offtake_point':
      return {
        groupType: 'offtake_point',
        name: 'Offtake Valve w/ Blind Flange',
        spec: `${size} ANSI ${ansi} Spare Branch`,
        rating,
        meterRating: '',
        category: 'Piping / Branch',
      };
    case 'tee':
      return {
        groupType: 'tee',
        name: 'Header Tee / Pipe Fitting',
        spec: `${size} Sch-40 Carbon Steel`,
        rating: 'ASTM A234 WPB',
        meterRating: '',
        category: 'Piping',
      };
    default:
      return {
        groupType: node.type || 'other',
        name: node.label || 'Process Component',
        spec: `${size} ANSI ${ansi}`,
        rating,
        meterRating: '',
        category: 'General',
      };
  }
}

/**
 * Aggregates all placed physical components & sensing lines into a clean,
 * sorted, grouped Bill of Materials.
 */
export function aggregateCanvasBom(nodes = [], edges = []) {
  const groups = new Map();
  let boundaryCount = 0;

  for (const node of nodes) {
    if (EXCLUDED_VIRTUAL_TYPES.has(node.type)) {
      boundaryCount++;
      continue;
    }

    const size = formatSize(node);
    const ansi = node.ansiClass || '150#';
    const desc = describeNode(node);
    const key = `${desc.groupType}|${size}|${ansi}|${desc.meterRating}`;

    if (!groups.has(key)) {
      groups.set(key, {
        key,
        groupType: desc.groupType,
        sortOrder: CATEGORY_ORDER[desc.groupType] ?? 50,
        size,
        nominalSize: Number(node.nominalSize) || 0,
        ansiClass: ansi,
        name: desc.name,
        spec: desc.spec,
        rating: desc.rating,
        category: desc.category,
        qty: 0,
        nodeIds: [],
        edgeIds: [],
      });
    }

    const entry = groups.get(key);
    entry.qty += 1;
    entry.nodeIds.push(node.id);
  }

  // Count 10D Sensing / Impulse Line Assemblies present on the canvas
  const sensingEdges = edges.filter(
    (e) => e.wireType === 'sensing' || e.kind === 'sensing'
  );
  if (sensingEdges.length > 0) {
    groups.set('sensing_line|1/2"|SS316|', {
      key: 'sensing_line|1/2"|SS316|',
      groupType: 'sensing_line',
      sortOrder: CATEGORY_ORDER.sensing_line,
      size: '1/2"',
      nominalSize: 0.5,
      ansiClass: 'SS316',
      name: '10D Sensing Line Assembly',
      spec: '1/2" OD SS316 Impulse Tubing w/ Fittings',
      rating: 'SS316 Tube',
      category: 'Instrumentation',
      qty: sensingEdges.length,
      nodeIds: [],
      edgeIds: sensingEdges.map((e) => e.id),
    });
  }

  const sorted = Array.from(groups.values()).sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    if (a.nominalSize !== b.nominalSize) return b.nominalSize - a.nominalSize;
    return a.spec.localeCompare(b.spec);
  });

  const items = sorted.map((item, idx) => ({
    ...item,
    itemNo: String(idx + 1).padStart(2, '0'),
    unit: item.qty === 1 ? 'No.' : 'Nos.',
  }));

  const totalQty = items.reduce((sum, item) => sum + item.qty, 0);

  return {
    items,
    uniqueCount: items.length,
    totalQty,
    boundaryCount,
  };
}
