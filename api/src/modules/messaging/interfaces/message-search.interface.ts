/**
 * 12 §30 — the text part of a message search: words, "exact phrases" and exclusions (`-word`, `-"phrase"`).
 * Every included term must appear (AND); no excluded term may appear.
 */
export interface ParsedSearchText {
    /** Words and phrases that must appear, in the order typed (also used to highlight results). */
    include: string[];
    /** Words and phrases that must not appear. */
    exclude: string[];
}
