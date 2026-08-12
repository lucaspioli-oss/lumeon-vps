import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { saveBarcodeProduct } from "@/server/meals/barcodeProductDb";
import { normalizeEstimateResult } from "@/server/meals/normalizeEstimateResult";
import { recordBarcodeFoodUsage } from "@/server/meals/foodLibrary";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;
    const session = planCheck.session;

    const body = await request.json();
    const { barcode, name, brand, servingSize, per100g, caloriesKcal, proteinG, carbsG, fatG } = body;

    if (!barcode || typeof barcode !== "string" || !/^\d{8,14}$/.test(barcode.trim())) {
      return NextResponse.json(
        { ok: false, error: "invalid_input", details: "Código de barras inválido" },
        { status: 400 }
      );
    }

    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return NextResponse.json(
        { ok: false, error: "invalid_input", details: "Nome do produto é obrigatório" },
        { status: 400 }
      );
    }

    const kcal = Math.round(Math.max(0, Number(caloriesKcal) || 0));
    const prot = Math.round(Math.max(0, Number(proteinG) || 0) * 10) / 10;
    const carbs = Math.round(Math.max(0, Number(carbsG) || 0) * 10) / 10;
    const fat = Math.round(Math.max(0, Number(fatG) || 0) * 10) / 10;

    if (kcal === 0 && prot === 0 && carbs === 0 && fat === 0) {
      return NextResponse.json(
        { ok: false, error: "invalid_input", details: "Dados nutricionais são obrigatórios" },
        { status: 400 }
      );
    }

    await saveBarcodeProduct({
      barcode: barcode.trim(),
      name: name.trim().slice(0, 200),
      brand: brand ? String(brand).trim().slice(0, 100) : undefined,
      servingSize: servingSize ? String(servingSize).trim().slice(0, 50) : undefined,
      per100g: !!per100g,
      caloriesKcal: kcal,
      proteinG: prot,
      carbsG: carbs,
      fatG: fat,
      userId: session.user.id,
    });

    // Produto recém-cadastrado pelo usuário também entra nos "Recentes".
    await recordBarcodeFoodUsage(session.user.id, {
      barcode: barcode.trim(),
      name: name.trim().slice(0, 200),
      brand: brand ? String(brand).trim().slice(0, 100) : null,
      servingSize: servingSize ? String(servingSize).trim().slice(0, 50) : null,
      per100g: !!per100g,
      caloriesKcal: kcal,
      proteinG: prot,
      carbsG: carbs,
      fatG: fat,
      source: "catalog",
    });

    const displayName = brand ? `${name.trim()} (${String(brand).trim()})` : name.trim();
    const portion = servingSize ? String(servingSize).trim() : per100g ? "100g" : "1 porção";

    let suggestedQuality: "healthy" | "ok" | "heavy" = "ok";
    if (kcal > 400) suggestedQuality = "heavy";
    else if (kcal < 200) suggestedQuality = "healthy";

    const result = normalizeEstimateResult({
      items: [
        {
          name: displayName,
          estimatedPortion: portion,
          caloriesKcal: kcal,
          macros: { proteinG: prot, carbsG: carbs, fatG: fat },
        },
      ],
      totals: {
        caloriesKcal: kcal,
        macros: { proteinG: prot, carbsG: carbs, fatG: fat },
      },
      suggestedQuality,
    });

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro ao salvar produto";
    console.error("[BarcodeProduct] Error:", message);
    return NextResponse.json(
      { ok: false, error: "save_failed", details: message },
      { status: 500 }
    );
  }
}
