/**
 * Standard LP/MP Natural Gas Customer Metering Station (CMS) Classification Catalog
 * Covers AS-060 through F3-150 industrial & CNG station classes.
 */

export const PIPE_SCH40_TABLE = [
  { nominal: 1, label: '1"', id: 1.049, od: 1.315 },
  { nominal: 1.5, label: '1.5"', id: 1.610, od: 1.900 },
  { nominal: 2, label: '2"', id: 2.067, od: 2.375 },
  { nominal: 3, label: '3"', id: 3.068, od: 3.500 },
  { nominal: 4, label: '4"', id: 4.026, od: 4.500 },
  { nominal: 6, label: '6"', id: 6.065, od: 6.625 },
  { nominal: 8, label: '8"', id: 7.981, od: 8.625 },
  { nominal: 10, label: '10"', id: 10.020, od: 10.750 },
  { nominal: 12, label: '12"', id: 11.938, od: 12.750 },
];

export const CMS_CLASSES = [
  { code: 'AS', maxCapacity: 60, description: 'Small Commercial / Light Boiler' },
  { code: 'A', maxCapacity: 120, description: 'Small Industrial CMS' },
  { code: 'B', maxCapacity: 250, description: 'Light Industrial / Captive CMS' },
  { code: 'C', maxCapacity: 500, description: 'Standard Industrial CMS' },
  { code: 'D', maxCapacity: 800, description: 'Medium Industrial CMS' },
  { code: 'E', maxCapacity: 1200, description: 'Large Industrial CMS' },
  { code: 'F1', maxCapacity: 1750, description: 'CNG / Heavy Industrial CMS' },
  { code: 'F2', maxCapacity: 2500, description: 'High-Capacity Industrial / Power CMS' },
  { code: 'F3', maxCapacity: 4500, description: 'Major Complex / Bulk Metering CMS' },
];

export const PRESSURE_TIERS = [
  { maxPsig: 15, prefix: 'LP', suffix: '015', ansiClass: 'ANSI Class 150#', inletBar: 1 },
  { maxPsig: 65, prefix: 'MP', suffix: '060', ansiClass: 'ANSI Class 150#', inletBar: 4 },
  { maxPsig: 105, prefix: 'MP', suffix: '100', ansiClass: 'ANSI Class 150#', inletBar: 7 },
  { maxPsig: 160, prefix: 'MP', suffix: '150', ansiClass: 'ANSI Class 150#', inletBar: 10 },
  { maxPsig: 300, prefix: 'HP', suffix: '300', ansiClass: 'ANSI Class 300#', inletBar: 20 },
];

/**
 * Classifies a CMS station based on total flow load (m³/hr) and source/required pressures (psig).
 */
export function lookupCmsClassification(totalLoadM3Hr, sourcePsig, reqPsig) {
  const capClass =
    CMS_CLASSES.find((c) => totalLoadM3Hr <= c.maxCapacity) ||
    CMS_CLASSES[CMS_CLASSES.length - 1];

  const pressureTier =
    PRESSURE_TIERS.find((p) => sourcePsig <= p.maxPsig) ||
    PRESSURE_TIERS[PRESSURE_TIERS.length - 1];

  const inletBar = Math.max(0.5, Math.round((sourcePsig / 14.5038) * 2) / 2);
  const outletBar = Math.max(0.1, Math.round((reqPsig / 14.5038) * 10) / 10);
  const fmtBar = (v) => (Number.isInteger(v) ? `${v} bar` : `${v.toFixed(1)} bar`);

  return {
    code: `${pressureTier.prefix}/CMS/${capClass.code}-${pressureTier.suffix}`,
    prefix: pressureTier.prefix,
    capacityClass: capClass.code,
    pressureCode: pressureTier.suffix,
    maxCapacity: capClass.maxCapacity,
    description: capClass.description,
    ansiClass: pressureTier.ansiClass,
    pressureSummary: `${fmtBar(inletBar)} / ${fmtBar(outletBar)}`,
    subtitle: `Max Capacity: ${capClass.maxCapacity} m³/hr · ${fmtBar(inletBar)} / ${fmtBar(outletBar)}`,
  };
}

/**
 * Selects the smallest standard Schedule-40 pipe whose ID >= calculated ID.
 */
export function selectSch40Pipe(calculatedIdInches) {
  const match =
    PIPE_SCH40_TABLE.find((p) => p.id >= calculatedIdInches) ||
    PIPE_SCH40_TABLE[PIPE_SCH40_TABLE.length - 1];
  return match;
}

/**
 * Sample presets for quick evaluation in Calculation Studio & TopNavBar.
 */
export const SAMPLE_PRESETS = [
  {
    id: 'iqbal-cng',
    name: 'Iqbal & Sons CNG Complex',
    subtitle: 'MP/CMS/F1-060 · 1,422 m³/hr (CNG + Captive)',
    projectTitle: 'Iqbal & Sons CNG Complex',
    sourcePressure: 60,
    reqPressure: 15,
    meterRuns: [
      { id: 'run-1', label: 'CNG', flow: 1375, customLinePressurePsig: null, customPressureFactor: null },
      { id: 'run-2', label: 'Captive', flow: 47, customLinePressurePsig: null, customPressureFactor: null },
    ],
    constants: {
      minOperatingPressure: 40,
      minOperatingPressurePsig: 40,
      regulatorP1Psig: 40,
      isP1Custom: false,
      regulatorP2Psig: 15,
      isP2Custom: false,
      limitingVelocity: 60,
      safetyMargin: 1.3,
      specificGravity: 0.5817,
      valveC1: 35,
      maxMeterLoadFactor: 80,
      sensingLineFactor: 10,
      meterLinePressurePsig: 15,
      isMeterLinePCustom: false,
      pressureFactorMode: 'auto',
      customPressureFactor: 2.0183,
      basePressurePsia: 14.73,
      gasTempRankine: 520,
    },
  },
  {
    id: 'textile-mill',
    name: 'Apex Spinning & Textile Mill',
    subtitle: 'MP/CMS/E-060 · 920 m³/hr (Captive + Boiler + Dryer)',
    projectTitle: 'Apex Spinning & Textile Mill',
    sourcePressure: 60,
    reqPressure: 15,
    meterRuns: [
      { id: 'run-1', label: 'Captive Gen', flow: 620, customLinePressurePsig: null, customPressureFactor: null },
      { id: 'run-2', label: 'Steam Boiler', flow: 215, customLinePressurePsig: null, customPressureFactor: null },
      { id: 'run-3', label: 'Stenter Dryer', flow: 85, customLinePressurePsig: null, customPressureFactor: null },
    ],
    constants: {
      minOperatingPressure: 40,
      minOperatingPressurePsig: 40,
      regulatorP1Psig: 40,
      isP1Custom: false,
      regulatorP2Psig: 15,
      isP2Custom: false,
      limitingVelocity: 60,
      safetyMargin: 1.3,
      specificGravity: 0.5817,
      valveC1: 35,
      maxMeterLoadFactor: 80,
      sensingLineFactor: 10,
      meterLinePressurePsig: 15,
      isMeterLinePCustom: false,
      pressureFactorMode: 'auto',
      customPressureFactor: 2.0183,
      basePressurePsia: 14.73,
      gasTempRankine: 520,
    },
  },
  {
    id: 'ceramic-plant',
    name: 'Bengal Ceramics Kiln CMS',
    subtitle: 'MP/CMS/F2-100 · 2,150 m³/hr (Tunnel Kiln + Cogeneration)',
    projectTitle: 'Bengal Ceramics Kiln CMS',
    sourcePressure: 100,
    reqPressure: 20,
    meterRuns: [
      { id: 'run-1', label: 'Tunnel Kiln', flow: 1450, customLinePressurePsig: null, customPressureFactor: null },
      { id: 'run-2', label: 'Cogen Turbine', flow: 700, customLinePressurePsig: null, customPressureFactor: null },
    ],
    constants: {
      minOperatingPressure: 65,
      minOperatingPressurePsig: 65,
      regulatorP1Psig: 65,
      isP1Custom: false,
      regulatorP2Psig: 20,
      isP2Custom: false,
      limitingVelocity: 60,
      safetyMargin: 1.3,
      specificGravity: 0.5817,
      valveC1: 35,
      maxMeterLoadFactor: 80,
      sensingLineFactor: 10,
      meterLinePressurePsig: 20,
      isMeterLinePCustom: false,
      pressureFactorMode: 'auto',
      customPressureFactor: 2.3578,
      basePressurePsia: 14.73,
      gasTempRankine: 520,
    },
  },
];
