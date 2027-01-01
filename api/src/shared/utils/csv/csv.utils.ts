const FORMULA_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^[+-]?\d+(\.\d+)?$/;

/** One cell, escaped and neutralised. Arrays are joined with `; `. */
export function csvCell(value: unknown): string {
    if (value === null || value === undefined) return '';
    let s: string;
    if (value instanceof Date) s = value.toISOString();
    else if (Array.isArray(value)) s = value.map((v) => (v === null || v === undefined ? '' : String(v))).join('; ');
    else s = String(value);
    if (typeof value !== 'number' && typeof value !== 'bigint' && FORMULA_START.test(s) && !PLAIN_NUMBER.test(s)) s = `'${s}`;
    return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Header row plus data rows as CSV text (CRLF line endings). */
export function toCsv(headers: string[], rows: readonly (readonly unknown[])[]): string {
    return [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))].join('\r\n');
}
