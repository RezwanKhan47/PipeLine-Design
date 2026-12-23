/**
 * Standard Gas Meter Lookup Catalog (per METER.xlsx — TURBINE METER sheet)
 * Supports multi-size Turbine Meters (G-250: 3"/4", G-400: 4"/6", G-1000: 6"/8"),
 * plus Rotary (RPD) and Diaphragm meter families.
 */

export const TURBINE_METER_CATALOG = [
  { rating: 'G-65',   maxFlow: 100,  sizes: [2],     ansiClass: '150#', evc: true },
  { rating: 'G-100',  maxFlow: 160,  sizes: [3],     ansiClass: '150#', evc: true },
  { rating: 'G-160',  maxFlow: 250,  sizes: [3],     ansiClass: '150#', evc: true },
  { rating: 'G-250',  maxFlow: 400,  sizes: [3, 4],  ansiClass: '150#', evc: true }, // Dual size
  { rating: 'G-400',  maxFlow: 650,  sizes: [4, 6],  ansiClass: '150#', evc: true }, // Dual size
  { rating: 'G-650',  maxFlow: 1000, sizes: [6],     ansiClass: '150#', evc: true },
  { rating: 'G-1000', maxFlow: 1600, sizes: [6, 8],  ansiClass: '150#', evc: true }, // Dual size
  { rating: 'G-1600', maxFlow: 2500, sizes: [8],     ansiClass: '150#', evc: true },
  { rating: 'G-2500', maxFlow: 4000, sizes: [10],    ansiClass: '150#', evc: true },
  { rating: 'G-4000', maxFlow: 6500, sizes: [12],    ansiClass: '150#', evc: true },
];

const TURBINE_QMIN_BY_RATING = {
  'G-65': 10,
  'G-100': 16,
  'G-160': 25,
  'G-250': 20,
  'G-400': 32,
  'G-650': 50,
  'G-1000': 80,
  'G-1600': 130,
  'G-2500': 200,
  'G-4000': 320,
};

export const METER_CATALOG = {
  turbine: TURBINE_METER_CATALOG.map((item) => ({
    gSize: item.rating,
    rating: item.rating,
    nominalSize: item.sizes[0],
    sizes: [...item.sizes],
    qMin: TURBINE_QMIN_BY_RATING[item.rating] ?? Math.round(item.maxFlow * 0.05),
    qMax: item.maxFlow,
    maxFlow: item.maxFlow,
    ansiClass: `ANSI ${item.ansiClass}`,
    ansiShort: item.ansiClass,
    evc: item.evc,
    straightBeforeD: 3,
    straightAfterD: 5,
  })),
  rotary: [
    { gSize: 'G-16', nominalSize: 1.5, sizes: [1.5], qMin: 0.5, qMax: 25, ansiClass: 'ANSI 150#', evc: true, straightBeforeD: 2, straightAfterD: 2 },
    { gSize: 'G-25', nominalSize: 1.5, sizes: [1.5], qMin: 0.8, qMax: 40, ansiClass: 'ANSI 150#', evc: true, straightBeforeD: 2, straightAfterD: 2 },
    { gSize: 'G-40', nominalSize: 2, sizes: [2], qMin: 1.3, qMax: 65, ansiClass: 'ANSI 150#', evc: true, straightBeforeD: 2, straightAfterD: 2 },
    { gSize: 'G-65', nominalSize: 2, sizes: [2], qMin: 2.0, qMax: 100, ansiClass: 'ANSI 150#', evc: true, straightBeforeD: 2, straightAfterD: 2 },
    { gSize: 'G-100', nominalSize: 3, sizes: [3], qMin: 3.2, qMax: 160, ansiClass: 'ANSI 150#', evc: true, straightBeforeD: 2, straightAfterD: 2 },
    { gSize: 'G-160', nominalSize: 3, sizes: [3], qMin: 5.0, qMax: 250, ansiClass: 'ANSI 150#', evc: true, straightBeforeD: 2, straightAfterD: 2 },
    { gSize: 'G-250', nominalSize: 4, sizes: [4], qMin: 8.0, qMax: 400, ansiClass: 'ANSI 150#', evc: true, straightBeforeD: 2, straightAfterD: 2 },
    { gSize: 'G-400', nominalSize: 4, sizes: [4], qMin: 13.0, qMax: 650, ansiClass: 'ANSI 150#', evc: true, straightBeforeD: 2, straightAfterD: 2 },
  ],
  diaphragm: [
    { gSize: 'G-4', nominalSize: 1, sizes: [1], qMin: 0.04, qMax: 6, ansiClass: 'NPT Threaded', evc: false, straightBeforeD: 0, straightAfterD: 0 },
    { gSize: 'G-6', nominalSize: 1, sizes: [1], qMin: 0.06, qMax: 10, ansiClass: 'NPT Threaded', evc: false, straightBeforeD: 0, straightAfterD: 0 },
    { gSize: 'G-10', nominalSize: 1.5, sizes: [1.5], qMin: 0.1, qMax: 16, ansiClass: 'NPT Threaded', evc: false, straightBeforeD: 0, straightAfterD: 0 },
    { gSize: 'G-16', nominalSize: 1.5, sizes: [1.5], qMin: 0.16, qMax: 25, ansiClass: 'ANSI 150#', evc: false, straightBeforeD: 0, straightAfterD: 0 },
    { gSize: 'G-25', nominalSize: 2, sizes: [2], qMin: 0.25, qMax: 40, ansiClass: 'ANSI 150#', evc: false, straightBeforeD: 0, straightAfterD: 0 },
    { gSize: 'G-40', nominalSize: 2, sizes: [2], qMin: 0.4, qMax: 65, ansiClass: 'ANSI 150#', evc: false, straightBeforeD: 0, straightAfterD: 0 },
    { gSize: 'G-65', nominalSize: 3, sizes: [3], qMin: 0.65, qMax: 100, ansiClass: 'ANSI 150#', evc: false, straightBeforeD: 0, straightAfterD: 0 },
    { gSize: 'G-100', nominalSize: 3, sizes: [3], qMin: 1.0, qMax: 160, ansiClass: 'ANSI 150#', evc: false, straightBeforeD: 0, straightAfterD: 0 },
  ],
};

export const METER_FAMILY_LABELS = {
  turbine: 'Turbine Meter',
  rotary: 'Rotary (RPD) Meter',
  diaphragm: 'Diaphragm Meter',
};

/**
 * Selects the smallest meter in the requested family whose qMax >= requiredCapacityM3Hr,
 * honoring `preferredSizeInch` whenever that pipe diameter is valid for the matched G-rating.
 */
export function selectMeterForCapacity(
  requiredCapacityM3Hr,
  family = 'turbine',
  preferredSizeInch = null
) {
  const list = METER_CATALOG[family] || METER_CATALOG.turbine;
  const matched =
    list.find((m) => m.qMax >= requiredCapacityM3Hr) || list[list.length - 1];

  const availableSizes =
    Array.isArray(matched.sizes) && matched.sizes.length > 0
      ? matched.sizes
      : [matched.nominalSize];

  const requestedNum =
    preferredSizeInch !== null && preferredSizeInch !== undefined && preferredSizeInch !== ''
      ? Number(preferredSizeInch)
      : null;

  const isValidPreferred =
    requestedNum !== null && availableSizes.includes(requestedNum);
  const chosenSize = isValidPreferred ? requestedNum : availableSizes[0];

  return {
    ...matched,
    nominalSize: chosenSize,
    availableSizes,
    hasMultipleSizes: availableSizes.length > 1,
    isCustomSize: isValidPreferred && chosenSize !== availableSizes[0],
    family,
    familyLabel: METER_FAMILY_LABELS[family] || 'Turbine Meter',
    displayLabel: `${chosenSize}" ${matched.gSize} (${matched.ansiClass})`,
    shortLabel: `${chosenSize}" ${matched.gSize}`,
  };
}
