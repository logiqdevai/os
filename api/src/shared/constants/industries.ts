/**
 * Shared industry list (CRM companies + leads, segments, lead rules, imports). Stored as the code; the app shows
 * the labels from `app/src/config/constants/dropdowns/shared/industry.options.ts` (keep both lists in sync).
 * A plain string column + this list (not a DB enum) so the list can grow without a migration.
 */
export const INDUSTRIES = [
    'ACCOUNTING',
    'ADVERTISING_MARKETING',
    'AGRICULTURE',
    'ARCHITECTURE_DESIGN',
    'AUTOMOTIVE',
    'BANKING_FINANCE',
    'CONSTRUCTION',
    'CONSULTING',
    'ECOMMERCE',
    'EDUCATION',
    'ENERGY_UTILITIES',
    'FOOD_BEVERAGE',
    'GOVERNMENT_PUBLIC_SECTOR',
    'HEALTHCARE',
    'HOSPITALITY',
    'INSURANCE',
    'LEGAL',
    'LOGISTICS_TRANSPORTATION',
    'MANUFACTURING',
    'MEDIA_ENTERTAINMENT',
    'NON_PROFIT',
    'PHARMA_BIOTECH',
    'REAL_ESTATE',
    'RETAIL',
    'SHIPPING_MARITIME',
    'SOFTWARE_IT',
    'SPORTS_FITNESS',
    'TELECOMMUNICATIONS',
    'TRAVEL_TOURISM',
    'OTHER',
] as const;

export type Industry = (typeof INDUSTRIES)[number];
