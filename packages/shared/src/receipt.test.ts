import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatReceiptText, type ReceiptData } from './receipt';

const data: ReceiptData = {
  number: '2026/000001',
  issuedAt: '2026-06-16T12:00:00.000Z',
  restaurantName: 'Tasca',
  location: 'Porto',
  nif: '500000000',
  lines: [
    { description: 'Coca-Cola', quantity: 2, unitPriceCents: 200, lineGrossCents: 400, ivaRate: 0.23 },
    { description: 'Esparguete', quantity: 1, unitPriceCents: 950, lineGrossCents: 950, ivaRate: 0.13 },
  ],
  totalNetCents: 1097,
  totalTaxCents: 253,
  totalGrossCents: 1350,
  paymentMethod: 'Visa',
};

test('receipt shows the IVA rate on each line', () => {
  const text = formatReceiptText(data);
  const lines = text.split('\n');
  // The Coca-Cola line carries 23% and the Esparguete line carries 13%.
  assert.ok(lines.some((l) => l.includes('Coca-Cola') && l.includes('IVA 23%')));
  assert.ok(lines.some((l) => l.includes('Esparguete') && l.includes('IVA 13%')));
});

test('receipt still includes a per-rate summary and totals', () => {
  const text = formatReceiptText(data);
  assert.match(text, /Resumo de IVA/);
  assert.match(text, /TOTAL/);
});
