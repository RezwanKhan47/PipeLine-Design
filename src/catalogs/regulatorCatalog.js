/**
 * Extensible / Pluggable Pilot Pressure Regulator Registry
 * Default: Emerson Fisher (standard for natural gas CMS tenders),
 * with Pietro Fiorentini and RMG / Honeywell ready for tender comparison.
 */

export const REGULATOR_BRANDS = [
  {
    id: 'fisher',
    name: 'Emerson Fisher',
    models: [
      {
        id: 'fisher-ezr',
        series: 'Type EZR (Pilot Operated)',
        defaultC1: 35,
        sizes: [
          { nominalSize: 1, maxCg: 620, ssvSize: 2, ansiClass: '150#' },
          { nominalSize: 2, maxCg: 1850, ssvSize: 3, ansiClass: '150#' },
          { nominalSize: 3, maxCg: 4100, ssvSize: 4, ansiClass: '150#' },
          { nominalSize: 4, maxCg: 7200, ssvSize: 4, ansiClass: '150#' },
          { nominalSize: 6, maxCg: 14800, ssvSize: 6, ansiClass: '150#' },
        ],
      },
      {
        id: 'fisher-1098-egr',
        series: 'Type 1098-EGR (Pilot Operated)',
        defaultC1: 35,
        sizes: [
          { nominalSize: 1, maxCg: 600, ssvSize: 2, ansiClass: '150#' },
          { nominalSize: 2, maxCg: 2280, ssvSize: 3, ansiClass: '150#' },
          { nominalSize: 3, maxCg: 4630, ssvSize: 4, ansiClass: '150#' },
          { nominalSize: 4, maxCg: 7320, ssvSize: 4, ansiClass: '150#' },
          { nominalSize: 6, maxCg: 12900, ssvSize: 6, ansiClass: '150#' },
        ],
      },
      {
        id: 'fisher-99',
        series: 'Type 99 (Pilot Operated)',
        defaultC1: 34,
        sizes: [
          { nominalSize: 2, maxCg: 1620, ssvSize: 3, ansiClass: '150#' },
        ],
      },
    ],
  },
  {
    id: 'fiorentini',
    name: 'Pietro Fiorentini',
    models: [
      {
        id: 'pf-aperflux-851',
        series: 'Aperflux 851 (Pilot + Built-in SSV)',
        defaultC1: 35,
        sizes: [
          { nominalSize: 1, maxCg: 740, ssvSize: 2, ansiClass: '150#' },
          { nominalSize: 2, maxCg: 2150, ssvSize: 3, ansiClass: '150#' },
          { nominalSize: 3, maxCg: 4700, ssvSize: 4, ansiClass: '150#' },
          { nominalSize: 4, maxCg: 8100, ssvSize: 4, ansiClass: '150#' },
          { nominalSize: 6, maxCg: 16500, ssvSize: 6, ansiClass: '150#' },
        ],
      },
      {
        id: 'pf-norval',
        series: 'Norval (Direct / Balanced)',
        defaultC1: 33,
        sizes: [
          { nominalSize: 1, maxCg: 520, ssvSize: 2, ansiClass: '150#' },
          { nominalSize: 2, maxCg: 1650, ssvSize: 3, ansiClass: '150#' },
          { nominalSize: 3, maxCg: 3600, ssvSize: 4, ansiClass: '150#' },
        ],
      },
    ],
  },
  {
    id: 'rmg',
    name: 'Honeywell RMG',
    models: [
      {
        id: 'rmg-402',
        series: 'RMG 402 (Pilot + K10a SSV)',
        defaultC1: 36,
        sizes: [
          { nominalSize: 1, maxCg: 680, ssvSize: 2, ansiClass: '150#' },
          { nominalSize: 2, maxCg: 2300, ssvSize: 3, ansiClass: '150#' },
          { nominalSize: 3, maxCg: 4900, ssvSize: 4, ansiClass: '150#' },
          { nominalSize: 4, maxCg: 8400, ssvSize: 4, ansiClass: '150#' },
        ],
      },
    ],
  },
];

export function getBrandById(brandId) {
  return REGULATOR_BRANDS.find((b) => b.id === brandId) || REGULATOR_BRANDS[0];
}

export function getModelById(brandId, modelId) {
  const brand = getBrandById(brandId);
  return brand.models.find((m) => m.id === modelId) || brand.models[0];
}

/**
 * Selects the smallest body size in the selected brand/model whose maxCg >= requiredCg.
 */
export function selectRegulatorBody(requiredCg, brandId = 'fisher', modelId = 'fisher-ezr') {
  const brand = getBrandById(brandId);
  const model = getModelById(brandId, modelId);

  const chosen =
    model.sizes.find((s) => s.maxCg >= requiredCg) ||
    model.sizes[model.sizes.length - 1];

  const utilizationPct = chosen.maxCg > 0 ? (requiredCg / chosen.maxCg) * 100 : 100;

  return {
    brandId: brand.id,
    brandName: brand.name,
    modelId: model.id,
    series: model.series,
    nominalSize: chosen.nominalSize,
    ssvSize: chosen.ssvSize,
    ansiClass: chosen.ansiClass,
    ratedCg: chosen.maxCg,
    utilizationPct: Number(utilizationPct.toFixed(1)),
    withinCapacity: requiredCg <= chosen.maxCg,
    displayName: `${chosen.nominalSize}" ${chosen.ansiClass} Pilot Regulator`,
    shortKpi: `${chosen.nominalSize}" Pilot + SSV`,
  };
}
