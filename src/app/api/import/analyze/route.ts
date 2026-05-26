import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { parseFile } from "@/lib/import-parser";
import { classifySheets } from "@/lib/import-classifier";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const pastedText = formData.get("text") as string | null;

    if (!file && !pastedText) {
      return NextResponse.json({ error: "Nenhum arquivo ou texto enviado" }, { status: 400 });
    }

    let parsed;
    if (file) {
      const buffer = Buffer.from(await file.arrayBuffer());
      if (buffer.length > 10 * 1024 * 1024) {
        return NextResponse.json({ error: "Arquivo muito grande (max 10MB)" }, { status: 400 });
      }
      parsed = await parseFile(buffer, file.name);
    } else {
      // Texto colado (Notion, Google Sheets)
      const buffer = Buffer.from(pastedText!, "utf-8");
      parsed = await parseFile(buffer, "pasted.txt");
    }

    if (parsed.sheets.length === 0 || parsed.sheets.every(s => s.rows.length === 0)) {
      return NextResponse.json({ error: "Nenhum dado encontrado no arquivo" }, { status: 400 });
    }

    // Limita a 5000 linhas totais
    const totalRows = parsed.sheets.reduce((sum, s) => sum + s.totalRows, 0);
    if (totalRows > 5000) {
      return NextResponse.json({ error: `Arquivo muito grande (${totalRows} linhas). Maximo permitido: 5000.` }, { status: 400 });
    }

    // Classifica com IA
    const classification = await classifySheets(parsed.sheets);

    // Retorna resultado com os dados raw para o execute usar
    return NextResponse.json({
      classification,
      sheets: parsed.sheets.map(s => ({
        name: s.name,
        headers: s.headers,
        totalRows: s.totalRows,
        // Envia todas as linhas para o execute poder processar
        rows: s.rows,
      })),
      format: parsed.format,
    });
  } catch (error) {
    console.error("[import/analyze] Error:", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Erro ao analisar arquivo",
    }, { status: 500 });
  }
}
