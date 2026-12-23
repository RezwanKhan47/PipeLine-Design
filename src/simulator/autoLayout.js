/**
 * Auto-Layout P&ID Graph Generator
 * Converts Calculation Studio results into an industrial node/edge schematic graph
 * supporting 1 to N dynamic meter runs without overlap.
 */

export function buildAutoLayoutGraph(calcResults, sourcePressure = 60, reqPressure = 15) {
  const inletSize = calcResults?.pipeSizing?.inletPipe?.nominal || 4;
  const outletSize = calcResults?.pipeSizing?.outletPipe?.nominal || 6;
  const regSize = calcResults?.regulatorSizing?.selectedRegulator?.nominalSize || 2;
  const ssvSize = calcResults?.regulatorSizing?.selectedRegulator?.ssvSize || 3;
  const sensingFactor = calcResults?.regulatorSizing?.sensingLineFactor || 10;
  const sensingInches = calcResults?.regulatorSizing?.sensingLineInches || 60;
  const runs = calcResults?.meterSizing?.runs || [
    {
      id: 'run-1',
      label: 'CNG',
      stdFlowM3Hr: 1375,
      equivalentLineFlow: 681.26,
      selectedMeter: { nominalSize: 6, gSize: 'G-650', ansiClass: 'ANSI 150#' },
    },
    {
      id: 'run-2',
      label: 'Captive',
      stdFlowM3Hr: 47,
      equivalentLineFlow: 23.29,
      selectedMeter: { nominalSize: 2, gSize: 'G-65', ansiClass: 'ANSI 150#' },
    },
  ];

  const runCount = Math.max(1, runs.length);
  const branchSpacing = runCount <= 2 ? 210 : 155;
  const firstBranchY = runCount === 1 ? 210 : 120;
  const lastBranchY = firstBranchY + (runCount - 1) * branchSpacing;
  const mainY = runCount === 1 ? 210 : Math.round((firstBranchY + lastBranchY) / 2);

  const nodes = [
    {
      id: 'drs-1',
      type: 'drs',
      x: 62,
      y: mainY,
      rotation: 0,
      label: 'INLET SOURCE',
      sublabel: `${inletSize}" · 150#`,
      nominalSize: inletSize,
      sizeOption: `${inletSize}"`,
      zone: 'inlet',
      designPressure: sourcePressure,
    },
    {
      id: 'ij-1',
      type: 'ij',
      x: 134,
      y: mainY,
      label: 'IJ',
      sublabel: `${inletSize}" 150#`,
      nominalSize: inletSize,
      zone: 'inlet',
    },
    {
      id: 'pg-1',
      type: 'pg',
      x: 192,
      y: mainY - 46,
      tapX: 192,
      tapY: mainY,
      label: 'PG-1',
      sublabel: 'Inlet Gauge',
      nominalSize: inletSize,
      zone: 'inlet',
      maxScale: Math.max(100, Math.ceil((sourcePressure * 1.5) / 20) * 20),
    },
    {
      id: 'bv-1',
      type: 'bv',
      x: 242,
      y: mainY,
      label: `${inletSize}" BV-1`,
      sublabel: 'Inlet Isolation',
      nominalSize: inletSize,
      zone: 'inlet',
      isOpen: true,
    },
    {
      id: 'dgf-1',
      type: 'dgf',
      x: 306,
      y: mainY,
      label: '5µm Filter',
      sublabel: `${inletSize}" DGF`,
      nominalSize: inletSize,
      zone: 'inlet',
    },
    {
      id: 'red-1',
      type: 'reducer',
      x: 354,
      y: mainY,
      rotation: 0,
      label: `${inletSize}"`,
      sublabel: 'Reducer / Expander',
      nominalSize: inletSize,
      sizeOption: `${inletSize}"`,
      zone: 'inlet',
    },
    {
      id: 'ssv-1',
      type: 'ssv',
      x: 390,
      y: mainY,
      label: `${ssvSize}" SSV`,
      sublabel: 'Slam-Shut Safety Valve',
      nominalSize: ssvSize,
      sizeOption: `${ssvSize}"`,
      ansiClass: '150#',
      withFlange: true,
      zone: 'inlet',
    },
    {
      id: 'reg-1',
      type: 'reg',
      x: 450,
      y: mainY,
      label: `${regSize}" Regulator`,
      sublabel: calcResults?.regulatorSizing?.selectedRegulator?.displayName || `${regSize}" 150# Pilot Regulator`,
      series: calcResults?.regulatorSizing?.selectedRegulator?.series || 'Type EZR (Pilot Operated)',
      brandName: calcResults?.regulatorSizing?.selectedRegulator?.brandName || 'Emerson Fisher',
      nominalSize: regSize,
      sizeOption: `${regSize}"`,
      ansiClass: '150#',
      withFlange: true,
      zone: 'regulated',
      setpoint: reqPressure,
    },
    {
      id: 'exp-1',
      type: 'expander',
      x: 500,
      y: mainY,
      rotation: 0,
      label: `${outletSize}"`,
      sublabel: 'Reducer / Expander',
      nominalSize: outletSize,
      sizeOption: `${outletSize}"`,
      zone: 'regulated',
    },
    {
      id: 'rv-1',
      type: 'rv',
      x: 550,
      y: mainY - 30,
      tapX: 550,
      tapY: mainY,
      label: '1" RV',
      sublabel: 'Token Relief Valve',
      nominalSize: 1,
      sizeOption: '1"',
      ansiClass: '150#',
      oletType: 'TOL',
      zone: 'regulated',
    },
    {
      id: 'pg-2',
      type: 'pg',
      x: 626,
      y: mainY - 46,
      tapX: 626,
      tapY: mainY,
      label: 'PG-2',
      sublabel: 'Outlet Gauge',
      nominalSize: outletSize,
      zone: 'regulated',
      maxScale: Math.max(30, Math.ceil((reqPressure * 2) / 10) * 10),
    },
    {
      id: 'tee-1',
      type: 'tee',
      x: 670,
      y: mainY,
      label: 'Header Manifold',
      sublabel: `${outletSize}" Sch-40`,
      nominalSize: outletSize,
      zone: 'regulated',
    },
  ];

  const makeEdge = ({
    id,
    from,
    sourcePort = 'right',
    to,
    targetPort = 'left',
    kind = 'process',
    wireType = 'pipe',
    zone = 'inlet',
    nominalSize = 4,
    extra = {},
  }) => ({
    id,
    from,
    to,
    sourceNodeId: from,
    sourcePort,
    targetNodeId: to,
    targetPort,
    kind,
    wireType,
    zone,
    nominalSize,
    pipeSizeInch: nominalSize,
    waypoints: [],
    ...extra,
  });

  const edges = [
    makeEdge({ id: 'e-drs-ij', from: 'drs-1', to: 'ij-1', zone: 'inlet', nominalSize: inletSize }),
    makeEdge({ id: 'e-ij-bv1', from: 'ij-1', to: 'bv-1', zone: 'inlet', nominalSize: inletSize }),
    makeEdge({ id: 'e-ij-pg1', from: 'ij-1', sourcePort: 'right', to: 'pg-1', targetPort: 'bottom', kind: 'instrument', zone: 'inlet', nominalSize: inletSize }),
    makeEdge({ id: 'e-bv1-dgf', from: 'bv-1', to: 'dgf-1', zone: 'inlet', nominalSize: inletSize }),
    makeEdge({ id: 'e-dgf-red', from: 'dgf-1', to: 'red-1', zone: 'inlet', nominalSize: inletSize }),
    makeEdge({ id: 'e-red-ssv', from: 'red-1', to: 'ssv-1', zone: 'inlet', nominalSize: regSize }),
    makeEdge({ id: 'e-ssv-reg', from: 'ssv-1', to: 'reg-1', zone: 'inlet', nominalSize: regSize }),
    makeEdge({ id: 'e-reg-exp', from: 'reg-1', to: 'exp-1', zone: 'regulated', nominalSize: outletSize }),
    makeEdge({ id: 'e-exp-tee', from: 'exp-1', to: 'tee-1', zone: 'regulated', nominalSize: outletSize }),
    makeEdge({ id: 'e-exp-rv', from: 'exp-1', sourcePort: 'right', to: 'rv-1', targetPort: 'bottom', kind: 'instrument', zone: 'regulated', nominalSize: 1 }),
    makeEdge({ id: 'e-exp-pg2', from: 'exp-1', sourcePort: 'right', to: 'pg-2', targetPort: 'bottom', kind: 'instrument', zone: 'regulated', nominalSize: outletSize }),
    makeEdge({
      id: 'e-sensing-ssv',
      from: 'exp-1',
      sourcePort: 'right',
      to: 'ssv-1',
      targetPort: 'sensingBottom',
      kind: 'sensing',
      wireType: 'sensing',
      zone: 'sensing',
      nominalSize: 0.5,
      extra: {
        sourceTap: { edgeId: 'e-exp-tee', t: 0.54 },
        waypoints: [
          { x: 595, y: mainY + 66 },
          { x: 390, y: mainY + 66 },
        ],
        label: `${sensingFactor}D Sensing (${sensingInches}")`,
        showLabel: true,
        labelT: 0.5,
      },
    }),
    makeEdge({
      id: 'e-sensing-reg',
      from: 'exp-1',
      sourcePort: 'right',
      to: 'reg-1',
      targetPort: 'sensingBottom',
      kind: 'sensing',
      wireType: 'sensing',
      zone: 'sensing',
      nominalSize: 0.5,
      extra: {
        sourceTap: { edgeId: 'e-sensing-ssv', t: 0.65 },
        waypoints: [],
        label: 'Regulator Impulse',
        showLabel: false,
        labelT: 0.5,
      },
    }),
  ];

  // Add each meter run branch dynamically
  runs.forEach((run, idx) => {
    const branchY = runCount === 1 ? mainY : firstBranchY + idx * branchSpacing;
    const meterSize = run.selectedPipeSize ?? run.selectedMeter.nominalSize;
    const gSize = run.rating || run.selectedMeter.gSize;
    const runId = run.id || `run-${idx + 1}`;
    const bvUpId = `bv-up-${idx + 1}`;
    const tmId = `tm-${idx + 1}`;
    const bvDownId = `bv-dn-${idx + 1}`;
    const outId = `out-${idx + 1}`;

    nodes.push(
      {
        id: bvUpId,
        type: 'bv',
        x: 734,
        y: branchY,
        label: `${meterSize}" BV-${idx * 2 + 2}`,
        sublabel: `${run.label} Inlet Valve`,
        nominalSize: meterSize,
        sizeOption: `${meterSize}"`,
        ansiClass: '150#',
        withFlange: true,
        zone: 'regulated',
        runId,
        isOpen: true,
      },
      {
        id: tmId,
        type: 'tm',
        x: 822,
        y: branchY,
        label: `${meterSize}" ${gSize} + EVC`,
        sublabel: `${run.label} Meter Run`,
        nominalSize: meterSize,
        sizeOption: `${meterSize}"`,
        ansiClass: '150#',
        withFlange: true,
        gSize,
        zone: 'regulated',
        runId,
        designStdFlow: run.stdFlowM3Hr,
        designLineFlow: run.equivalentLineFlow,
        beforeInches: run.before3DInch ?? run.beforeInches,
        afterInches: run.after5DInch ?? run.afterInches,
      },
      {
        id: bvDownId,
        type: 'bv',
        x: 912,
        y: branchY,
        label: `${meterSize}" BV-${idx * 2 + 3}`,
        sublabel: `${run.label} Outlet Valve`,
        nominalSize: meterSize,
        sizeOption: `${meterSize}"`,
        ansiClass: '150#',
        withFlange: true,
        zone: 'regulated',
        runId,
        isOpen: true,
      },
      {
        id: outId,
        type: 'outlet',
        x: 1025,
        y: branchY,
        label: `${(run.label || `RUN ${idx + 1}`).toUpperCase()} OUTLET`,
        sublabel: `${meterSize}" ANSI 150#`,
        nominalSize: meterSize,
        sizeOption: `${meterSize}"`,
        zone: 'regulated',
        runId,
        designStdFlow: run.stdFlowM3Hr,
      }
    );

    const teePort = branchY < mainY ? 'top' : branchY > mainY ? 'bottom' : 'right';

    edges.push(
      makeEdge({
        id: `e-tee-${bvUpId}`,
        from: 'tee-1',
        sourcePort: teePort,
        to: bvUpId,
        targetPort: 'left',
        zone: 'regulated',
        nominalSize: meterSize,
        extra: { runId, orthogonal: true },
      }),
      makeEdge({
        id: `e-${bvUpId}-${tmId}`,
        from: bvUpId,
        to: tmId,
        zone: 'regulated',
        nominalSize: meterSize,
        extra: { runId },
      }),
      makeEdge({
        id: `e-${tmId}-${bvDownId}`,
        from: tmId,
        to: bvDownId,
        zone: 'regulated',
        nominalSize: meterSize,
        extra: { runId },
      }),
      makeEdge({
        id: `e-${bvDownId}-${outId}`,
        from: bvDownId,
        to: outId,
        zone: 'regulated',
        nominalSize: meterSize,
        extra: { runId },
      })
    );
  });

  const viewBoxHeight = Math.max(460, lastBranchY + 130);

  return {
    nodes,
    edges,
    viewBox: { width: 1120, height: viewBoxHeight },
  };
}
