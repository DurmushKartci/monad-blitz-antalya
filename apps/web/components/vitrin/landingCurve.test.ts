import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Market, PoolSnapshot } from '@gunes-payi/shared';
import { landingCurve, monotonePath } from './landingCurve';

const market = { id: 'test', updatedAt: '2026-12-05T10:00:00Z', currentPrice: { mon: 1 }, refPrice: { mon: 1 }, supplyWh: 1000, refSupplyWh: 2000 } as Market;
const history = (n: number, flat = false): PoolSnapshot[] => Array.from({ length: n }, (_, i) => ({
  marketId: market.id, at: new Date(Date.parse(market.updatedAt) + i * 60000).toISOString(),
  supplyWh: 1000 + i * 10, price: { mon: flat ? 1 : 1 + i % 2, wei: '1000000000000000000' },
}));
test('sparse and almost constant history use an honest solar-day fallback', () => {
  for (const points of [[], history(11), history(48, true), history(48).map((p) => ({ ...p, price: { mon: 1 + p.price.mon * 0.001, wei: p.price.wei } }))]) {
    const result = landingCurve(points, market);
    assert.equal(result.representative, true);
    const [night, noon, evening] = [result.points[0], result.points[18], result.points[27]];
    assert.ok(noon.supplyWh > night.supplyWh && noon.supplyWh > evening.supplyWh);
    assert.ok(noon.price.mon < night.price.mon && noon.price.mon < evening.price.mon);
  }
});
test('moving average suppresses alternating spikes and resamples without mutating input', () => {
  const input = history(120), before = structuredClone(input);
  const result = landingCurve(input, market);
  assert.equal(result.representative, false);
  assert.equal(result.points.length, 36);
  assert.ok(Math.max(...result.points.map((p) => p.price.mon)) - Math.min(...result.points.map((p) => p.price.mon)) < 0.2);
  assert.equal(result.points[0].at, input[0].at);
  assert.equal(result.points.at(-1)?.at, input.at(-1)?.at);
  assert.deepEqual(input, before);
});
test('monotone cubic uses finite controls, preserves endpoints and flattens extrema', () => {
  assert.equal(monotonePath([[0, 0], [3, 3], [6, 0]]), 'M0 0 C1 1 2 3 3 3 C4 3 5 1 6 0');
  assert.equal(monotonePath([]), '');
  assert.equal(monotonePath([[0, 2]]), 'M0 2');
});
