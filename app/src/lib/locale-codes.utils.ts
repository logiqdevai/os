import { countries as flagCountries, hasFlag } from "country-flag-icons";
import { CurrencyFlagCountry, LanguageFlagCountry, NonCountryFlagCodes } from "@/config/constants/dropdowns/shared/locale-codes.options";

const displayNames: Partial<Record<"region" | "currency" | "language", Intl.DisplayNames | null>> = {};

/** English display name for a code, or the code itself when the browser does not know it. */
function nameOf(type: "region" | "currency" | "language", code: string): string {
    if (!code) return "";
    if (displayNames[type] === undefined) {
        try { displayNames[type] = new Intl.DisplayNames(["en"], { type }); } catch { displayNames[type] = null; }
    }
    try { return displayNames[type]?.of(code) ?? code; } catch { return code; }
}

/** Country of the browser's locale (el-GR → GR; "el" → GR through likely subtags), or undefined. */
export function getBrowserCountry(): string | undefined {
    try {
        for (const tag of navigator.languages ?? [navigator.language]) {
            const region = new Intl.Locale(tag).maximize().region;
            if (region && /^[A-Z]{2}$/.test(region)) return region;
        }
    } catch { /* old browser */ }
    return undefined;
}

export const countryName = (code: string) => nameOf("region", code.toUpperCase());
export const currencyName = (code: string) => nameOf("currency", code.toUpperCase());
export const languageName = (code: string) => nameOf("language", code);

/** Flag code (country-flag-icons) for a country, or null when the library has none. */
export function countryFlag(code: string | null | undefined): string | null {
    const c = code?.trim().toUpperCase();
    return c && hasFlag(c) ? c : null;
}

/** Representative flag for an ISO 4217 currency: EUR → EU, USD → US, GBP → GB …; null (globe) for X.. codes without a home country. */
export function currencyFlag(code: string | null | undefined): string | null {
    const c = code?.trim().toUpperCase();
    if (!c) return null;
    if (CurrencyFlagCountry[c]) return CurrencyFlagCountry[c];
    return c.startsWith("X") ? null : countryFlag(c.slice(0, 2));
}

/** Representative flag for a BCP 47 tag: the region when given (en-US → US), otherwise the language's home country (el → GR). */
export function languageFlag(tag: string | null | undefined): string | null {
    const [lang, ...rest] = (tag ?? "").trim().split(/[-_]/);
    const region = rest.find((p) => /^[A-Za-z]{2}$/.test(p));
    if (region) return countryFlag(region);
    const mapped = LanguageFlagCountry[lang?.toLowerCase() ?? ""];
    return mapped && hasFlag(mapped) ? mapped : null;
}

let allCountries: string[] | undefined;
/** Every ISO 3166-1 alpha-2 country the flag library knows, sorted by English name. */
export function allCountryCodes(): string[] {
    allCountries ??= flagCountries
        .filter((c) => /^[A-Z]{2}$/.test(c) && !NonCountryFlagCodes.includes(c))
        .sort((a, b) => countryName(a).localeCompare(countryName(b)));
    return allCountries;
}
