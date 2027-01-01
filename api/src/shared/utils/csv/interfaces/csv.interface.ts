/**
 * Shared CSV writer for every export. Quotes per RFC 4180 and neutralises spreadsheet formula injection:
 * a text cell starting with `=`, `+`, `-`, `@`, tab or carriage return is prefixed with a single quote so Excel,
 * LibreOffice and Google Sheets show it as text instead of evaluating it. Plain numbers (also negative ones) stay as they are.
 */
export type CsvValue = string | number | boolean | bigint | Date | null | undefined | { toString(): string };

export interface RowError { row: number; field?: string; message: string }
