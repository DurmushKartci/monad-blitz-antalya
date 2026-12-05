import assert from 'node:assert/strict';
import { priceAxisFormatter, coalescePoints, chartTime, timeTicks, pricePath } from '../components/PriceChart.tsx';

const ticks = [0.0003, 0.0012, 0.0021, 0.003];
const labels = ticks.map(v => priceAxisFormatter(ticks).format(v));
assert.equal(new Set(labels).size, ticks.length);
assert.deepEqual(labels, ['0,00030', '0,00120', '0,00210', '0,00300']);
assert.equal(new Set(labels.map(v => v.split(',')[1].length)).size, 1);
assert.equal(priceAxisFormatter([1, 2, 3, 4]).format(2), '2,00');
const base = Date.parse('2026-12-05T11:07:00Z');
const point = (ms, extra = {}) => ({ marketId: '1', at: new Date(base + ms).toISOString(), price: { mon: 0.001, wei: '1000000000000000' }, supplyWh: 1000, ...extra });
const source = [point(0), point(0, { supplyWh: 500 }), point(700, { supplyWh: 1500 }), point(1700)];
assert.deepEqual(coalescePoints(source), [source[2], source[3]]);
assert.equal(source.length, 4, 'input is not mutated');
for (const key of ['blockNumber', 'windowId']) {
  const first = point(0, { [key]: 0 });
  const final = point(5000, { [key]: 0, supplyWh: 2000 });
  assert.deepEqual(coalescePoints([first, final, point(10000, { [key]: 1 })]), [final, point(10000, { [key]: 1 })]);
}
assert.equal(coalescePoints([point(0), point(0, { projected: true })]).length, 2, 'series remain distinct');
assert.equal(coalescePoints([point(0), point(0, { marketId: '2' })]).length, 2);
assert.equal(coalescePoints([point(0), point(1000)]).length, 2, 'one second boundary stays distinct');
assert.deepEqual(coalescePoints([]), []);
assert.equal(chartTime(point(0)), base);
assert.equal(chartTime(point(0, { demoTime: '2026-12-05T03:00:00Z' })), Date.parse('2026-12-05T03:00:00Z'));
const demoTicks = timeTicks(Date.parse('2026-12-05T03:00:00Z'), Date.parse('2026-12-05T15:00:00Z'));
assert.deepEqual(demoTicks.map(t => t.label), ['06:00', '09:00', '12:00', '15:00', '18:00']);
for (const span of [0, 10000, 180000, 7200000, 172800000]) {
  const ticks = timeTicks(base, base + span);
  assert.equal(new Set(ticks.map(t => t.label)).size, ticks.length);
  assert.ok(ticks.length <= 6);
  const gaps = ticks.slice(1).map((t, i) => t.time - ticks[i].time);
  assert.ok(new Set(gaps).size <= 1);
}
const pathPoints = [point(0), point(2000, { price: { mon: 0.003, wei: '3000000000000000' } })];
assert.equal(pricePath(pathPoints, p => Date.parse(p.at) - base, v => v * 1000, true), 'M0.0 1.0 H2000.0 V3.0');
assert.equal(pricePath(pathPoints, p => Date.parse(p.at) - base, v => v * 1000, false), 'M0.0 1.0 L2000.0 3.0');
console.log('PASS PriceChart: precision, coalescing, series isolation, demo/real ticks, step/projected paths');
