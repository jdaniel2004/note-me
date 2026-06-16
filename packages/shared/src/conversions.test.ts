import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toBaseUnits, fromBaseUnits } from './conversions';

const conv = [
  { unitName: 'kg', factor: 1000 },
  { unitName: 'pacote', factor: 500 },
];

test('toBaseUnits converts named units to base', () => {
  assert.equal(toBaseUnits(2, 'kg', 'g', conv), 2000);
  assert.equal(toBaseUnits(3, 'pacote', 'g', conv), 1500);
});

test('toBaseUnits is identity for base unit or no unit', () => {
  assert.equal(toBaseUnits(250, 'g', 'g', conv), 250);
  assert.equal(toBaseUnits(250, null, 'g', conv), 250);
});

test('fromBaseUnits is the inverse', () => {
  assert.equal(fromBaseUnits(2000, 'kg', 'g', conv), 2);
  assert.equal(fromBaseUnits(1500, 'pacote', 'g', conv), 3);
});

test('unknown unit throws', () => {
  assert.throws(() => toBaseUnits(1, 'loaf', 'g', conv));
});
