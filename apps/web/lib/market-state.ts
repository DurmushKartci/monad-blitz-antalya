import type { Market, UnitPrice } from '@gunes-payi/shared';

export const marketSnapshot = (market: Market) => ({
  supplyWh: market.projectedSupplyWh ?? market.supplyWh,
  price: (market.projectedPrice ?? market.chainPrice ?? market.currentPrice).mon,
});

/** Use exact wei for the slippage ceiling; never exceed the market cap. */
export function buyCeiling(chain: UnitPrice, percent: number, cap: UnitPrice): UnitPrice {
  const basisPoints = BigInt(Math.round(percent * 100));
  const ceiling = (BigInt(chain.wei) * (10000n + basisPoints) + 9999n) / 10000n;
  const wei = ceiling < BigInt(cap.wei) ? ceiling : BigInt(cap.wei);
  return { wei: wei.toString(), mon: Number(wei) / 1e18 };
}
