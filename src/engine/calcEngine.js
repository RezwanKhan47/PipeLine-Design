import { lookupCmsClassification, selectSch40Pipe } from '../catalogs/cmsCatalog.js';
import { selectMeterForCapacity } from '../catalogs/meterCatalog.js';
import { getBrandById, selectRegulatorBody } from './regulatorCatalog.js';

const M3_TO_SCF = 35.3147;

/**
 * Resolves the three decoupled pressure variables (in psig) cleanly from constants & reqPressure.
 */
export function resolvePressures(constants = {}, reqPressurePsig = 15) {
  const baseP = Number(constants.basePressurePsia) || 14.73;

  const rawMinOp = constants.minOperatingPressurePsig ?? constants.minOperatingPressure;
  const minOperatingPressurePsig = Math.max(
    0.5,
    rawMinOp !== undefined && rawMinOp !== null && !Number.isNaN(Number(rawMinOp))
      ? Number(rawMinOp)
      : 40
  );

  const rawP1 =
    constants.isP1Custom && constants.regulatorP1Psig !== undefined
      ? constants.regulatorP1Psig
      : constants.regulatorP1Psig ?? minOperatingPressurePsig;
  const regulatorP1Psig = Math.max(
    0.5,
    rawP1 !== undefined && rawP1 !== null && !Number.isNaN(Number(rawP1))
      ? Number(rawP1)
      : minOperatingPressurePsig
  );

  const fallbackReq = Math.max(
    0.5,
    reqPressurePsig !== undefined && reqPressurePsig !== null && !Number.isNaN(Number(reqPressurePsig))
      ? Number(reqPressurePsig)
      : 15
  );
  const rawP2 =
    constants.isP2Custom && constants.regulatorP2Psig !== undefined
      ? constants.regulatorP2Psig
      : constants.regulatorP2Psig ?? fallbackReq;
  const regulatorP2Psig = Math.max(
    0.5,
    rawP2 !== undefined && rawP2 !== null && !Number.isNaN(Number(rawP2))
      ? Number(rawP2)
      : fallbackReq
  );

  return {
    baseP,
    minOperatingPressurePsig,
    regulatorP1Psig,
    regulatorP2Psig,
    pPipeInPsia: minOperatingPressurePsig + baseP,
    p1Psia: regulatorP1Psig + baseP,
    p2Psia: regulatorP2Psig + baseP,
  };
}

/**
 * Sums total flow rate (m³/hr) across all active meter runs.
 */
export function calculateTotalLoad(meterRuns = []) {
  return meterRuns.reduce((sum, run) => sum + Math.max(0, Number(run.flow) || 0), 0);
}

/**
 * Velocity-based pipe diameter calculation using decoupled pressures:
 *   - CMS Inlet Header: P_pipe_in_psia = minOperatingPressurePsig + baseP
 *   - Regulator Inlet: P1_psia = regulatorP1Psig + baseP
 *   - Regulator Outlet Header: P2_psia = regulatorP2Psig + baseP
 *   D = sqrt((0.75 * Q_scfh) / (P_psia * V_fps))
 *   V_actual = (0.75 * Q_scfh) / (P_psia * ID_actual^2)
 */
export function calculatePipeSizing(totalLoadM3Hr, constants, reqPressurePsig) {
  const {
    minOperatingPressurePsig,
    regulatorP1Psig,
    regulatorP2Psig,
    pPipeInPsia,
    p1Psia,
    p2Psia,
  } = resolvePressures(constants, reqPressurePsig);

  const maxVel = Math.max(5, Number(constants.limitingVelocity) || 60);
  const safetyMargin = Math.max(1, Number(constants.safetyMargin) || 1.3);

  const designFlowM3Hr = totalLoadM3Hr * safetyMargin;
  const designFlowScfh = designFlowM3Hr * M3_TO_SCF;

  const calcInletId =
    designFlowScfh > 0 ? Math.sqrt((0.75 * designFlowScfh) / (pPipeInPsia * maxVel)) : 1.0;
  const calcRegInletId =
    designFlowScfh > 0 ? Math.sqrt((0.75 * designFlowScfh) / (p1Psia * maxVel)) : 1.0;
  const calcOutletId =
    designFlowScfh > 0 ? Math.sqrt((0.75 * designFlowScfh) / (p2Psia * maxVel)) : 1.0;

  const inletPipe = selectSch40Pipe(calcInletId);
  const regInletPipe = selectSch40Pipe(calcRegInletId);
  const outletPipe = selectSch40Pipe(calcOutletId);

  const actualInletVelocity =
    designFlowScfh > 0
      ? (0.75 * designFlowScfh) / (pPipeInPsia * inletPipe.id * inletPipe.id)
      : 0;
  const actualRegInletVelocity =
    designFlowScfh > 0
      ? (0.75 * designFlowScfh) / (p1Psia * regInletPipe.id * regInletPipe.id)
      : 0;
  const actualOutletVelocity =
    designFlowScfh > 0
      ? (0.75 * designFlowScfh) / (p2Psia * outletPipe.id * outletPipe.id)
      : 0;

  // Outlet header velocity is displayed as the primary regulated velocity benchmark
  const displayVelocity = actualOutletVelocity;
  const velocityUtilizationPct = Math.min(150, (displayVelocity / maxVel) * 100);
  const velocityStatus =
    velocityUtilizationPct > 100
      ? 'critical'
      : velocityUtilizationPct > 85
      ? 'caution'
      : 'optimal';

  const sections = [
    {
      id: 'inlet-header',
      name: 'CMS Inlet Header',
      pressureLabel: `${minOperatingPressurePsig} psig (min)`,
      pressureTone: 'inlet',
      calculatedId: Number(calcInletId.toFixed(2)),
      selectedPipe: `${inletPipe.label} Sch-40`,
      nominalSize: inletPipe.nominal,
      actualId: inletPipe.id,
      actualVelocity: Number(actualInletVelocity.toFixed(1)),
    },
    {
      id: 'reg-inlet',
      name: 'Regulator Inlet',
      pressureLabel: `${regulatorP1Psig} psig (P1)`,
      pressureTone: 'inlet',
      calculatedId: Number(calcRegInletId.toFixed(2)),
      selectedPipe: `${regInletPipe.label} Sch-40`,
      nominalSize: regInletPipe.nominal,
      actualId: regInletPipe.id,
      actualVelocity: Number(actualRegInletVelocity.toFixed(1)),
    },
    {
      id: 'reg-outlet',
      name: 'Regulator Outlet Header',
      pressureLabel: `${regulatorP2Psig} psig (P2)`,
      pressureTone: 'regulated',
      calculatedId: Number(calcOutletId.toFixed(2)),
      selectedPipe: `${outletPipe.label} Sch-40`,
      nominalSize: outletPipe.nominal,
      actualId: outletPipe.id,
      actualVelocity: Number(actualOutletVelocity.toFixed(1)),
    },
  ];

  return {
    designFlowM3Hr: Number(designFlowM3Hr.toFixed(1)),
    designFlowScfh: Math.round(designFlowScfh),
    minOperatingPressurePsig,
    regulatorP1Psig,
    regulatorP2Psig,
    inletPipe,
    regInletPipe,
    outletPipe,
    calcInletId: Number(calcInletId.toFixed(2)),
    calcRegInletId: Number(calcRegInletId.toFixed(2)),
    calcOutletId: Number(calcOutletId.toFixed(2)),
    actualInletVelocity: Number(actualInletVelocity.toFixed(1)),
    actualRegInletVelocity: Number(actualRegInletVelocity.toFixed(1)),
    actualOutletVelocity: Number(actualOutletVelocity.toFixed(1)),
    displayVelocity: Number(displayVelocity.toFixed(1)),
    limitingVelocity: maxVel,
    velocityUtilizationPct: Number(velocityUtilizationPct.toFixed(1)),
    velocityStatus,
    kpiSummary: `${inletPipe.label} In / ${outletPipe.label} Out`,
    sections,
  };
}

/**
 * Universal gas sizing formula (Fisher Cg method):
 *   Q_scfh = sqrt(520 / (G * T)) * Cg * P1 * sin((3417 / C1) * sqrt(dP / P1))_deg
 * Strictly uses decoupled P1_psia and P2_psia.
 * Supports two C1 modes:
 *   - 'standard' (default): uses constants.valveC1 (default 35, Excel Sheet Standard)
 *   - 'table': evaluates each brand/size model using its exact C1 from REGULATOR_CATALOG
 */
export function calculateRegulatorSizing(
  totalLoadM3Hr,
  constants,
  reqPressurePsig,
  outletNominalSize,
  regulatorBrand = 'fisher_ezr',
  regulatorModelId = 'fisher_ezr'
) {
  const { regulatorP1Psig, regulatorP2Psig, p1Psia, p2Psia } = resolvePressures(
    constants,
    reqPressurePsig
  );

  const safetyMargin = Math.max(1, Number(constants.safetyMargin) || 1.3);
  const sg = Math.max(0.1, Number(constants.specificGravity) || 0.5817);
  const fixedC1 = Math.max(10, Number(constants.valveCoeffC1 ?? constants.valveC1) || 35);
  const c1Mode = constants.c1Mode === 'table' ? 'table' : 'fixed';
  const tempR = Math.max(400, Number(constants.gasTempRankine) || 520);

  const deltaP = Math.max(0.5, p1Psia - p2Psia);
  const dropRatio = deltaP / p1Psia;
  const gasCorrection = Math.sqrt(520 / (sg * tempR));
  const designFlowScfh = totalLoadM3Hr * safetyMargin * M3_TO_SCF;

  const evalCgForC1 = (c1Val) => {
    const rawDeg = (3417 / c1Val) * Math.sqrt(dropRatio);
    const degAngle = Math.min(90, rawDeg);
    const isCritical = dropRatio >= 0.55 || rawDeg >= 90;
    const sinTerm = isCritical ? 1.0 : Math.sin((degAngle * Math.PI) / 180);
    const denom = gasCorrection * p1Psia * Math.max(0.05, sinTerm);
    const requiredCg = designFlowScfh > 0 ? designFlowScfh / denom : 0;
    return { requiredCg, degAngle, isCritical, c1: c1Val };
  };

  const brand = getBrandById(constants.regulatorBrand || regulatorBrand);
  let solved;
  let chosenModel;

  if (c1Mode === 'table') {
    // Evaluate smallest-to-largest using each size's exact table C1
    for (const model of brand.models) {
      const candidate = evalCgForC1(model.c1);
      if (candidate.requiredCg <= model.maxCg) {
        solved = candidate;
        chosenModel = model;
        break;
      }
    }
    if (!chosenModel) {
      chosenModel = brand.models[brand.models.length - 1];
      solved = evalCgForC1(chosenModel.c1);
    }
  } else {
    solved = evalCgForC1(fixedC1);
    chosenModel =
      brand.models.find((m) => m.maxCg >= solved.requiredCg) ||
      brand.models[brand.models.length - 1];
  }

  const selectedRegulator = selectRegulatorBody(
    solved.requiredCg,
    brand.id,
    regulatorModelId,
    chosenModel
  );
  const isOversized = solved.requiredCg > chosenModel.maxCg;
  const regulatorLoadPct = Number(
    ((solved.requiredCg / Math.max(1, chosenModel.maxCg)) * 100).toFixed(1)
  );
  const loadStatus =
    regulatorLoadPct > 95 || isOversized
      ? 'red'
      : regulatorLoadPct >= 20 && regulatorLoadPct <= 80
      ? 'green'
      : 'amber';

  const sensingLineFactor = [4, 5, 7, 10].includes(Number(constants.sensingLineFactor))
    ? Number(constants.sensingLineFactor)
    : 10;
  const sensingLineInches = Math.round(sensingLineFactor * outletNominalSize);

  const effectiveC1 = Number(solved.c1.toFixed(1));

  return {
    brandId: brand.id,
    brandName: brand.name,
    selectedSizeInch: chosenModel.size,
    maxCg: chosenModel.maxCg,
    modelC1: chosenModel.c1,
    effectiveC1,
    regulatorLoadPct,
    loadStatus,
    isOversized,
    p1Psig: regulatorP1Psig,
    p2Psig: regulatorP2Psig,
    p1Psia: Number(p1Psia.toFixed(2)),
    p2Psia: Number(p2Psia.toFixed(2)),
    deltaP: Number(deltaP.toFixed(2)),
    dropRatio: Number(dropRatio.toFixed(3)),
    isCritical: solved.isCritical,
    flowRegime: solved.isCritical ? 'Critical Flow' : 'Sub-critical Flow',
    degAngle: Number(solved.degAngle.toFixed(2)),
    c1: effectiveC1,
    c1Mode,
    standardC1: fixedC1,
    fixedC1,
    tableC1: chosenModel.c1,
    requiredCg: Number(solved.requiredCg.toFixed(2)),
    selectedRegulator: {
      ...selectedRegulator,
      utilizationPct: regulatorLoadPct,
      loadStatus,
      isOversized,
    },
    brandModels: brand.models,
    sensingLineFactor,
    sensingLineInches,
    sensingLineLabel: `${sensingLineFactor}D = ${sensingLineInches} inch`,
    kpiSub: `Cg: ${solved.requiredCg.toFixed(2)} · ${solved.isCritical ? 'Critical Flow' : 'Sub-critical Flow'}`,
  };
}

/**
 * Per-run gas meter sizing calculation (supports 1..N runs).
 * Supports independent Meter Base Pressure, Meter Line Pressure (auto or custom/per-run),
 * and Pressure Factor override (auto | global-custom | run-custom).
 */
export function calculateMeterSizing(
  meterRuns = [],
  constants,
  reqPressurePsig,
  meterFamily = 'turbine',
  outletHeaderNominalSize = null
) {
  const basePsia = 14.73;

  const globalLinePsig = constants.isMeterLinePCustom
    ? Number(constants.meterLinePressurePsig)
    : Number(reqPressurePsig);
  const safeGlobalLinePsig = Number.isFinite(globalLinePsig) ? globalLinePsig : 15;
  const globalLinePsia = safeGlobalLinePsig + basePsia;
  const globalPressureFactor =
    constants.pressureFactorMode === 'custom' && Number(constants.customPressureFactor) > 0
      ? Number(constants.customPressureFactor)
      : globalLinePsia / basePsia;

  const loadFactorPct = Math.min(100, Math.max(20, Number(constants.maxMeterLoadFactor) || 80));
  const loadFactor = loadFactorPct / 100;

  const runs = meterRuns.map((run, idx) => {
    const stdFlow = Math.max(0, Number(run.flow) || 0);

    // Determine effective Line Pressure (PSIG -> PSIA) for this run
    const hasRunLineP =
      run.customLinePressurePsig !== null &&
      run.customLinePressurePsig !== undefined &&
      run.customLinePressurePsig !== '' &&
      Number.isFinite(Number(run.customLinePressurePsig));
    const effectiveLinePsig = hasRunLineP
      ? Number(run.customLinePressurePsig)
      : safeGlobalLinePsig;
    const linePressurePsia = effectiveLinePsig + basePsia;
    const linePSource = hasRunLineP
      ? 'run-custom'
      : constants.isMeterLinePCustom
      ? 'global-custom'
      : 'auto';

    // Determine effective Pressure Factor (PF)
    let pressureFactor;
    let pfSource = 'auto'; // 'auto' | 'global-custom' | 'run-custom'

    const hasRunPf =
      run.customPressureFactor !== null &&
      run.customPressureFactor !== undefined &&
      run.customPressureFactor !== '' &&
      Number(run.customPressureFactor) > 0;

    if (hasRunPf) {
      pressureFactor = Number(run.customPressureFactor);
      pfSource = 'run-custom';
    } else if (
      constants.pressureFactorMode === 'custom' &&
      Number(constants.customPressureFactor) > 0
    ) {
      pressureFactor = Number(constants.customPressureFactor);
      pfSource = 'global-custom';
    } else {
      pressureFactor = linePressurePsia / basePsia;
      pfSource = 'auto';
    }

    // Dependent meter equations (unchanged math, driven by flexible PF + per-run meterType + multi-size choice)
    const runMeterType =
      run.meterType === 'diaphragm' || run.meterType === 'rotary' || run.meterType === 'turbine'
        ? run.meterType
        : meterFamily || 'turbine';
    const equivalentLineFlow = stdFlow / pressureFactor;
    const recommendedCapacity = equivalentLineFlow / loadFactor;
    const preferredSize = run.selectedMeterPipeSize ?? run.selectedMeterSize ?? null;
    const selectedMeter = selectMeterForCapacity(
      recommendedCapacity,
      runMeterType,
      preferredSize
    );
    const selectedPipeSize = selectedMeter.nominalSize;
    const selectedSizeLabel = selectedMeter.sizeLabel || `${selectedPipeSize}"`;
    const availableSizes = selectedMeter.availableSizes || [selectedPipeSize];
    const availableSizeLabels = selectedMeter.availableSizeLabels || availableSizes.map((s) => `${s}"`);
    const headerMatchSize =
      outletHeaderNominalSize != null &&
      availableSizes.includes(Number(outletHeaderNominalSize))
        ? Number(outletHeaderNominalSize)
        : null;
    const isTurbine = runMeterType === 'turbine';
    const before3DInch = isTurbine ? Math.round(selectedMeter.straightBeforeD * selectedPipeSize) : 0;
    const after5DInch = isTurbine ? Math.round(selectedMeter.straightAfterD * selectedPipeSize) : 0;
    const meterLoadPct =
      selectedMeter.qMax > 0 ? (equivalentLineFlow / selectedMeter.qMax) * 100 : 0;
    const exceedsTypeCapacity = Boolean(selectedMeter.exceedsTypeCapacity);
    const isLowFlowForTurbine = isTurbine && recommendedCapacity > 0 && recommendedCapacity < 16;

    return {
      id: run.id || `run-${idx + 1}`,
      index: idx + 1,
      label: run.label || `Run ${idx + 1}`,
      meterType: runMeterType,
      stdFlowM3Hr: stdFlow,
      basePsia: Number(basePsia.toFixed(4)),
      effectiveLinePsig: Number(effectiveLinePsig.toFixed(2)),
      linePressurePsia: Number(linePressurePsia.toFixed(2)),
      linePSource,
      pressureFactor: Number(pressureFactor.toFixed(4)),
      pfSource,
      equivalentLineFlow: Number(equivalentLineFlow.toFixed(2)),
      recommendedCapacity: Number(recommendedCapacity.toFixed(2)),
      loadFactorPct,
      rating: selectedMeter.rating || selectedMeter.gSize,
      maxFlow: selectedMeter.maxFlow || selectedMeter.qMax,
      ansiClass: selectedMeter.ansiClass,
      availableSizes,
      availableSizeLabels,
      selectedPipeSize,
      selectedSizeLabel,
      headerMatchSize,
      before3DInch,
      after5DInch,
      isCustomSize: Boolean(selectedMeter.isCustomSize),
      exceedsTypeCapacity,
      isLowFlowForTurbine,
      selectedMeter,
      selectedMeterSize: selectedPipeSize,
      outletHeaderNominalSize,
      beforeInches: before3DInch,
      afterInches: after5DInch,
      meterLoadPct: Number(meterLoadPct.toFixed(1)),
      straightPipeSummary: isTurbine
        ? `Before ${selectedMeter.straightBeforeD}D: ${before3DInch}" · After ${selectedMeter.straightAfterD}D: ${after5DInch}"`
        : 'Not strictly required (PD Meter)',
    };
  });

  const kpiHeadline =
    runs.length === 0
      ? 'No Runs'
      : runs.length <= 2
      ? runs.map((r) => r.selectedMeter.shortLabel).join(' & ')
      : `${runs[0].selectedMeter.shortLabel} + ${runs.length - 1} more`;

  return {
    basePsia: Number(basePsia.toFixed(4)),
    meterLinePressurePsig: Number(safeGlobalLinePsig.toFixed(2)),
    isMeterLinePCustom: Boolean(constants.isMeterLinePCustom),
    pressureFactorMode: constants.pressureFactorMode === 'custom' ? 'custom' : 'auto',
    customPressureFactor: Number(constants.customPressureFactor) || Number((globalLinePsia / basePsia).toFixed(4)),
    linePressurePsia: Number(globalLinePsia.toFixed(2)),
    pressureFactor: Number(globalPressureFactor.toFixed(4)),
    loadFactorPct,
    meterFamily,
    runs,
    kpiHeadline,
    kpiSub: `${runs.length} ${runs.length === 1 ? 'Run' : 'Runs'} · ANSI 150# with EVC`,
  };
}

/**
 * Executes the complete CMS engineering design calculation pipeline.
 */
export function runFullCalculation({
  meterRuns,
  sourcePressure,
  reqPressure,
  constants,
  regulatorBrand = 'fisher_ezr',
  regulatorModelId = 'fisher_ezr',
  meterFamily = 'turbine',
}) {
  const { minOperatingPressurePsig, regulatorP1Psig, regulatorP2Psig } = resolvePressures(
    constants,
    reqPressure
  );

  const totalLoad = calculateTotalLoad(meterRuns);
  const cmsClass = lookupCmsClassification(totalLoad, sourcePressure, reqPressure);
  const pipeSizing = calculatePipeSizing(totalLoad, constants, reqPressure);
  const regulatorSizing = calculateRegulatorSizing(
    totalLoad,
    constants,
    reqPressure,
    pipeSizing.outletPipe.nominal,
    regulatorBrand,
    regulatorModelId
  );
  const meterSizing = calculateMeterSizing(
    meterRuns,
    constants,
    reqPressure,
    meterFamily,
    pipeSizing.outletPipe.nominal
  );

  const warnings = [];
  if (Number(reqPressure) >= minOperatingPressurePsig) {
    warnings.push('Required pressure is greater than or equal to minimum operating inlet pressure.');
  }
  if (regulatorP2Psig >= regulatorP1Psig) {
    warnings.push(
      `Regulator outlet pressure P2 (${regulatorP2Psig} psig) must be lower than regulator inlet pressure P1 (${regulatorP1Psig} psig).`
    );
  }
  if (pipeSizing.velocityUtilizationPct > 100) {
    warnings.push(
      `Gas velocity (${pipeSizing.displayVelocity} ft/s) exceeds limiting velocity (${pipeSizing.limitingVelocity} ft/s).`
    );
  }
  if (regulatorSizing.isOversized || !regulatorSizing.selectedRegulator.withinCapacity) {
    warnings.push(
      `Required Cg (${regulatorSizing.requiredCg}) exceeds max Cg (${regulatorSizing.maxCg.toLocaleString()}) of ${regulatorSizing.brandName}. Consider a larger brand/model (e.g., Mooney 10"/12") or parallel regulator runs.`
    );
  }

  const regulator = {
    brandId: regulatorSizing.brandId,
    brandName: regulatorSizing.brandName,
    selectedSizeInch: regulatorSizing.selectedSizeInch,
    maxCg: regulatorSizing.maxCg,
    modelC1: regulatorSizing.modelC1,
    effectiveC1: regulatorSizing.effectiveC1,
    c1Mode: regulatorSizing.c1Mode,
    regulatorLoadPct: regulatorSizing.regulatorLoadPct,
    loadStatus: regulatorSizing.loadStatus,
    isOversized: regulatorSizing.isOversized,
  };

  return {
    totalLoad,
    cmsClass,
    pipeSizing,
    regulatorSizing,
    regulator,
    meterSizing,
    warnings,
  };
}
