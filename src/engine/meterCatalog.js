/**
 * Re-export of the exact METER.xlsx 3-type Gas Meter catalog (Turbine, Diaphragm, Rotary)
 * for clean access from `src/engine/meterCatalog.js`.
 */
export {
  METER_CATALOGS,
  TURBINE_METER_CATALOG,
  DIAPHRAGM_METER_CATALOG,
  ROTARY_METER_CATALOG,
  METER_CATALOG,
  METER_FAMILY_LABELS,
  METER_TYPE_OPTIONS,
  normalizeMeterType,
  parseMeterSizeInches,
  formatMeterSizeLabel,
  selectMeterForCapacity,
} from '../catalogs/meterCatalog.js';
