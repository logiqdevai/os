/**
 * Standard and reduced VAT rates per European country, used to seed an organization's tax rates (/billing/tax)
 * from its country. Only the general rates are listed: regional rates (Greek islands, Azores, Madeira, Canary Islands, ...)
 * and the zero rates that apply only to specific goods are left out. The organization edits or deletes them freely.
 *
 * Sources (checked 2026-12-26):
 * - EU 27: European Commission, "VAT rules and rates" table (last checked by the Commission 13/07/2026)
 *   https://europa.eu/youreurope/business/taxation/vat/vat-rules-rates/index_en.htm
 * - Switzerland: Swiss Federal Tax Administration (ESTV), "Current Swiss VAT rates" https://www.estv.admin.ch/en/vat-rates-switzerland
 * - Norway: Tax Foundation, "VAT Rates in Europe, as of January 2026" https://taxfoundation.org/data/all/eu/value-added-tax-vat-rates-europe/
 * - United Kingdom: HMRC, "VAT rates" https://www.gov.uk/guidance/rates-of-vat-on-different-goods-and-services
 * Rates change: review this file when a country changes its VAT.
 */
export interface CountryVatRates {
    standard: number;
    /** Reduced and super-reduced rates, highest first. */
    reduced: number[];
    /** EU member state: also gets a 0% reverse-charge rate for B2B supplies to other member states. */
    eu: boolean;
}

/** Keyed by ISO 3166-1 alpha-2 (Greece is GR, not the EU's "EL"). */
export const EUROPEAN_VAT_RATES: Record<string, CountryVatRates> = {
    AT: { standard: 20, reduced: [13, 10], eu: true },
    BE: { standard: 21, reduced: [12, 6], eu: true },
    BG: { standard: 20, reduced: [9], eu: true },
    CY: { standard: 19, reduced: [9, 5, 3], eu: true },
    CZ: { standard: 21, reduced: [12], eu: true },
    DE: { standard: 19, reduced: [7], eu: true },
    DK: { standard: 25, reduced: [], eu: true },
    EE: { standard: 24, reduced: [9], eu: true },
    GR: { standard: 24, reduced: [13, 6, 4], eu: true },
    ES: { standard: 21, reduced: [10, 4], eu: true },
    FI: { standard: 25.5, reduced: [13.5, 10], eu: true },
    FR: { standard: 20, reduced: [10, 5.5, 2.1], eu: true },
    HR: { standard: 25, reduced: [13, 5], eu: true },
    HU: { standard: 27, reduced: [18, 5], eu: true },
    IE: { standard: 23, reduced: [13.5, 9], eu: true },
    IT: { standard: 22, reduced: [10, 5, 4], eu: true },
    LT: { standard: 21, reduced: [12, 5], eu: true },
    LU: { standard: 17, reduced: [14, 8, 3], eu: true },
    LV: { standard: 21, reduced: [12, 5], eu: true },
    MT: { standard: 18, reduced: [12, 7, 5], eu: true },
    NL: { standard: 21, reduced: [9], eu: true },
    PL: { standard: 23, reduced: [8, 5], eu: true },
    PT: { standard: 23, reduced: [13, 6], eu: true },
    RO: { standard: 21, reduced: [11], eu: true },
    SE: { standard: 25, reduced: [12, 6], eu: true },
    SI: { standard: 22, reduced: [9.5, 5], eu: true },
    SK: { standard: 23, reduced: [19, 5], eu: true },
    GB: { standard: 20, reduced: [5], eu: false },
    CH: { standard: 8.1, reduced: [3.8, 2.6], eu: false },
    NO: { standard: 25, reduced: [15, 12], eu: false },
};
