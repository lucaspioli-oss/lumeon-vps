import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { resolveBarcode } from "@/server/meals/barcodeResolve";
import { recordBarcodeFoodUsage } from "@/server/meals/foodLibrary";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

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

    // Precedência: override pessoal → catálogo global → OpenFoodFacts.
    const resolved = await resolveBarcode(session.user.id, cleanBarcode);

    if (!resolved) {
      return NextResponse.json(
        {
          ok: false,
          error: "estimate_failed",
          details: "Produto não encontrado neste código de barras",
          notFound: true,
        },
        { status: 404 }
      );
    }

    // Alimenta o filtro "Recentes" da biblioteca (helper nunca lança).
    await recordBarcodeFoodUsage(session.user.id, resolved.product);

    return NextResponse.json({ ok: true, result: resolved.result, product: resolved.product });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao buscar produto";
    console.error("[EstimateBarcode] Error:", message);
    return NextResponse.json(
      { ok: false, error: "estimate_failed", details: message },
      { status: 500 }
    );
  }
}
