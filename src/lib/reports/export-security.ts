import ExcelJS from "exceljs";

export type ExportDatasetType =
  | "orders"
  | "repairs"
  | "inventory"
  | "payments"
  | "refunds"
  | "daily_sales"
  | "monthly_sales";

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes spreadsheet formula injection (CSV/XLSX injection).
 * Strings beginning with =, +, -, @, tab, or CR are prefixed with a single quote.
 */
export function sanitizeSpreadsheetCell(value: unknown): string | number | boolean {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? value : "";
  if (typeof value === "boolean") return value;
  const text = String(value);
  if (FORMULA_PREFIX_RE.test(text)) {
    return `'${text}`;
  }
  return text;
}

export function buildSafeCsv(
  headers: string[],
  rows: Array<Record<string, unknown>>,
  keys: string[]
): string {
  const escapeCsvField = (raw: unknown): string => {
    const safe = sanitizeSpreadsheetCell(raw);
    const str = String(safe);
    if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers.map(escapeCsvField).join(",")];
  for (const row of rows) {
    lines.push(keys.map((k) => escapeCsvField(row[k])).join(","));
  }
  // UTF-8 BOM helps Excel open INR symbols & Unicode cleanly
  return "\uFEFF" + lines.join("\r\n");
}

export async function buildSafeXlsx(
  sheetName: string,
  headers: string[],
  rows: Array<Record<string, unknown>>,
  keys: string[]
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Bujji Cellulars Admin";
  workbook.created = new Date();

  const safeSheetName = sheetName.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Report";
  const sheet = workbook.addWorksheet(safeSheetName);

  sheet.addRow(headers.map((h) => sanitizeSpreadsheetCell(h)));
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF2563EB" },
  };
  headerRow.alignment = { vertical: "middle" };

  for (const row of rows) {
    sheet.addRow(keys.map((k) => sanitizeSpreadsheetCell(row[k])));
  }

  sheet.columns.forEach((col, i) => {
    let maxLen = headers[i]?.length ?? 12;
    for (const row of rows.slice(0, 200)) {
      const len = String(row[keys[i]] ?? "").length;
      if (len > maxLen) maxLen = len;
    }
    col.width = Math.min(48, Math.max(12, maxLen + 3));
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
