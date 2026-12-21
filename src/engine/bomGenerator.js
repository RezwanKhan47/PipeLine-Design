/**
 * Dynamic Bill of Materials (BOM) Generator
 * Builds an ANSI-compliant industrial equipment schedule directly from calculation results.
 */

export function generateBom(calcResults, simNodes = []) {
  if (!calcResults) return [];

  const { cmsClass, pipeSizing, regulatorSizing, meterSizing } = calcResults;
  const inletSize = pipeSizing.inletPipe.nominal;
  const outletSize = pipeSizing.outletPipe.nominal;
  const regSize = regulatorSizing.selectedRegulator.nominalSize;
  const ssvSize = regulatorSizing.selectedRegulator.ssvSize;
  const ansiShort = cmsClass.ansiClass.replace('ANSI Class ', 'ANSI ');

  const runSizes = meterSizing.runs.map((r) => r.selectedMeter.nominalSize);
  const uniqueIjSizes = [inletSize, ...runSizes];
  const ijSizeList = uniqueIjSizes.map((s) => `${s}"`).join(', ');
  const ijQty = 1 + meterSizing.runs.length;

  // Group run isolation ball valves (2 per meter run: upstream + downstream)
  const valveCountsBySize = new Map();
  runSizes.forEach((sz) => {
    valveCountsBySize.set(sz, (valveCountsBySize.get(sz) || 0) + 2);
  });
  const runValveSpec = Array.from(valveCountsBySize.entries())
    .map(([sz, count]) => `${sz}" (×${count})`)
    .join(' & ');
  const totalRunValves = meterSizing.runs.length * 2;

  const items = [
    {
      itemNo: '01',
      name: 'Insulating Joint (Monolithic)',
      spec: `${ijSizeList} ${ansiShort}`,
      rating: ansiShort,
      qty: ijQty,
      unit: ijQty === 1 ? 'No.' : 'Nos.',
      category: 'Piping',
    },
    {
      itemNo: '02',
      name: 'Flanged Ball Valve (Inlet)',
      spec: `${inletSize}" ${ansiShort} Full Bore`,
      rating: ansiShort,
      qty: 1,
      unit: 'No.',
      category: 'Valves',
    },
    {
      itemNo: '03',
      name: '5-Micron Dry Gas Filter',
      spec: `${inletSize}" ${ansiShort} w/ ΔP Gauge`,
      rating: ansiShort,
      qty: 1,
      unit: 'No.',
      category: 'Filtration',
    },
    {
      itemNo: '04',
      name: 'Concentric Reducer & Expander',
      spec: `${inletSize}"×${regSize}" & ${regSize}"×${outletSize}" Sch-40`,
      rating: 'ASTM A234 WPB',
      qty: 2,
      unit: 'Nos.',
      category: 'Piping',
    },
    {
      itemNo: '05',
      name: 'Slam-Shut Valve (SSV)',
      spec: `${ssvSize}" ${regulatorSizing.selectedRegulator.ansiClass} + ${regulatorSizing.sensingLineFactor || 10}D (${regulatorSizing.sensingLineInches}") Line`,
      rating: ansiShort,
      qty: 1,
      unit: 'No.',
      category: 'Safety',
    },
    {
      itemNo: '06',
      name: `Pilot Pressure Regulator (${regulatorSizing.selectedRegulator.brandName})`,
      spec: `${regSize}" ${regulatorSizing.selectedRegulator.series}`,
      rating: ansiShort,
      qty: 1,
      unit: 'No.',
      category: 'Regulation',
    },
    {
      itemNo: '07',
      name: 'Token Relief Valve (RV)',
      spec: '1" NPT / 150# Spring-Loaded',
      rating: ansiShort,
      qty: 1,
      unit: 'No.',
      category: 'Safety',
    },
    {
      itemNo: '08',
      name: 'Run Isolation Ball Valves',
      spec: `${runValveSpec || `${outletSize}" (×2)`} ${regulatorSizing.selectedRegulator.ansiClass}`,
      rating: ansiShort,
      qty: totalRunValves,
      unit: totalRunValves === 1 ? 'No.' : 'Nos.',
      category: 'Valves',
    },
  ];

  // Add per-run meters dynamically starting at item 09
  meterSizing.runs.forEach((run, idx) => {
    const num = String(9 + idx).padStart(2, '0');
    items.push({
      itemNo: num,
      name: `${run.selectedMeter.familyLabel} + EVC (${run.label})`,
      spec: `${run.selectedMeter.nominalSize}" ${run.selectedMeter.gSize} ${run.selectedMeter.ansiClass}`,
      rating: run.selectedMeter.ansiClass,
      qty: 1,
      unit: 'No.',
      category: 'Metering',
    });
  });

  // Pressure Gauges (Inlet + Regulated Header)
  let nextIdx = 9 + meterSizing.runs.length;
  items.push({
    itemNo: String(nextIdx++).padStart(2, '0'),
    name: 'Bourdon Pressure Gauges w/ Siphon',
    spec: '0–100 psig (Inlet) & 0–30 psig (Outlet)',
    rating: '4" Dial SS316',
    qty: 2,
    unit: 'Nos.',
    category: 'Instrumentation',
  });

  // Dynamically count placed Purging Point nodes on the P&ID canvas
  if (Array.isArray(simNodes) && simNodes.length > 0) {
    const purgeGroups = new Map();
    const offtakeGroups = new Map();

    simNodes.forEach((n) => {
      const sizeStr = n.sizeOption || `${n.nominalSize || 1}"`;
      const ansi = n.ansiClass || '150#';
      const key = `${sizeStr}|${ansi}`;
      if (n.type === 'purging_point') {
        purgeGroups.set(key, (purgeGroups.get(key) || 0) + 1);
      } else if (n.type === 'offtake_point') {
        offtakeGroups.set(key, (offtakeGroups.get(key) || 0) + 1);
      }
    });

    purgeGroups.forEach((qty, key) => {
      const [sizeStr, ansi] = key.split('|');
      items.push({
        itemNo: String(nextIdx++).padStart(2, '0'),
        name: `${sizeStr} ${ansi} Purging Valve Assembly`,
        spec: `${sizeStr} Flanged Valve + Vent Cap`,
        rating: `ANSI ${ansi}`,
        qty,
        unit: qty === 1 ? 'No.' : 'Nos.',
        category: 'Safety / Maintenance',
      });
    });

    offtakeGroups.forEach((qty, key) => {
      const [sizeStr, ansi] = key.split('|');
      items.push({
        itemNo: String(nextIdx++).padStart(2, '0'),
        name: `${sizeStr} ${ansi} Offtake Valve w/ Blind Flange`,
        spec: `${sizeStr} Full-Bore Ball Valve + Blind Cap`,
        rating: `ANSI ${ansi}`,
        qty,
        unit: qty === 1 ? 'No.' : 'Nos.',
        category: 'Piping / Branch',
      });
    });
  }

  return items;
}
