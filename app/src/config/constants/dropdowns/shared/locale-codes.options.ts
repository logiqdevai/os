/**
 * Static code lists for the shared CountrySelect, CurrencySelect and LanguageSelect (components/ui).
 * Names come from `Intl.DisplayNames` at runtime (lib/locale-codes.utils.ts); this file only holds codes and flag mappings.
 *
 * Codes match what the API stores:
 * - countries: ISO 3166-1 alpha-2, upper case ("GR")
 * - currencies: ISO 4217, upper case ("EUR")
 * - languages: BCP 47 — ISO 639-1 language ("el"), optionally with an upper-case region ("en-GB")
 */

/** Most-used countries, shown first. */
export const CommonCountryCodes = ["GR", "CY", "US", "GB", "DE", "FR", "ES", "IT", "NL", "IE", "BE", "AT", "CH", "PT", "CA", "AU"];

/** Most-used currencies, shown first. */
export const CommonCurrencyCodes = ["EUR", "USD", "GBP", "CHF", "CAD", "AUD", "SEK", "NOK", "DKK", "PLN", "JPY", "CNY", "INR", "AED", "BRL", "MXN"];

/** Most-used languages, shown first. */
export const CommonLanguageCodes = ["en", "el", "de", "fr", "es", "it", "pt", "nl"];

/** Most-used regional locales (language + region), shown first in locale mode. */
export const CommonLocaleCodes = ["en-GB", "en-US", "el-GR", "el-CY", "de-DE", "fr-FR", "es-ES", "it-IT", "nl-NL", "pt-PT"];

/** ISO 639-1 languages offered in the language picker. */
export const LanguageCodes = [
    "af", "am", "ar", "az", "be", "bg", "bn", "bs", "ca", "cs", "cy", "da", "de", "el", "en", "eo", "es", "et", "eu", "fa", "fi", "fil", "fr", "ga", "gl", "gu", "he",
    "hi", "hr", "hu", "hy", "id", "is", "it", "ja", "ka", "kk", "km", "kn", "ko", "ky", "lb", "lo", "lt", "lv", "mk", "ml", "mn", "mr", "ms", "mt", "my", "nb", "ne", "nl",
    "pa", "pl", "ps", "pt", "ro", "ru", "si", "sk", "sl", "so", "sq", "sr", "sv", "sw", "ta", "te", "th", "tk", "tr", "uk", "ur", "uz", "vi", "zh", "zu",
];

/** Regional locales offered in locale mode (number and date formatting). */
export const LocaleCodes = [
    "en-GB", "en-US", "en-IE", "en-CA", "en-AU", "en-NZ", "en-IN", "en-ZA", "el-GR", "el-CY", "de-DE", "de-AT", "de-CH", "fr-FR", "fr-BE", "fr-CH", "fr-CA", "es-ES", "es-MX",
    "es-AR", "it-IT", "it-CH", "nl-NL", "nl-BE", "pt-PT", "pt-BR", "sv-SE", "da-DK", "nb-NO", "fi-FI", "pl-PL", "cs-CZ", "sk-SK", "sl-SI", "hr-HR", "sr-RS", "bg-BG",
    "ro-RO", "hu-HU", "et-EE", "lv-LV", "lt-LT", "mt-MT", "tr-TR", "uk-UA", "ar-AE", "he-IL", "hi-IN", "zh-CN", "zh-TW", "ja-JP", "ko-KR",
];

/** Representative country flag per language (ISO 639-1 → ISO 3166-1). Languages without one show a neutral globe. */
export const LanguageFlagCountry: Record<string, string> = {
    af: "ZA", am: "ET", ar: "SA", az: "AZ", be: "BY", bg: "BG", bn: "BD", bs: "BA", ca: "ES-CT", cs: "CZ", cy: "GB-WLS", da: "DK", de: "DE", el: "GR", en: "GB", es: "ES",
    et: "EE", fa: "IR", fi: "FI", fil: "PH", fr: "FR", ga: "IE", gl: "ES", gu: "IN", he: "IL", hi: "IN", hr: "HR", hu: "HU", hy: "AM", id: "ID", is: "IS", it: "IT",
    ja: "JP", ka: "GE", kk: "KZ", km: "KH", kn: "IN", ko: "KR", ky: "KG", lb: "LU", lo: "LA", lt: "LT", lv: "LV", mk: "MK", ml: "IN", mn: "MN", mr: "IN", ms: "MY",
    mt: "MT", my: "MM", nb: "NO", ne: "NP", nl: "NL", no: "NO", pa: "IN", pl: "PL", ps: "AF", pt: "PT", ro: "RO", ru: "RU", si: "LK", sk: "SK", sl: "SI", so: "SO",
    sq: "AL", sr: "RS", sv: "SE", sw: "KE", ta: "IN", te: "IN", th: "TH", tk: "TM", tl: "PH", tr: "TR", uk: "UA", ur: "PK", uz: "UZ", vi: "VN", zh: "CN", zu: "ZA",
};

/** Currency flags that do not follow the "first two letters = country" rule of ISO 4217. Unlisted X.. codes (gold, SDR …) show a globe. */
export const CurrencyFlagCountry: Record<string, string> = {
    EUR: "EU", ANG: "CW", XCG: "CW", XAF: "CM", XOF: "SN", XCD: "AG", XPF: "PF",
};

/** Flag-library codes that are not ISO 3166-1 countries; left out of the country picker. */
export const NonCountryFlagCodes = ["AC", "TA", "IC", "EU", "XA", "XC", "XO"];
