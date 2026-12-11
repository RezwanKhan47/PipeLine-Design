import { lookupCmsClassification, selectSch40Pipe } from '../catalogs/cmsCatalog.js';
import { selectMeterForCapacity } from '../catalogs/meterCatalog.js';
import { selectRegulatorBody } from '../catalogs/regulatorCatalog.js';

const M3_TO_SCF = 35.3147;

/**
 * Sums total flow rate (m³/hr) across all active meter runs.
 */
export function calculateTotalLoad(meterRuns = []) {
  return meterRuns.reduce((sum, run) => sum + Math.max(0, Number(run.flow) || 0), 0);
}

/**
 * Velocity-based pipe diameter calculation:
 *   D = sqrt((0.75 * Q_scfh) / (P_psia * V_fps))
 * Actual velocity:
 *   V_actual = (0.75 * Q_scfh) / (P_psia * ID_actual^2)
 */
export function calculatePipeSizing(totalLoadM3Hr, constants, reqPressurePsig) {
  const baseP = Number(constants.basePressurePsia) || 14.73;
  const minOpP = Math.max(1, Number(constants.minOperatingPressure) || 40);
  const maxVel = Math.max(5, Number(constants.limitingVelocity) || 60);
  const safetyMargin = Math.max(1, Number(constants.safetyMargin) || 1.3);
  const reqP = Math.max(0.5, Number(reqPressurePsig) || 15);

  const designFlowM3Hr = totalLoadM3Hr * safetyMargin;
  const designFlowScfh = designFlowM3Hr * M3_TO_SCF;

  const pInletAbs = minOpP + baseP;
  const pOutletAbs = reqP + baseP;

  const calcInletId =
    designFlowScfh > 0 ? Math.sqrt((0.75 * designFlowScfh) / (pInletAbs * maxVel)) : 1.0;
  const calcOutletId =
    designFlowScfh > 0 ? Math.sqrt((0.75 * designFlowScfh) / (pOutletAbs * maxVel)) : 1.0;

  const inletPipe = selectSch40Pipe(calcInletId);
  const outletPipe = selectSch40Pipe(calcOutletId);

  const actualInletVelocity =
    designFlowScfh > 0
      ? (0.75 * designFlowScfh) / (pInletAbs * inletPipe.id * inletPipe.id)
      : 0;
  const actualOutletVelocity =
    designFlowScfh > 0
      ? (0.75 * designFlowScfh) / (pOutletAbs * outletPipe.id * outletPipe.id)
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
      pressureLabel: `${minOpP} psig (min)`,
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
      pressureLabel: `${minOpP} psig (min)`,
      pressureTone: 'inlet',
      calculatedId: Number(calcInletId.toFixed(2)),
      selectedPipe: `${inletPipe.label} Sch-40`,
      nominalSize: inletPipe.nominal,
      actualId: inletPipe.id,
      actualVelocity: Number(actualInletVelocity.toFixed(1)),
    },
    {
      id: 'reg-outlet',
      name: 'Regulator Outlet Header',
      pressureLabel: `${reqP} psig`,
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
    inletPipe,
    outletPipe,
    calcInletId: Number(calcInletId.toFixed(2)),
    calcOutletId: Number(calcOutletId.toFixed(2)),
    actualInletVelocity: Number(actualInletVelocity.toFixed(1)),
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
 */
export function calculateRegulatorSizing(
  totalLoadM3Hr,
  constants,
  reqPressurePsig,
  outletNominalSize,
  regulatorBrand = 'fisher',
  regulatorModelId = 'fisher-ezr'
) {
  const baseP = Number(constants.basePressurePsia) || 14.73;
  const minOpP = Math.max(1, Number(constants.minOperatingPressure) || 40);
  const reqP = Math.max(0.5, Number(reqPressurePsig) || 15);
  const safetyMargin = Math.max(1, Number(constants.safetyMargin) || 1.3);
  const sg = Math.max(0.1, Number(constants.specificGravity) || 0.5817);
  const c1 = Math.max(10, Number(constants.valveC1) || 35);
  const tempR = Math.max(400, Number(constants.gasTempRankine) || 520);

  const p1 = minOpP + baseP;
  const p2 = reqP + baseP;
  const deltaP = Math.max(0.5, p1 - p2);
  const dropRatio = deltaP / p1;
  const isCritical = dropRatio >= 0.55;

  const degAngle = Math.min(90, (3417 / c1) * Math.sqrt(dropRatio));
  const sinTerm = isCritical ? 1.0 : Math.sin((degAngle * Math.PI) / 180);
  const gasCorrection = Math.sqrt(520 / (sg * tempR));

  const designFlowScfh = totalLoadM3Hr * safetyMargin * M3_TO_SCF;
  const denom = gasCorrection * p1 * Math.max(0.05, sinTerm);
  const requiredCg = designFlowScfh > 0 ? designFlowScfh / denom : 0;

  const selectedRegulator = selectRegulatorBody(requiredCg, regulatorBrand, regulatorModelId);
  const sensingLineInches = Math.round(10 * outletNominalSize);

  return {
    p1Psia: Number(p1.toFixed(2)),
    p2Psia: Number(p2.toFixed(2)),
    deltaP: Number(deltaP.toFixed(2)),
    dropRatio: Number(dropRatio.toFixed(3)),
    isCritical,
    flowRegime: isCritical ? 'Critical Flow' : 'Sub-critical Flow',
    degAngle: Number(degAngle.toFixed(2)),
    c1,
    requiredCg: Number(requiredCg.toFixed(2)),
    selectedRegulator,
    sensingLineInches,
    sensingLineLabel: `10D = ${sensingLineInches} inch`,
    kpiSub: `Cg: ${requiredCg.toFixed(2)} · ${isCritical ? 'Critical Flow' : 'Sub-critical Flow'}`,
  };
}

/**
 * Per-run gas meter sizing calculation (supports 1..N runs).
 */
export function calculateMeterSizing(meterRuns = [], constants, reqPressurePsig, meterFamily = 'turbine') {
  const baseP = Number(constants.basePressurePsia) || 14.73;
  const reqP = Math.max(0.5, Number(reqPressurePsig) || 15);
  const loadFactorPct = Math.min(100, Math.max(20, Number(constants.maxMeterLoadFactor) || 80));
  const loadFactor = loadFactorPct / 100;

  const linePressurePsia = reqP + baseP;
  const pressureFactor = linePressurePsia / baseP;

  const runs = meterRuns.map((run, idx) => {
    const stdFlow = Math.max(0, Number(run.flow) || 0);
    const equivalentLineFlow = stdFlow / pressureFactor;
    const recommendedCapacity = equivalentLineFlow / loadFactor;
    const selectedMeter = selectMeterForCapacity(recommendedCapacity, meterFamily);
    const beforeInches = Math.round(selectedMeter.straightBeforeD * selectedMeter.nominalSize);
    const afterInches = Math.round(selectedMeter.straightAfterD * selectedMeter.nominalSize);
    const meterLoadPct =
      selectedMeter.qMax > 0 ? (equivalentLineFlow / selectedMeter.qMax) * 100 : 0;

    return {
      id: run.id || `run-${idx + 1}`,
      index: idx + 1,
      label: run.label || `Run ${idx + 1}`,
      stdFlowM3Hr: stdFlow,
      linePressurePsia: Number(linePressurePsia.toFixed(2)),
      pressureFactor: Number(pressureFactor.toFixed(3)),
      equivalentLineFlow: Number(equivalentLineFlow.toFixed(2)),
      recommendedCapacity: Number(recommendedCapacity.toFixed(2)),
      loadFactorPct,
      selectedMeter,
      beforeInches,
      afterInches,
      meterLoadPct: Number(meterLoadPct.toFixed(1)),
      straightPipeSummary: `Before ${selectedMeter.straightBeforeD}D: ${beforeInches}" · After ${selectedMeter.straightAfterD}D: ${afterInches}"`,
    };
  });

  const kpiHeadline =
    runs.length === 0
      ? 'No Runs'
      : runs.length <= 2
      ? runs.map((r) => r.selectedMeter.shortLabel).join(' & ')
      : `${runs[0].selectedMeter.shortLabel} + ${runs.length - 1} more`;

  return {
    linePressurePsia: Number(linePressurePsia.toFixed(2)),
    pressureFactor: Number(pressureFactor.toFixed(3)),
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
  regulatorBrand = 'fisher',
  regulatorModelId = 'fisher-ezr',
  meterFamily = 'turbine',
}) {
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
  const meterSizing = calculateMeterSizing(meterRuns, constants, reqPressure, meterFamily);

  const warnings = [];
  if (Number(reqPressure) >= Number(constants.minOperatingPressure)) {
    warnings.push('Required pressure is greater than or equal to minimum operating inlet pressure.');
  }
  if (pipeSizing.velocityUtilizationPct > 100) {
    warnings.push(
      `Gas velocity (${pipeSizing.displayVelocity} ft/s) exceeds limiting velocity (${pipeSizing.limitingVelocity} ft/s).`
    );
  }
  if (!regulatorSizing.selectedRegulator.withinCapacity) {
    warnings.push(
      `Required Cg (${regulatorSizing.requiredCg}) exceeds max Cg of selected regulator series.`
    );
  }

  return {
    totalLoad,
    cmsClass,
    pipeSizing,
    regulatorSizing,
    meterSizing,
    warnings,
  };
}
