/**
 * CSV for the incident export (SPEC-0007 §7.3): RFC 4180 quoting, CRLF, a UTF-8 BOM so Excel
 * reads Chinese correctly, and cells that would start a formula made inert.
 */

const BOM = String.fromCharCode(0xfeff);
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? "" : String(value);
  // Excel runs "=…", "+…", "-…", "@…" as formulas, even inside quotes.
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const toCsv = (rows: (string | number | null | undefined)[][]) =>
  `${BOM}${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
