import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { estimateFromBarcode } from "@/server/meals/estimateFromBarcode";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { barcode } = body;

    if (!barcode || typeof barcode !== "string") {
      return NextResponse.json(
        { ok: false, error: "invalid_input", details: "Código de barras é obrigatório" },
        { status: 400 }
      );
    }

    const cleanBarcode = barcode.trim();

    if (!/^\d{8,14}$/.test(cleanBarcode)) {
      return NextResponse.json(
        { ok: false, error: "invalid_input", details: "Código de barras inválido" },
        { status: 400 }
      );
    }

    const result = await estimateFromBarcode(cleanBarcode);

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao buscar produto";
    const notFound = message.includes("não encontrado") || message.includes("sem dados nutricionais");
    console.error("[EstimateBarcode] Error:", message);
    return NextResponse.json(
      { ok: false, error: "estimate_failed", details: message, notFound },
      { status: notFound ? 404 : 500 }
    );
  }
}
