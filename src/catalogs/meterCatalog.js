/**
 * Standard Gas Meter Lookup Catalog (per METER.xlsx)
 * Supports all 3 gas meter technologies:
 * - Turbine Meters (multi-size G-250: 3"/4", G-400: 4"/6", G-1000: 6"/8")
 * - Diaphragm Meters (G-1.6 to G-65)
 * - Rotary (RPD) Meters (G-10 to G-65)
 */

export function parseMeterSizeInches(sizeVal) {
  if (typeof sizeVal === 'number' && Number.isFinite(sizeVal)) return sizeVal;
  const s = String(sizeVal || '').replace(/"/g, '').trim();
  if (s === '3/4') return 0.75;
  if (s === '1/2') return 0.5;
  if (s === '1-1/2' || s === '1.5') return 1.5;
  const parsed = parseFloat(s);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 2;
}

export function formatMeterSizeLabel(sizeVal) {
  if (typeof sizeVal === 'string' && sizeVal.includes('"')) return sizeVal.trim();
  const n = parseMeterSizeInches(sizeVal);
  if (Math.abs(n - 0.75) < 0.01) return '3/4"';
  if (Math.abs(n - 0.5) < 0.01) return '1/2"';
  return `${n}"`;
}

export const METER_CATALOGS = {
  turbine: [
    { rating: 'G-65',   maxFlow: 100,  sizes: ['2"'],        ansiClass: '150#', evc: true },
    { rating: 'G-100',  maxFlow: 160,  sizes: ['3"'],        ansiClass: '150#', evc: true },
    { rating: 'G-160',  maxFlow: 250,  sizes: ['3"'],        ansiClass: '150#', evc: true },
    { rating: 'G-250',  maxFlow: 400,  sizes: ['3"', '4"'],  ansiClass: '150#', evc: true },
    { rating: 'G-400',  maxFlow: 650,  sizes: ['4"', '6"'],  ansiClass: '150#', evc: true },
    { rating: 'G-650',  maxFlow: 1000, sizes: ['6"'],        ansiClass: '150#', evc: true },
    { rating: 'G-1000', maxFlow: 1600, sizes: ['6"', '8"'],  ansiClass: '150#', evc: true },
    { rating: 'G-1600', maxFlow: 2500, sizes: ['8"'],        ansiClass: '150#', evc: true },
    { rating: 'G-2500', maxFlow: 4000, sizes: ['10"'],       ansiClass: '150#', evc: true },
    { rating: 'G-4000', maxFlow: 6500, sizes: ['12"'],       ansiClass: '150#', evc: true },
  ],
  diaphragm: [
    { rating: 'G-1.6',  maxFlow: 2.5,  sizes: ['3/4"'], ansiClass: '150#', evc: false },
    { rating: 'G-2.5',  maxFlow: 4.0,  sizes: ['3/4"'], ansiClass: '150#', evc: false },
    { rating: 'G-4',    maxFlow: 6.0,  sizes: ['3/4"'], ansiClass: '150#', evc: false },
    { rating: 'G-6',    maxFlow: 10,   sizes: ['1"'],   ansiClass: '150#', evc: false },
    { rating: 'G-10',   maxFlow: 16,   sizes: ['1"'],   ansiClass: '150#', evc: false },
    { rating: 'G-16',   maxFlow: 25,   sizes: ['1"'],   ansiClass: '150#', evc: false },
    { rating: 'G-25',   maxFlow: 40,   sizes: ['2"'],   ansiClass: '150#', evc: false },
    { rating: 'G-40',   maxFlow: 65,   sizes: ['2"'],   ansiClass: '150#', evc: false },
    { rating: 'G-65',   maxFlow: 100,  sizes: ['2"'],   ansiClass: '150#', evc: false },
  ],
  rotary: [
    { rating: 'G-10',   maxFlow: 16,   sizes: ['3/4"'], ansiClass: '150#', evc: false },
    { rating: 'G-16',   maxFlow: 25,   sizes: ['3/4"'], ansiClass: '150#', evc: false },
    { rating: 'G-25',   maxFlow: 40,   sizes: ['3/4"'], ansiClass: '150#', evc: false },
    { rating: 'G-40',   maxFlow: 65,   sizes: ['2"'],   ansiClass: '150#', evc: false },
    { rating: 'G-65',   maxFlow: 100,  sizes: ['2"'],   ansiClass: '150#', evc: false },
  ],
};

export const TURBINE_METER_CATALOG = METER_CATALOGS.turbine.map((item) => ({
  ...item,
  sizes: item.sizes.map(parseMeterSizeInches),
  sizeLabels: [...item.sizes],
}));

export const DIAPHRAGM_METER_CATALOG = METER_CATALOGS.diaphragm.map((item) => ({
  ...item,
  sizes: item.sizes.map(parseMeterSizeInches),
  sizeLabels: [...item.sizes],
}));

export const ROTARY_METER_CATALOG = METER_CATALOGS.rotary.map((item) => ({
  ...item,
  sizes: item.sizes.map(parseMeterSizeInches),
  sizeLabels: [...item.sizes],
}));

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

function enrichCatalogList(list, family) {
  return list.map((item) => {
    const numericSizes = item.sizes.map(parseMeterSizeInches);
    const sizeLabels = [...item.sizes];
    return {
      gSize: item.rating,
      rating: item.rating,
      nominalSize: numericSizes[0],
      sizeLabel: sizeLabels[0],
      sizes: numericSizes,
      sizeLabels,
      qMin:
        family === 'turbine'
          ? TURBINE_QMIN_BY_RATING[item.rating] ?? Math.round(item.maxFlow * 0.05)
          : Number((item.maxFlow * (family === 'diaphragm' ? 0.01 : 0.02)).toFixed(2)),
      qMax: item.maxFlow,
      maxFlow: item.maxFlow,
      ansiClass: `ANSI ${item.ansiClass}`,
      ansiShort: item.ansiClass,
      evc: item.evc,
      straightBeforeD: family === 'turbine' ? 3 : 0,
      straightAfterD: family === 'turbine' ? 5 : 0,
    };
  });
}

export const METER_CATALOG = {
  turbine: enrichCatalogList(METER_CATALOGS.turbine, 'turbine'),
  diaphragm: enrichCatalogList(METER_CATALOGS.diaphragm, 'diaphragm'),
  rotary: enrichCatalogList(METER_CATALOGS.rotary, 'rotary'),
};

export const METER_FAMILY_LABELS = {
  turbine: 'Turbine Meter',
  diaphragm: 'Diaphragm Meter',
  rotary: 'Rotary Meter',
};

export const METER_TYPE_OPTIONS = [
  { id: 'turbine', label: 'Turbine', fullLabel: 'Turbine Meter' },
  { id: 'diaphragm', label: 'Diaphragm', fullLabel: 'Diaphragm Meter' },
  { id: 'rotary', label: 'Rotary', fullLabel: 'Rotary Meter' },
];

export function normalizeMeterType(type) {
  if (type === 'diaphragm' || type === 'rotary' || type === 'turbine') return type;
  return 'turbine';
}

/**
 * Selects the smallest meter in the requested family whose qMax >= requiredCapacityM3Hr,
 * honoring `preferredSizeInch` whenever that pipe diameter is valid for the matched G-rating.
 */
export function selectMeterForCapacity(
  requiredCapacityM3Hr,
  family = 'turbine',
  preferredSizeInch = null
) {
  const safeFamily = normalizeMeterType(family);
  const list = METER_CATALOG[safeFamily] || METER_CATALOG.turbine;
  const exactMatch = list.find((m) => m.qMax >= requiredCapacityM3Hr);
  const matched = exactMatch || list[list.length - 1];
  const exceedsTypeCapacity = !exactMatch && requiredCapacityM3Hr > matched.qMax;

  const availableSizes =
    Array.isArray(matched.sizes) && matched.sizes.length > 0
      ? matched.sizes
      : [matched.nominalSize];
  const availableSizeLabels = availableSizes.map(formatMeterSizeLabel);

  const requestedNum =
    preferredSizeInch !== null && preferredSizeInch !== undefined && preferredSizeInch !== ''
      ? parseMeterSizeInches(preferredSizeInch)
      : null;

  const isValidPreferred =
    requestedNum !== null && availableSizes.includes(requestedNum);
  const chosenSize = isValidPreferred ? requestedNum : availableSizes[0];
  const chosenSizeLabel = formatMeterSizeLabel(chosenSize);
  const familyLabel = METER_FAMILY_LABELS[safeFamily] || 'Turbine Meter';

  const displayLabel =
    safeFamily === 'turbine'
      ? `${chosenSizeLabel} ${matched.gSize} Turbine Meter (${matched.ansiClass})`
      : `${chosenSizeLabel} ${matched.gSize} ${familyLabel}`;

  return {
    ...matched,
    nominalSize: chosenSize,
    sizeLabel: chosenSizeLabel,
    availableSizes,
    availableSizeLabels,
    hasMultipleSizes: availableSizes.length > 1,
    isCustomSize: isValidPreferred && chosenSize !== availableSizes[0],
    exceedsTypeCapacity,
    family: safeFamily,
    meterType: safeFamily,
    familyLabel,
    displayLabel,
    shortLabel: `${chosenSizeLabel} ${matched.gSize}`,
  };
}
