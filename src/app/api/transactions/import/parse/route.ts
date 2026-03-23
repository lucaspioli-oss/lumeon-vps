import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseStatement } from "@/lib/statement-parser";
import { classifyImportedTransactions } from "@/lib/ai-classify-import";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  // Check if user has active Pluggy connection
  const pluggyItem = await prisma.pluggyItem.findFirst({
    where: { userId, status: { not: "DISCONNECTED" } },
  });

  if (pluggyItem) {
    return NextResponse.json(
      { error: "Você já tem Open Finance conectado. As transações são importadas automaticamente." },
      { status: 400 }
    );
  }

  let body: { file: string; fileName: string; mimeType: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  const { file, fileName, mimeType } = body;

  if (!file || !fileName) {
    return NextResponse.json({ error: "Arquivo obrigatório" }, { status: 400 });
  }

  // Check file size (base64 is ~33% larger than binary)
  const estimatedSize = (file.length * 3) / 4;
  if (estimatedSize > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "Arquivo muito grande (máximo 5MB)" }, { status: 400 });
  }

  try {
    // Parse the file
    const parseResult = await parseStatement(file, fileName, mimeType);

    if (parseResult.transactions.length === 0) {
      return NextResponse.json({
        transactions: [],
        format: parseResult.format,
        bankName: parseResult.bankName,
        warnings: parseResult.warnings.length > 0
          ? parseResult.warnings
          : ["Nenhuma transação encontrada no arquivo"],
      });
    }

    // Log AI usage for PDF parsing
    const pdfUsage = (parseResult as { _usage?: { inputTokens: number; outputTokens: number } })._usage;
    if (pdfUsage && (pdfUsage.inputTokens > 0 || pdfUsage.outputTokens > 0)) {
      await prisma.aiUsageLog.create({
        data: {
          userId,
          type: "statement_parse",
          inputTokens: pdfUsage.inputTokens,
          outputTokens: pdfUsage.outputTokens,
          costCents: ((pdfUsage.inputTokens * 0.15 + pdfUsage.outputTokens * 0.6) / 1_000_000) * 100,
          metadata: { format: "pdf", fileName },
        },
      });
    }

    // Classify transactions
    const classified = await classifyImportedTransactions(userId, parseResult.transactions);

    // Log classification AI usage
    if (classified.usage.inputTokens > 0 || classified.usage.outputTokens > 0) {
      await prisma.aiUsageLog.create({
        data: {
          userId,
          type: "statement_classify",
          inputTokens: classified.usage.inputTokens,
          outputTokens: classified.usage.outputTokens,
          costCents: ((classified.usage.inputTokens * 0.15 + classified.usage.outputTokens * 0.6) / 1_000_000) * 100,
          metadata: { count: classified.transactions.length },
        },
      });
    }

    return NextResponse.json({
      transactions: classified.transactions,
      format: parseResult.format,
      bankName: parseResult.bankName,
      warnings: parseResult.warnings,
    });
  } catch (error) {
    console.error("[import/parse] Error:", error);
    return NextResponse.json({ error: "Erro ao processar arquivo" }, { status: 500 });
  }
}
