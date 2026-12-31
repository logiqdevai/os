/** A search box query as lowercase words. */
export const queryWords = (q: string) => q.trim().toLowerCase().split(/\s+/).filter(Boolean);

/** True when every word appears in the endpoint's summary, path, method or tag (in any order). */
export function matchesEndpoint(words: string[], o: { summary: string; path: string; method: string }, tagName: string) {
    if (!words.length) return true;
    const text = `${o.summary} ${o.path} ${o.method} ${tagName}`.toLowerCase();
    return words.every((w) => text.includes(w));
}
