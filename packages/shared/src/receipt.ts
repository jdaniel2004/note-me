import { formatCents, aggregateTax, type Cents } from './money';

export interface ReceiptLineData {
  description: string;
  quantity: number;
  unitPriceCents: Cents;
  lineGrossCents: Cents;
  ivaRate: number;
}

export interface ReceiptData {
  number: string;
  issuedAt: string; // ISO
  restaurantName: string;
  location: string;
  nif: string;
  lines: ReceiptLineData[];
  totalNetCents: Cents;
  totalTaxCents: Cents;
  totalGrossCents: Cents;
  paymentMethod?: string;
  currency?: string;
  locale?: string;
}

const WIDTH = 40;

function center(text: string, width = WIDTH): string {
  if (text.length >= width) return text.slice(0, width);
  const pad = Math.floor((width - text.length) / 2);
  return ' '.repeat(pad) + text;
}

/** Left label, right-aligned value on the same line. */
function kv(label: string, value: string, width = WIDTH): string {
  const space = Math.max(1, width - label.length - value.length);
  return label + ' '.repeat(space) + value;
}

/**
 * Render a receipt as monospaced plain text suitable for a thermal printer
 * (ESC/POS) or on-screen preview. Used by both the backend and the app so the
 * customer copy and the printed copy are identical.
 */
export function formatReceiptText(r: ReceiptData): string {
  const currency = r.currency ?? 'EUR';
  const locale = r.locale ?? 'pt-PT';
  const money = (c: Cents) => formatCents(c, currency, locale);
  const sep = '-'.repeat(WIDTH);
  const out: string[] = [];

  out.push(center(r.restaurantName.toUpperCase()));
  if (r.location) out.push(center(r.location));
  if (r.nif) out.push(center(`NIF: ${r.nif}`));
  out.push(sep);
  out.push(`Fatura: ${r.number}`);
  out.push(`Data: ${new Date(r.issuedAt).toLocaleString(locale)}`);
  out.push(sep);

  // Each line shows its own IVA rate, so it's clear which items are taxed
  // differently — the rate lives on the dish, not only in a summary.
  for (const it of r.lines) {
    out.push(kv(`${it.quantity} x ${it.description}`, `IVA ${Math.round(it.ivaRate * 100)}%`));
    out.push(kv(`   ${money(it.unitPriceCents)}/un`, money(it.lineGrossCents)));
  }
  out.push(sep);

  // Legally-required summary of taxable base + IVA per rate.
  const { byRate } = aggregateTax(
    r.lines.map((l) => ({ gross: l.lineGrossCents, rate: l.ivaRate })),
  );
  out.push('Resumo de IVA');
  for (const b of byRate) {
    const pct = `${Math.round(b.rate * 100)}%`;
    out.push(kv(`  ${pct}  base ${money(b.net)}`, `IVA ${money(b.tax)}`));
  }
  out.push(sep);
  out.push(kv('Subtotal s/IVA', money(r.totalNetCents)));
  out.push(kv('IVA', money(r.totalTaxCents)));
  out.push(kv('TOTAL', money(r.totalGrossCents)));
  if (r.paymentMethod) out.push(kv('Pagamento', r.paymentMethod));
  out.push(sep);
  out.push(center('Obrigado pela preferência!'));
  return out.join('\n');
}
