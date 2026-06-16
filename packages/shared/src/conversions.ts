/**
 * Personalized ingredient unit conversions.
 *
 * Each ingredient has a `baseUnit` (e.g. "g", "ml", "unit") in which its stock
 * and recipe quantities are actually stored. Conversions let staff enter
 * amounts in friendlier units — e.g. 1 "kg" = 1000 g, or 1 "loaf" = 20 pieces —
 * by giving the number of base units per 1 of the named unit (`factor`).
 */
export interface UnitConversion {
  unitName: string;
  /** How many base units equal 1 of `unitName`. */
  factor: number;
}

/** Convert a quantity expressed in `unitName` into the ingredient's base unit. */
export function toBaseUnits(
  quantity: number,
  unitName: string | null | undefined,
  baseUnit: string,
  conversions: UnitConversion[],
): number {
  if (!unitName || unitName === baseUnit) return quantity;
  const c = conversions.find((x) => x.unitName === unitName);
  if (!c) {
    throw new Error(`Unknown unit "${unitName}" (base unit is "${baseUnit}")`);
  }
  if (c.factor <= 0) throw new Error(`Invalid conversion factor for "${unitName}"`);
  return quantity * c.factor;
}

/** Convert a base-unit quantity back into `unitName` for display. */
export function fromBaseUnits(
  baseQuantity: number,
  unitName: string | null | undefined,
  baseUnit: string,
  conversions: UnitConversion[],
): number {
  if (!unitName || unitName === baseUnit) return baseQuantity;
  const c = conversions.find((x) => x.unitName === unitName);
  if (!c) {
    throw new Error(`Unknown unit "${unitName}" (base unit is "${baseUnit}")`);
  }
  return baseQuantity / c.factor;
}
