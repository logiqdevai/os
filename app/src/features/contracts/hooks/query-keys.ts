/** Query keys of the Contracts module. Kept free of imports so other modules can refresh contracts without import cycles. */
export const CONTRACTS_KEY = ["contracts"] as const;
/** Public signing pages (never mixed with staff data). */
export const PUBLIC_SIGN_KEY = ["public-sign"] as const;
