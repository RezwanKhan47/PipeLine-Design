/**
 * Re-export of the Official Standard Regulator Cg & C1 Reference Table
 * (`src/engine/regulatorCatalog.js` — Fisher EZR / Tartarini FL / Mooney).
 */
export {
  REGULATOR_CATALOG,
  REGULATOR_BRANDS,
  normalizeRegulatorBrandId,
  getBrandById,
  getModelById,
  getSsvSizeForRegulator,
  selectRegulatorBody,
} from '../engine/regulatorCatalog.js';
