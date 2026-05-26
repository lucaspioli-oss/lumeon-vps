export interface ParsedSheet {
  name: string;
  headers: string[];
  rows: string[][];
  totalRows: number;
}

export interface ParseResult {
  sheets: ParsedSheet[];
  format: string;
}

/** Parseia arquivo (Buffer) de qualquer formato suportado */
export async function parseFile(buffer: Buffer, fileName: string): Promise<ParseResult> {
  const ext = fileName.toLowerCase().split(".").pop() || "";

  if (ext === "csv" || ext === "tsv") {
    return parseCsv(buffer.toString("utf-8"), ext === "tsv" ? "\t" : undefined);
  }
  if (ext === "xlsx" || ext === "xls") {
    return parseExcel(buffer);
  }
  if (ext === "json") {
    return parseJson(buffer.toString("utf-8"));
  }
  // Fallback: trata como texto (tab ou comma separated)
  return parseCsv(buffer.toString("utf-8"));
}

function parseCsv(text: string, forceSep?: string): ParseResult {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (lines.length === 0) return { sheets: [], format: "csv" };

  // Detecta separador
  const sep = forceSep || detectSeparator(lines[0]);
  const headers = splitLine(lines[0], sep);
  const rows = lines.slice(1).map(l => splitLine(l, sep));

  return {
    sheets: [{ name: "Dados", headers, rows, totalRows: rows.length }],
    format: "csv",
  };
}

async function parseExcel(buffer: Buffer): Promise<ParseResult> {
  // eslint-disable-next-line no-eval
  const XLSX = eval('require')("xlsx") as typeof import("xlsx");
  // cellDates: converte serial numbers em Date nativos
  // raw: false força formatação textual (datas formatadas, valores legíveis)
  const wb = XLSX.read(buffer, { type: "buffer", cellDates: true, cellNF: false, cellText: false });
  const sheets: ParsedSheet[] = [];

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const data: unknown[][] = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: "",
      raw: false,
      dateNF: "yyyy-mm-dd",
    });
    if (data.length === 0) continue;

    const headers = (data[0] as unknown[]).map(h => String(h ?? "").trim());
    const rows = data.slice(1).map(row =>
      (row as unknown[]).map(cell => {
        if (cell instanceof Date) {
          // XLSX armazena datas em UTC; usa componentes UTC para evitar drift por timezone do servidor
          const y = cell.getUTCFullYear();
          const m = String(cell.getUTCMonth() + 1).padStart(2, "0");
          const d = String(cell.getUTCDate()).padStart(2, "0");
          return `${y}-${m}-${d}`;
        }
        return String(cell ?? "").trim();
      })
    );

    // Remove linhas completamente vazias
    const filteredRows = rows.filter(r => r.some(cell => cell !== ""));

    sheets.push({ name: sheetName, headers, rows: filteredRows, totalRows: filteredRows.length });
  }

  return { sheets, format: "xlsx" };
}

function parseJson(text: string): ParseResult {
  const data = JSON.parse(text);

  // Array de objetos
  if (Array.isArray(data) && data.length > 0 && typeof data[0] === "object") {
    const headers = [...new Set(data.flatMap(item => Object.keys(item)))];
    const rows = data.map(item => headers.map(h => String(item[h] ?? "")));
    return {
      sheets: [{ name: "Dados", headers, rows, totalRows: rows.length }],
      format: "json",
    };
  }

  // Objeto com arrays (ex: { financas: [...], habitos: [...] })
  if (typeof data === "object" && !Array.isArray(data)) {
    const sheets: ParsedSheet[] = [];
    for (const [key, value] of Object.entries(data)) {
      if (Array.isArray(value) && value.length > 0 && typeof value[0] === "object") {
        const headers = [...new Set((value as Record<string, unknown>[]).flatMap(item => Object.keys(item)))];
        const rows = (value as Record<string, unknown>[]).map(item => headers.map(h => String(item[h] ?? "")));
        sheets.push({ name: key, headers, rows, totalRows: rows.length });
      }
    }
    return { sheets, format: "json" };
  }

  return { sheets: [], format: "json" };
}

function detectSeparator(line: string): string {
  const semicolons = (line.match(/;/g) || []).length;
  const commas = (line.match(/,/g) || []).length;
  const tabs = (line.match(/\t/g) || []).length;
  if (tabs >= semicolons && tabs >= commas) return "\t";
  if (semicolons >= commas) return ";";
  return ",";
}

function splitLine(line: string, sep: string): string[] {
  // Simples split que respeita aspas
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (const ch of line) {
    if (ch === '"') { inQuotes = !inQuotes; continue; }
    if (ch === sep && !inQuotes) { result.push(current.trim()); current = ""; continue; }
    current += ch;
  }
  result.push(current.trim());
  return result;
}
