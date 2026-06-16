/**
 * Money is always represented as an integer number of cents to avoid floating
 * point drift. Never do arithmetic on euro/dollar floats.
 */

export type Cents = number;

export function toCents(amount: number): Cents {
  return Math.round(amount * 100);
}

export function fromCents(cents: Cents): number {
  return cents / 100;
}

export function formatCents(cents: Cents, currency = 'EUR', locale = 'pt-PT'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(
    fromCents(cents),
  );
}

/**
 * Split a total evenly across `people`, returning an array of integer-cent
 * amounts that sums **exactly** to `total`. The remainder cents are distributed
 * one-per-payer to the earliest payers, so the restaurant never loses money.
 *
 * Example: splitEvenly(100, 3) => [34, 33, 33]  (sums to 100, not 99)
 */
export function splitEvenly(total: Cents, people: number): Cents[] {
  if (!Number.isInteger(total)) throw new Error('total must be integer cents');
  if (people <= 0 || !Number.isInteger(people)) {
    throw new Error('people must be a positive integer');
  }
  const base = Math.floor(total / people);
  let remainder = total - base * people; // 0..people-1
  const shares: Cents[] = [];
  for (let i = 0; i < people; i++) {
    shares.push(base + (remainder > 0 ? 1 : 0));
    if (remainder > 0) remainder--;
  }
  return shares;
}

/**
 * Sum specific line amounts for a "split by items" payment.
 */
export function sumItems(amounts: Cents[]): Cents {
  return amounts.reduce((a, b) => a + b, 0);
}

export interface TaxBreakdown {
  /** Net amount excluding tax (subtotal without IVA). */
  net: Cents;
  /** Tax amount (IVA). */
  tax: Cents;
  /** Gross amount including tax (what the customer pays). */
  gross: Cents;
  /** Tax rate as a fraction, e.g. 0.23 for 23%. */
  rate: number;
}

/**
 * In Portugal menu prices are normally tax-inclusive (gross). Given a gross
 * amount and a rate, derive the net and tax components such that net + tax ===
 * gross exactly.
 */
export function taxFromGross(gross: Cents, rate: number): TaxBreakdown {
  const net = Math.round(gross / (1 + rate));
  const tax = gross - net;
  return { net, tax, gross, rate };
}

/**
 * Given a tax-exclusive (net) amount, add IVA on top.
 */
export function taxFromNet(net: Cents, rate: number): TaxBreakdown {
  const tax = Math.round(net * rate);
  return { net, tax, gross: net + tax, rate };
}

/**
 * Aggregate several gross amounts that may carry different IVA rates into
 * per-rate buckets — needed for the receipt's "subtotal with/without IVA" lines.
 */
export function aggregateTax(
  lines: { gross: Cents; rate: number }[],
): { byRate: TaxBreakdown[]; totalNet: Cents; totalTax: Cents; totalGross: Cents } {
  const buckets = new Map<number, Cents>();
  for (const l of lines) {
    buckets.set(l.rate, (buckets.get(l.rate) ?? 0) + l.gross);
  }
  const byRate = [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([rate, gross]) => taxFromGross(gross, rate));
  return {
    byRate,
    totalNet: byRate.reduce((a, b) => a + b.net, 0),
    totalTax: byRate.reduce((a, b) => a + b.tax, 0),
    totalGross: byRate.reduce((a, b) => a + b.gross, 0),
  };
}
