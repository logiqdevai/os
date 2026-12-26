/**
 * The browser's IANA timezone, corrected for operating systems that report one city for a whole shared zone.
 *
 * Windows maps each of its system zones to a single IANA zone: "(UTC+02:00) Athens, Bucharest" is always reported as
 * Europe/Bucharest, "Amsterdam, Berlin, Rome, Stockholm, Vienna" as Europe/Berlin, and so on. Those zones keep exactly
 * the same clock, so a better-matching city is safe to use when one is known: the organization's own timezone first,
 * then the zone of the country in the browser's languages (el-GR / el → Europe/Athens). Anything that would change the
 * clock is ignored and the reported zone is kept.
 */

/** One IANA zone per European country (EU + neighbours), used to pick the right city within a shared zone. */
const COUNTRY_ZONE: Record<string, string> = {
    AL: "Europe/Tirane", AT: "Europe/Vienna", BA: "Europe/Sarajevo", BE: "Europe/Brussels", BG: "Europe/Sofia", CH: "Europe/Zurich",
    CY: "Asia/Nicosia", CZ: "Europe/Prague", DE: "Europe/Berlin", DK: "Europe/Copenhagen", EE: "Europe/Tallinn", ES: "Europe/Madrid",
    FI: "Europe/Helsinki", FR: "Europe/Paris", GB: "Europe/London", GR: "Europe/Athens", HR: "Europe/Zagreb", HU: "Europe/Budapest",
    IE: "Europe/Dublin", IS: "Atlantic/Reykjavik", IT: "Europe/Rome", LT: "Europe/Vilnius", LU: "Europe/Luxembourg", LV: "Europe/Riga",
    MD: "Europe/Chisinau", ME: "Europe/Podgorica", MK: "Europe/Skopje", MT: "Europe/Malta", NL: "Europe/Amsterdam", NO: "Europe/Oslo",
    PL: "Europe/Warsaw", PT: "Europe/Lisbon", RO: "Europe/Bucharest", RS: "Europe/Belgrade", SE: "Europe/Stockholm", SI: "Europe/Ljubljana",
    SK: "Europe/Bratislava", UA: "Europe/Kyiv",
};

/** Country for a language tag without a region ("el" → GR). */
const LANGUAGE_COUNTRY: Record<string, string> = {
    bg: "BG", bs: "BA", cs: "CZ", da: "DK", de: "DE", el: "GR", et: "EE", fi: "FI", fr: "FR", ga: "IE", hr: "HR", hu: "HU", is: "IS",
    it: "IT", lb: "LU", lt: "LT", lv: "LV", mk: "MK", mt: "MT", nb: "NO", nl: "NL", nn: "NO", no: "NO", pl: "PL", pt: "PT", ro: "RO",
    sk: "SK", sl: "SI", sq: "AL", sr: "RS", sv: "SE", uk: "UA",
};

/** The IANA zone of an ISO 3166-1 alpha-2 country, when known. */
export const countryTimezone = (country: string | null | undefined): string | undefined => (country ? COUNTRY_ZONE[country.toUpperCase()] : undefined);

const offsetAt = (zone: string, date: Date) =>
    new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" }).formatToParts(date).find((p) => p.type === "timeZoneName")?.value;

/** Same UTC offset in winter and in summer this year, i.e. the clocks always agree. */
export const sameClock = (a: string, b: string): boolean => {
    if (a === b) return true;
    try {
        const year = new Date().getFullYear();
        return [new Date(Date.UTC(year, 0, 15)), new Date(Date.UTC(year, 6, 15))].every((d) => offsetAt(a, d) === offsetAt(b, d));
    } catch {
        return false;
    }
};

/** Countries named by the browser's languages, in preference order ("el-GR", "el" → GR). */
const languageCountries = (): string[] => {
    const tags = typeof navigator === "undefined" ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
    return tags
        .map((tag) => {
            const [language, ...rest] = tag.split("-");
            const region = rest.find((p) => /^[A-Za-z]{2}$/.test(p));
            return region ? region.toUpperCase() : LANGUAGE_COUNTRY[language.toLowerCase()];
        })
        .filter((c): c is string => !!c);
};

/** Timezone of the active organization, set once the session loads; the first city tried within a shared zone. */
let organizationZone: string | undefined;
export const setOrganizationTimezone = (zone: string | null | undefined) => {
    organizationZone = zone || undefined;
};

/** The zone exactly as the browser reports it. */
export const getReportedTimezone = (): string | undefined => {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
    } catch {
        return undefined;
    }
};

/**
 * The browser's timezone, saved on sign-up / organization creation / first sign-in and used as the default of every
 * timezone field. `preferred` = zones that fit this person better when they keep the same clock (e.g. the organization's).
 */
export const getBrowserTimezone = (...preferred: (string | null | undefined)[]): string | undefined => {
    const reported = getReportedTimezone();
    if (!reported) return undefined;
    const candidates = [...preferred, organizationZone, ...languageCountries().map((c) => COUNTRY_ZONE[c])].filter((z): z is string => !!z);
    return candidates.find((zone) => sameClock(zone, reported)) ?? reported;
};

/** `getBrowserTimezone()` with UTC when the browser reports nothing. */
export const browserTimezoneOrUtc = (...preferred: (string | null | undefined)[]): string => getBrowserTimezone(...preferred) ?? "UTC";
