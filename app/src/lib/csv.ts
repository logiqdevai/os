/**
 * Parse CSV / TSV text (RFC 4180 quoting: "a ""quoted"" value", line breaks inside quotes). The delimiter is guessed
 * from the first line when not given. Stops after `maxRows` rows.
 */
export function parseDelimited(text: string, opts: { delimiter?: string; maxRows?: number } = {}): string[][] {
    const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
    const firstLine = src.slice(0, src.indexOf("\n") === -1 ? undefined : src.indexOf("\n"));
    const delimiter = opts.delimiter ?? ([",", ";", "\t", "|"].map((d) => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ",");
    const maxRows = opts.maxRows ?? Infinity;
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        if (quoted) {
            if (c === '"') {
                if (src[i + 1] === '"') { cell += '"'; i++; }
                else quoted = false;
            } else cell += c;
            continue;
        }
        if (c === '"' && cell === "") quoted = true;
        else if (c === delimiter) { row.push(cell); cell = ""; }
        else if (c === "\n" || c === "\r") {
            if (c === "\r" && src[i + 1] === "\n") i++;
            row.push(cell);
            rows.push(row);
            row = [];
            cell = "";
            if (rows.length >= maxRows) return rows;
        } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows;
}
