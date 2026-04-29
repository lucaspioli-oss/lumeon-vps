// Testa o fluxo de importação com um CSV misto (finanças + tarefas + hábitos)
import { readFileSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Cria CSV de teste com dados mistos
const csv = `data;descricao;valor;categoria;tipo
15/01/2026;Supermercado Extra;-189.50;Alimentacao;expense
16/01/2026;Salario;5000.00;Salario;income
17/01/2026;Uber;-23.90;Transporte;expense
18/01/2026;Netflix;-39.90;Entretenimento;expense
19/01/2026;Farmacia;-67.80;Saude;expense`;

writeFileSync(join(__dirname, "test-import.csv"), csv);
console.log("CSV de teste criado em scripts/test-import.csv");
console.log("\nPara testar:");
console.log("1. Acesse lumeonapp.com/settings");
console.log("2. Clique em 'Importar'");
console.log("3. Selecione o arquivo test-import.csv");
console.log("4. Verifique a classificação");
console.log("5. Confirme a importação");

// Testa o parser diretamente
const { parseFile } = await import("../src/lib/import-parser.ts");
const buffer = Buffer.from(csv, "utf-8");
const parsed = await parseFile(buffer, "test.csv");
console.log("\n=== Parser Output ===");
console.log("Sheets:", parsed.sheets.length);
console.log("Headers:", parsed.sheets[0]?.headers);
console.log("Rows:", parsed.sheets[0]?.totalRows);
console.log("First row:", parsed.sheets[0]?.rows[0]);
