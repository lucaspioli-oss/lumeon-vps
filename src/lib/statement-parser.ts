import { openai } from "@/lib/openai";



export interface ParsedTransaction {
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // positive = income, negative = expense
  type: "income" | "expense";
}

export interface ParseResult {
  transactions: ParsedTransaction[];
  format: "csv" | "ofx" | "pdf";
  bankName: string | null;
  warnings: string[];
}

// ── CSV Bank Detection ──

interface CsvBankConfig {
  name: string;
  headerMatch: RegExp;
  dateCol: number;
  descCol: number;
  amountCol: number;
  // Some banks have separate credit/debit columns
  creditCol?: number;
  separator: "," | ";";
  dateFormat: "DD/MM/YYYY" | "YYYY-MM-DD" | "DD/MM/YY";
  skipRows: number; // rows to skip before data (after header)
  invertSign?: boolean; // Nubank: negative = expense but value shown positive
}

const CSV_BANKS: CsvBankConfig[] = [
  {
    name: "Nubank",
    headerMatch: /Data,Valor,Identificador,Descrição/i,
    dateCol: 0,
    amountCol: 1,
    descCol: 3,
    separator: ",",
    dateFormat: "YYYY-MM-DD",
    skipRows: 0,
  },
  {
    name: "Nubank Fatura",
    headerMatch: /date,title,amount/i,
    dateCol: 0,
    amountCol: 2,
    descCol: 1,
    separator: ",",
    dateFormat: "YYYY-MM-DD",
    skipRows: 0,
    invertSign: true,
  },
  {
    name: "Itaú",
    headerMatch: /data;hist[oó]rico;valor/i,
    dateCol: 0,
    descCol: 1,
    amountCol: 2,
    separator: ";",
    dateFormat: "DD/MM/YYYY",
    skipRows: 0,
  },
  {
    name: "Bradesco",
    headerMatch: /Data;Hist[oó]rico;Valor/i,
    dateCol: 0,
    descCol: 1,
    amountCol: 2,
    separator: ";",
    dateFormat: "DD/MM/YYYY",
    skipRows: 0,
  },
  {
    name: "Inter",
    headerMatch: /Data Lançamento;Histórico;Descrição;Valor;Saldo/i,
    dateCol: 0,
    descCol: 2,
    amountCol: 3,
    separator: ";",
    dateFormat: "DD/MM/YYYY",
    skipRows: 0,
  },
  {
    name: "C6 Bank",
    headerMatch: /Data da Transação;Descrição;Tipo de Transação;Valor/i,
    dateCol: 0,
    descCol: 1,
    amountCol: 3,
    separator: ";",
    dateFormat: "DD/MM/YYYY",
    skipRows: 0,
  },
  {
    name: "BTG",
    headerMatch: /Data;Descri[çc][aã]o;Valor/i,
    dateCol: 0,
    descCol: 1,
    amountCol: 2,
    separator: ";",
    dateFormat: "DD/MM/YYYY",
    skipRows: 0,
  },
];

function parseDate(dateStr: string, format: CsvBankConfig["dateFormat"]): string {
  dateStr = dateStr.trim();
  if (format === "YYYY-MM-DD") {
    // Already in correct format
    return dateStr.slice(0, 10);
  }
  if (format === "DD/MM/YYYY") {
    const [d, m, y] = dateStr.split("/");
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  if (format === "DD/MM/YY") {
    const [d, m, y] = dateStr.split("/");
    const fullYear = parseInt(y) > 50 ? `19${y}` : `20${y}`;
    return `${fullYear}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return dateStr;
}

function parseAmount(raw: string): number {
  // Handle Brazilian format: "1.234,56" or "-1.234,56"
  let cleaned = raw.trim().replace(/["\s]/g, "");

  // Detect Brazilian format (comma as decimal separator)
  if (/\d\.\d{3}/.test(cleaned) || /,\d{2}$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  }

  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function splitCsvLine(line: string, sep: "," | ";"): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === sep && !inQuotes) {
      result.push(current.replace(/^"|"$/g, "").trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.replace(/^"|"$/g, "").trim());
  return result;
}

export function parseCSV(content: string): ParseResult {
  const lines = content.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) {
    return { transactions: [], format: "csv", bankName: null, warnings: ["Arquivo vazio ou sem transações"] };
  }

  // Try to detect bank from first few lines
  let bank: CsvBankConfig | null = null;
  for (const line of lines.slice(0, 3)) {
    for (const b of CSV_BANKS) {
      if (b.headerMatch.test(line)) {
        bank = b;
        break;
      }
    }
    if (bank) break;
  }

  if (!bank) {
    // Fallback: generic CSV — try to auto-detect columns
    return parseGenericCSV(lines);
  }

  // Find header line index
  let headerIdx = 0;
  for (let i = 0; i < Math.min(lines.length, 5); i++) {
    if (bank.headerMatch.test(lines[i])) {
      headerIdx = i;
      break;
    }
  }

  const dataStart = headerIdx + 1 + bank.skipRows;
  const transactions: ParsedTransaction[] = [];
  const warnings: string[] = [];

  for (let i = dataStart; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], bank.separator);
    const dateStr = cols[bank.dateCol];
    const desc = cols[bank.descCol];
    let rawAmount = cols[bank.amountCol];

    if (!dateStr || !desc || !rawAmount) continue;

    // Skip rows that don't start with a date
    if (!/\d/.test(dateStr.charAt(0))) continue;

    let amount = parseAmount(rawAmount);
    if (amount === 0) continue;

    if (bank.invertSign) {
      amount = -amount;
    }

    const type = amount >= 0 ? "income" : "expense";

    transactions.push({
      date: parseDate(dateStr, bank.dateFormat),
      description: desc.trim(),
      amount: Math.abs(amount),
      type,
    });
  }

  if (transactions.length === 0) {
    warnings.push("Nenhuma transação encontrada no arquivo");
  }

  return { transactions, format: "csv", bankName: bank.name, warnings };
}

function parseGenericCSV(lines: string[]): ParseResult {
  // Try to detect separator and columns from first line
  const sep = lines[0].includes(";") ? ";" as const : "," as const;
  const header = splitCsvLine(lines[0], sep).map((h) => h.toLowerCase());

  // Find date, description, and amount columns
  const dateIdx = header.findIndex((h) => /data|date/.test(h));
  const descIdx = header.findIndex((h) => /descri|title|hist|memo|name/.test(h));
  const amountIdx = header.findIndex((h) => /valor|amount|value/.test(h));

  if (dateIdx === -1 || amountIdx === -1) {
    return { transactions: [], format: "csv", bankName: null, warnings: ["Não foi possível identificar as colunas do CSV. Esperado: Data, Descrição, Valor."] };
  }

  const dIdx = descIdx >= 0 ? descIdx : (dateIdx === 0 ? 1 : 0);
  const transactions: ParsedTransaction[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], sep);
    const dateStr = cols[dateIdx];
    const desc = cols[dIdx] || "";
    const rawAmount = cols[amountIdx];

    if (!dateStr || !rawAmount) continue;
    if (!/\d/.test(dateStr.charAt(0))) continue;

    const amount = parseAmount(rawAmount);
    if (amount === 0) continue;

    // Auto-detect date format
    let date: string;
    if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
      date = dateStr.slice(0, 10);
    } else if (/^\d{2}\/\d{2}\/\d{4}/.test(dateStr)) {
      date = parseDate(dateStr, "DD/MM/YYYY");
    } else if (/^\d{2}\/\d{2}\/\d{2}$/.test(dateStr)) {
      date = parseDate(dateStr, "DD/MM/YY");
    } else {
      continue;
    }

    const type = amount >= 0 ? "income" : "expense";
    transactions.push({ date, description: desc.trim(), amount: Math.abs(amount), type });
  }

  return {
    transactions,
    format: "csv",
    bankName: "Desconhecido",
    warnings: transactions.length === 0 ? ["Nenhuma transação encontrada"] : [],
  };
}

// ── OFX/QFX Parser ──

export function parseOFX(content: string): ParseResult {
  const transactions: ParsedTransaction[] = [];
  const warnings: string[] = [];

  // Extract bank name from <ORG> tag
  const orgMatch = content.match(/<ORG>([^<\n]+)/);
  const bankName = orgMatch ? orgMatch[1].trim() : null;

  // Extract all STMTTRN blocks
  const txRegex = /<STMTTRN>([\s\S]*?)(<\/STMTTRN>|(?=<STMTTRN>|<\/BANKTRANLIST>|<\/STMTTRNRS>))/gi;
  let match;

  while ((match = txRegex.exec(content)) !== null) {
    const block = match[1];

    const dateMatch = block.match(/<DTPOSTED>(\d{8})/);
    const amountMatch = block.match(/<TRNAMT>([^<\n]+)/);
    const nameMatch = block.match(/<NAME>([^<\n]+)/);
    const memoMatch = block.match(/<MEMO>([^<\n]+)/);

    if (!dateMatch || !amountMatch) continue;

    const dateRaw = dateMatch[1]; // YYYYMMDD
    const date = `${dateRaw.slice(0, 4)}-${dateRaw.slice(4, 6)}-${dateRaw.slice(6, 8)}`;

    const amount = parseFloat(amountMatch[1].trim().replace(",", "."));
    if (isNaN(amount) || amount === 0) continue;

    const description = (nameMatch ? nameMatch[1].trim() : memoMatch ? memoMatch[1].trim() : "Sem descrição");
    const type = amount >= 0 ? "income" : "expense";

    transactions.push({ date, description, amount: Math.abs(amount), type });
  }

  if (transactions.length === 0) {
    warnings.push("Nenhuma transação encontrada no arquivo OFX");
  }

  return { transactions, format: "ofx", bankName, warnings };
}

// ── PDF Parser (Responses API + gpt-4.1-mini) ──
//
// PDFs são enviados como `input_file` (base64) na Responses API.
// `chat.completions` com `image_url` NÃO aceita PDFs — só PNG/JPG/WebP/GIF.

const PDF_SYSTEM_PROMPT = `Você é um extrator de transações de extratos bancários e faturas de cartão em PDF.
Extraia TODAS as transações e retorne um JSON array.
Cada transação deve ter: date (YYYY-MM-DD), description (texto original), amount (número positivo), type ("income" ou "expense").
- Compras, débitos, pagamentos de fatura → type: "expense"
- Depósitos, créditos, estornos, salários → type: "income"
- Ignore linhas de saldo, totais e cabeçalhos
- Use a data efetiva da transação (não a data de fechamento)
- Responda APENAS o JSON array, sem markdown, sem explicação`;

export async function parsePDF(base64: string, fileName = "extrato.pdf"): Promise<ParseResult> {
  const warnings: string[] = ["PDF processado via IA — confira os valores extraídos antes de importar"];
  let inputTokens = 0;
  let outputTokens = 0;
  let rawText = "";

  try {
    const response = await openai.responses.create({
      model: "gpt-4.1-mini",
      temperature: 0.1,
      max_output_tokens: 4096,
      instructions: PDF_SYSTEM_PROMPT,
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_file",
              filename: fileName,
              file_data: `data:application/pdf;base64,${base64}`,
            },
            {
              type: "input_text",
              text: "Extraia todas as transações deste extrato/fatura bancária.",
            },
          ],
        },
      ],
    });

    inputTokens = response.usage?.input_tokens ?? 0;
    outputTokens = response.usage?.output_tokens ?? 0;
    rawText = response.output_text?.trim() ?? "";
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[parsePDF] OpenAI error:", msg);
    warnings.push("Não foi possível ler o PDF (a IA recusou o arquivo). Tente CSV ou OFX se possível.");
    return {
      transactions: [],
      format: "pdf",
      bankName: null,
      warnings,
      _usage: { inputTokens, outputTokens },
    } as ParseResult & { _usage: { inputTokens: number; outputTokens: number } };
  }

  let transactions: ParsedTransaction[] = [];
  try {
    const cleaned = rawText
      .replace(/^```json?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const jsonStart = cleaned.indexOf("[");
    const jsonEnd = cleaned.lastIndexOf("]");
    const sliced = jsonStart >= 0 && jsonEnd > jsonStart ? cleaned.slice(jsonStart, jsonEnd + 1) : cleaned || "[]";

    const parsed = JSON.parse(sliced) as Array<{
      date: string;
      description: string;
      amount: number;
      type: string;
    }>;

    transactions = parsed
      .filter((t) => t && t.date && typeof t.amount === "number" && t.description)
      .map((t) => ({
        date: t.date,
        description: String(t.description).trim(),
        amount: Math.abs(t.amount),
        type: t.type === "income" ? ("income" as const) : ("expense" as const),
      }));
  } catch (err) {
    console.error("[parsePDF] JSON parse error:", err instanceof Error ? err.message : err);
    warnings.push("A IA não retornou transações em formato válido. Tente outro formato (CSV ou OFX).");
  }

  return {
    transactions,
    format: "pdf",
    bankName: null,
    warnings,
    _usage: { inputTokens, outputTokens },
  } as ParseResult & { _usage: { inputTokens: number; outputTokens: number } };
}

// ── Main Entry Point ──

export async function parseStatement(
  base64: string,
  fileName: string,
  mimeType: string
): Promise<ParseResult & { _usage?: { inputTokens: number; outputTokens: number } }> {
  const ext = fileName.toLowerCase().split(".").pop() || "";

  if (ext === "ofx" || ext === "qfx") {
    const content = Buffer.from(base64, "base64").toString("utf-8");
    return parseOFX(content);
  }

  if (ext === "csv") {
    const content = Buffer.from(base64, "base64").toString("utf-8");
    return parseCSV(content);
  }

  if (ext === "pdf" || mimeType === "application/pdf") {
    return parsePDF(base64, fileName);
  }

  return {
    transactions: [],
    format: "csv",
    bankName: null,
    warnings: [`Formato não suportado: .${ext}. Use CSV, OFX ou PDF.`],
  };
}
