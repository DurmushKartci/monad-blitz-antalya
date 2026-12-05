import type { Market, PoolSnapshot } from '@gunes-payi/shared';

const amount = (mon: number) => ({ mon, wei: BigInt(Math.round(mon * 1e18)).toString() });

/** Shape-preserving cubic Hermite interpolation; extrema never overshoot. */
export function monotonePath(points: [number, number][]) {
  if (!points.length) return '';
  const slopes = points.slice(1).map((p, i) => (p[1] - points[i][1]) / (p[0] - points[i][0] || 1));
  const tangents = points.map((_, i) => {
    if (!i) return slopes[0] ?? 0;
    if (i === points.length - 1) return slopes[i - 1];
    const a = slopes[i - 1], b = slopes[i];
    return a * b <= 0 ? 0 : 2 * a * b / (a + b);
  });
  return points.reduce((path, p, i) => {
    if (!i) return `M${p[0]} ${p[1]}`;
    const prev = points[i - 1], dx = (p[0] - prev[0]) / 3;
    return `${path} C${prev[0] + dx} ${prev[1] + dx * tangents[i - 1]} ${p[0] - dx} ${p[1] - dx * tangents[i]} ${p[0]} ${p[1]}`;
  }, '');
}

/** Landing-only moving average, followed by evenly timed sampling (36 points). */
export function landingCurve(input: PoolSnapshot[], market: Market) {
  const ordered = input.filter((p) => Number.isFinite(Date.parse(p.demoTime ?? p.at)) &&
    Number.isFinite(p.price.mon) && Number.isFinite(p.supplyWh))
    .slice().sort((a, b) => Date.parse(a.demoTime ?? a.at) - Date.parse(b.demoTime ?? b.at));
  const points = ordered.filter((p, i) => !i || Date.parse(p.demoTime ?? p.at) !== Date.parse(ordered[i - 1].demoTime ?? ordered[i - 1].at));
  const prices = points.map((p) => p.price.mon);
  const max = Math.max(...prices, 0), min = Math.min(...prices);
  const representative = points.length < 12 || max - min <= Math.max(max * 0.01, 1e-12);
  if (representative) {
    // A deterministic Istanbul day: low night supply, solar peak at noon.
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' })
      .format(new Date(points.at(-1)?.at ?? market.updatedAt));
    const start = Date.parse(`${date}T00:00:00+03:00`);
    return { representative, points: Array.from({ length: 37 }, (_, i): PoolSnapshot => {
      const solar = Math.max(0, Math.sin(Math.PI * (i * 24 / 36 - 6) / 12)) ** 2;
      return { marketId: market.id, at: new Date(start + i * 86400000 / 36).toISOString(),
        supplyWh: Math.max(market.refSupplyWh, market.supplyWh, 1000) * (0.08 + 0.92 * solar),
        price: amount(Math.max(market.currentPrice.mon, market.refPrice.mon, 0.001) * (1.2 - 0.65 * solar)) };
    }) };
  }
  const radius = Math.max(2, Math.floor(points.length / 18));
  const averaged = points.map((p, i) => {
    const window = points.slice(Math.max(0, i - radius), i + radius + 1);
    return { ...p, supplyWh: window.reduce((s, p) => s + p.supplyWh, 0) / window.length,
      price: amount(window.reduce((s, p) => s + p.price.mon, 0) / window.length) };
  });
  const time = (p: PoolSnapshot) => Date.parse(p.demoTime ?? p.at);
  const start = time(points[0]), span = time(points[points.length - 1]) - start;
  let cursor = 0;
  return { representative, points: Array.from({ length: 36 }, (_, i): PoolSnapshot => {
    const at = start + span * i / 35;
    while (cursor < averaged.length - 2 && time(averaged[cursor + 1]) < at) cursor++;
    const a = averaged[cursor], b = averaged[cursor + 1];
    const fraction = (at - time(a)) / (time(b) - time(a) || 1);
    return { marketId: market.id, at: new Date(at).toISOString(),
      supplyWh: a.supplyWh + (b.supplyWh - a.supplyWh) * fraction,
      price: amount(a.price.mon + (b.price.mon - a.price.mon) * fraction) };
  }) };
}
