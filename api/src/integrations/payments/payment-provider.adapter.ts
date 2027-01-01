/** Zero-decimal currencies per Stripe (amounts are not in cents). */
export const ZERO_DECIMAL = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF']);
export const toMinor = (amount: string | number, currency: string) => (ZERO_DECIMAL.has(currency.toUpperCase()) ? Math.round(Number(amount)) : Math.round(Number(amount) * 100));
export const fromMinor = (minor: number, currency: string) => (ZERO_DECIMAL.has(currency.toUpperCase()) ? minor : minor / 100);
