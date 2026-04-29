import OpenAI from "openai";
import type { ParsedSheet } from "./import-parser";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export interface ClassifiedGroup {
  module: "financas" | "habitos" | "tarefas" | "refeicoes" | "agua" | "eventos";
  confidence: number;
  rowCount: number;
  sheetName: string;
  columnMapping: Record<string, string>;
  samplePreview: string[];
  dateRange?: string;
}

export interface ClassificationResult {
  groups: ClassifiedGroup[];
  unclassifiedCount: number;
  totalRows: number;
}

const SYSTEM_PROMPT = `Voce e um classificador de dados para o app Lumeon. O usuario esta migrando dados de outros apps/planilhas.

Modulos disponiveis no Lumeon:
- financas: transacoes financeiras (data, descricao, valor, categoria). Tipos: "income" ou "expense".
- habitos: habitos recorrentes com historico (nome do habito, datas em que foi completado, frequencia).
- tarefas: tarefas/to-dos (titulo, status/concluida, prioridade, data, descricao).
- refeicoes: registros alimentares (descricao da refeicao, calorias, proteina, carboidratos, gordura, data, tipo: cafe/almoco/janta/lanche).
- agua: registros de ingestao de agua (quantidade em ml, data).
- eventos: compromissos/agenda (titulo, data inicio, hora inicio, data fim, hora fim, descricao).

REGRAS:
1. Analise os headers e as primeiras linhas de cada sheet.
2. Classifique cada sheet (ou bloco de dados dentro da sheet) em UM dos modulos acima.
3. Se uma sheet tem dados mistos, separe em blocos por modulo.
4. Mapeie cada coluna do arquivo para o campo correto do modulo.
5. Para financas, detecte se o valor e positivo (income) ou negativo (expense).
6. Para datas, identifique o formato usado (DD/MM/YYYY, YYYY-MM-DD, MM/DD/YYYY, etc).
7. Se nao conseguir classificar, marque como "unclassified" com o motivo.

Responda SEMPRE em JSON valido com esta estrutura:
{
  "groups": [
    {
      "module": "financas",
      "confidence": 0.95,
      "rowCount": 523,
      "sheetName": "Sheet1",
      "columnMapping": {
        "date": "Data",
        "description": "Descricao",
        "amount": "Valor",
        "category": "Categoria",
        "type_rule": "negativo=expense, positivo=income"
      },
      "samplePreview": ["15/01 Supermercado -R$189", "16/01 Salario +R$5000"],
      "dateRange": "Jan-Mar 2026",
      "dateFormat": "DD/MM/YYYY"
    }
  ],
  "unclassifiedCount": 3,
  "unclassifiedReason": "Colunas sem padrao reconhecivel"
}`;

export async function classifySheets(sheets: ParsedSheet[]): Promise<ClassificationResult> {
  // Monta o sample para a IA (headers + primeiras 30 linhas de cada sheet)
  const sampleText = sheets.map(sheet => {
    const sample = sheet.rows.slice(0, 30);
    const lines = [
      `=== Sheet: "${sheet.name}" (${sheet.totalRows} linhas) ===`,
      `Headers: ${sheet.headers.join(" | ")}`,
      ...sample.map((row, i) => `Linha ${i + 1}: ${row.join(" | ")}`),
    ];
    return lines.join("\n");
  }).join("\n\n");

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0.1,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `Analise e classifique estes dados:\n\n${sampleText}` },
    ],
  });

  const content = response.choices[0]?.message?.content;
  if (!content) throw new Error("IA nao retornou resposta");

  const result = JSON.parse(content);
  const totalRows = sheets.reduce((sum, s) => sum + s.totalRows, 0);

  return {
    groups: (result.groups || []).map((g: ClassifiedGroup) => ({
      ...g,
      rowCount: g.rowCount || 0,
    })),
    unclassifiedCount: result.unclassifiedCount || 0,
    totalRows,
  };
}
