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
