/**
 * Standard Gas Meter Lookup Catalog
 * Supports Turbine (default for industrial CMS), Rotary (RPD), and Diaphragm meters.
 */

export const METER_CATALOG = {
  turbine: [
    { gSize: 'G-65', nominalSize: 2, qMin: 10, qMax: 100, ansiClass: 'ANSI 150#', straightBeforeD: 3, straightAfterD: 5 },
    { gSize: 'G-100', nominalSize: 3, qMin: 16, qMax: 160, ansiClass: 'ANSI 150#', straightBeforeD: 3, straightAfterD: 5 },
    { gSize: 'G-160', nominalSize: 3, qMin: 25, qMax: 250, ansiClass: 'ANSI 150#', straightBeforeD: 3, straightAfterD: 5 },
    { gSize: 'G-250', nominalSize: 4, qMin: 20, qMax: 400, ansiClass: 'ANSI 150#', straightBeforeD: 3, straightAfterD: 5 },
    { gSize: 'G-400', nominalSize: 4, qMin: 32, qMax: 650, ansiClass: 'ANSI 150#', straightBeforeD: 3, straightAfterD: 5 },
    { gSize: 'G-650', nominalSize: 6, qMin: 50, qMax: 1000, ansiClass: 'ANSI 150#', straightBeforeD: 3, straightAfterD: 5 },
    { gSize: 'G-1000', nominalSize: 6, qMin: 80, qMax: 1600, ansiClass: 'ANSI 150#', straightBeforeD: 3, straightAfterD: 5 },
    { gSize: 'G-1600', nominalSize: 8, qMin: 130, qMax: 2500, ansiClass: 'ANSI 150#', straightBeforeD: 3, straightAfterD: 5 },
    { gSize: 'G-2500', nominalSize: 10, qMin: 200, qMax: 4000, ansiClass: 'ANSI 150#', straightBeforeD: 3, straightAfterD: 5 },
    { gSize: 'G-4000', nominalSize: 12, qMin: 320, qMax: 6500, ansiClass: 'ANSI 150#', straightBeforeD: 3, straightAfterD: 5 },
  ],
  rotary: [
    { gSize: 'G-16', nominalSize: 1.5, qMin: 0.5, qMax: 25, ansiClass: 'ANSI 150#', straightBeforeD: 2, straightAfterD: 2 },
    { gSize: 'G-25', nominalSize: 1.5, qMin: 0.8, qMax: 40, ansiClass: 'ANSI 150#', straightBeforeD: 2, straightAfterD: 2 },
    { gSize: 'G-40', nominalSize: 2, qMin: 1.3, qMax: 65, ansiClass: 'ANSI 150#', straightBeforeD: 2, straightAfterD: 2 },
    { gSize: 'G-65', nominalSize: 2, qMin: 2.0, qMax: 100, ansiClass: 'ANSI 150#', straightBeforeD: 2, straightAfterD: 2 },
    { gSize: 'G-100', nominalSize: 3, qMin: 3.2, qMax: 160, ansiClass: 'ANSI 150#', straightBeforeD: 2, straightAfterD: 2 },
    { gSize: 'G-160', nominalSize: 3, qMin: 5.0, qMax: 250, ansiClass: 'ANSI 150#', straightBeforeD: 2, straightAfterD: 2 },
    { gSize: 'G-250', nominalSize: 4, qMin: 8.0, qMax: 400, ansiClass: 'ANSI 150#', straightBeforeD: 2, straightAfterD: 2 },
    { gSize: 'G-400', nominalSize: 4, qMin: 13.0, qMax: 650, ansiClass: 'ANSI 150#', straightBeforeD: 2, straightAfterD: 2 },
  ],
  diaphragm: [
    { gSize: 'G-4', nominalSize: 1, qMin: 0.04, qMax: 6, ansiClass: 'NPT Threaded', straightBeforeD: 0, straightAfterD: 0 },
    { gSize: 'G-6', nominalSize: 1, qMin: 0.06, qMax: 10, ansiClass: 'NPT Threaded', straightBeforeD: 0, straightAfterD: 0 },
    { gSize: 'G-10', nominalSize: 1.5, qMin: 0.1, qMax: 16, ansiClass: 'NPT Threaded', straightBeforeD: 0, straightAfterD: 0 },
    { gSize: 'G-16', nominalSize: 1.5, qMin: 0.16, qMax: 25, ansiClass: 'ANSI 150#', straightBeforeD: 0, straightAfterD: 0 },
    { gSize: 'G-25', nominalSize: 2, qMin: 0.25, qMax: 40, ansiClass: 'ANSI 150#', straightBeforeD: 0, straightAfterD: 0 },
    { gSize: 'G-40', nominalSize: 2, qMin: 0.4, qMax: 65, ansiClass: 'ANSI 150#', straightBeforeD: 0, straightAfterD: 0 },
    { gSize: 'G-65', nominalSize: 3, qMin: 0.65, qMax: 100, ansiClass: 'ANSI 150#', straightBeforeD: 0, straightAfterD: 0 },
    { gSize: 'G-100', nominalSize: 3, qMin: 1.0, qMax: 160, ansiClass: 'ANSI 150#', straightBeforeD: 0, straightAfterD: 0 },
  ],
};

export const METER_FAMILY_LABELS = {
  turbine: 'Turbine Meter',
  rotary: 'Rotary (RPD) Meter',
  diaphragm: 'Diaphragm Meter',
};

/**
 * Selects the smallest meter in the requested family whose qMax >= requiredCapacityM3Hr.
 */
export function selectMeterForCapacity(requiredCapacityM3Hr, family = 'turbine') {
  const list = METER_CATALOG[family] || METER_CATALOG.turbine;
  const selected =
    list.find((m) => m.qMax >= requiredCapacityM3Hr) || list[list.length - 1];
  return {
    ...selected,
    family,
    familyLabel: METER_FAMILY_LABELS[family] || 'Turbine Meter',
    displayLabel: `${selected.nominalSize}" ${selected.gSize} (${selected.ansiClass})`,
    shortLabel: `${selected.nominalSize}" ${selected.gSize}`,
  };
}
