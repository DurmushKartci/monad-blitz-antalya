export function autoBuyQuantity(input: {
    price: bigint;
    maxPrice: bigint;
    need: bigint;
    supply: bigint;
    deposit: bigint;
    dailyBudget: bigint;
    spent: bigint;
}): bigint {
    const { price, maxPrice, need, supply, deposit, dailyBudget, spent } = input;
    if (price <= 0n || price > maxPrice || need <= 0n || supply <= 0n)
        return 0n;
    const budget = dailyBudget - spent;
    const available = budget < deposit ? budget : deposit;
    if (available <= 0n)
        return 0n;
    const quantity = [need, supply, available * 1000n / price].reduce((a, b) => a < b ? a : b);
    return price * quantity / 1000n > 0n ? quantity : 0n;
}
