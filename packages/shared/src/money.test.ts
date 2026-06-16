import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitEvenly, taxFromGross, aggregateTax, sumItems } from './money';

test('splitEvenly never loses cents (1.00 / 3)', () => {
  const shares = splitEvenly(100, 3);
  assert.deepEqual(shares, [34, 33, 33]);
  assert.equal(sumItems(shares), 100);
});

test('splitEvenly exact division', () => {
  const shares = splitEvenly(900, 3);
  assert.deepEqual(shares, [300, 300, 300]);
  assert.equal(sumItems(shares), 900);
});

test('splitEvenly always sums to total for many cases', () => {
  for (let total = 0; total < 1000; total += 7) {
    for (let people = 1; people <= 9; people++) {
      assert.equal(sumItems(splitEvenly(total, people)), total);
    }
  }
});

test('splitEvenly rejects bad input', () => {
  assert.throws(() => splitEvenly(100, 0));
  assert.throws(() => splitEvenly(100.5, 2));
});

test('taxFromGross: net + tax === gross', () => {
  const t = taxFromGross(123, 0.23);
  assert.equal(t.net + t.tax, 123);
});

test('aggregateTax buckets by rate and conserves total', () => {
  const r = aggregateTax([
    { gross: 1000, rate: 0.23 },
    { gross: 500, rate: 0.23 },
    { gross: 600, rate: 0.06 },
  ]);
  assert.equal(r.totalGross, 2100);
  assert.equal(r.totalNet + r.totalTax, 2100);
  assert.equal(r.byRate.length, 2);
});
