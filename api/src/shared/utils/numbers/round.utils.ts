/** Rounds a plain number to two decimals. Money goes through `shared/utils/money` (Decimal) instead. */
export const roundTo2 = (n: number) => Math.round(n * 100) / 100;
