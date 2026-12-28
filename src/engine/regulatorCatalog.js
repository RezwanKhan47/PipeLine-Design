/**
 * Official Standard Regulator Cg & C1 Reference Table
 * Source: Fisher Controls (2005) and Richard J. Mooney (1999)
 *
 * Supports Fisher EZR, Tartarini FL, and Mooney with verified Max Cg and C1 values.
 */

export const REGULATOR_CATALOG = {
  fisher_ezr: {
    id: 'fisher_ezr',
    name: 'Fisher EZR',
    series: 'Fisher EZR (Pilot Operated)',
    source: 'Fisher Controls (2005)',
    models: [
      { size: 1, maxCg: 509, c1: 32.5 },
      { size: 2, maxCg: 2030, c1: 36.1 },
      { size: 3, maxCg: 3830, c1: 37.2 },
      { size: 4, maxCg: 6000, c1: 37.9 },
      { size: 6, maxCg: 12360, c1: 35.5 },
      { size: 8, maxCg: 20700, c1: 38.8 },
    ],
  },
  tartarini_fl: {
    id: 'tartarini_fl',
    name: 'Tartarini FL',
    series: 'Tartarini FL (Pilot Operated)',
    source: 'Fisher / Tartarini Standard',
    models: [
      { size: 1, maxCg: 550, c1: 29.0 },
      { size: 2, maxCg: 2300, c1: 27.0 },
      { size: 3, maxCg: 5200, c1: 29.0 },
      { size: 4, maxCg: 8300, c1: 27.0 },
      { size: 6, maxCg: 17500, c1: 28.0 },
      { size: 8, maxCg: 30600, c1: 30.0 },
    ],
  },
  mooney: {
    id: 'mooney',
    name: 'Mooney',
    series: 'Mooney Flowgrid (Pilot Operated)',
    source: 'Richard J. Mooney (1999)',
    models: [
      { size: 1, maxCg: 450, c1: 34.0 },
      { size: 2, maxCg: 1600, c1: 35.0 },
      { size: 3, maxCg: 3450, c1: 36.0 },
      { size: 4, maxCg: 6500, c1: 38.0 },
      { size: 6, maxCg: 12500, c1: 40.0 },
      { size: 8, maxCg: 20200, c1: 38.0 },
      { size: 10, maxCg: 22000, c1: 40.0 },
      { size: 12, maxCg: 40400, c1: 38.0 },
    ],
  },
};

export const REGULATOR_BRANDS = Object.values(REGULATOR_CATALOG);

const LEGACY_BRAND_MAP = {
  fisher: 'fisher_ezr',
  'fisher-ezr': 'fisher_ezr',
  fisher_ezr: 'fisher_ezr',
  tartarini: 'tartarini_fl',
  'tartarini-fl': 'tartarini_fl',
  tartarini_fl: 'tartarini_fl',
  mooney: 'mooney',
};

export function normalizeRegulatorBrandId(brandId) {
  if (!brandId) return 'fisher_ezr';
  const key = String(brandId).toLowerCase().trim();
  return LEGACY_BRAND_MAP[key] || 'fisher_ezr';
}

export function getBrandById(brandId) {
  const id = normalizeRegulatorBrandId(brandId);
  return REGULATOR_CATALOG[id] || REGULATOR_CATALOG.fisher_ezr;
}

export function getModelById(brandId) {
  const brand = getBrandById(brandId);
  return {
    id: brand.id,
    series: brand.series,
    defaultC1: 35,
    models: brand.models,
  };
}

export function getSsvSizeForRegulator(nominalSize) {
  const sz = Number(nominalSize) || 2;
  if (sz <= 1) return 2;
  if (sz <= 2) return 3;
  if (sz <= 3) return 4;
  return sz;
}

/**
 * Selects the smallest regulator body in the specified brand whose maxCg >= requiredCg.
 * Supports pre-computed Cg (Standard C1 = 35 mode) OR exact per-size Table C1 evaluation.
 */
export function selectRegulatorBody(
  requiredCg,
  brandId = 'fisher_ezr',
  _modelId = null,
  explicitModel = null
) {
  const brand = getBrandById(brandId);
  const chosen =
    explicitModel ||
    brand.models.find((m) => m.maxCg >= requiredCg) ||
    brand.models[brand.models.length - 1];

  const utilizationPct = chosen.maxCg > 0 ? (requiredCg / chosen.maxCg) * 100 : 100;
  const ansiClass = '150#';

  return {
    brandId: brand.id,
    brandName: brand.name,
    modelId: brand.id,
    series: brand.series,
    source: brand.source,
    nominalSize: chosen.size,
    ssvSize: getSsvSizeForRegulator(chosen.size),
    ansiClass,
    ratedCg: chosen.maxCg,
    maxCg: chosen.maxCg,
    tableC1: chosen.c1,
    utilizationPct: Number(utilizationPct.toFixed(1)),
    withinCapacity: requiredCg <= chosen.maxCg,
    displayName: `${chosen.size}" ${brand.name} (${ansiClass})`,
    shortKpi: `${chosen.size}" ${brand.name}`,
  };
}
