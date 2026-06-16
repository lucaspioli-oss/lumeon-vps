import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";
import type { BarcodeProductDTO } from "@/server/meals/barcodeResolve";

// Cap do data URL base64 — foto da tabela (app envia comprimida ~maxWidth 1600).
// Padrão do projeto é base64 em coluna @db.Text (ver Message.imageUrl).
const MAX_PHOTO_CHARS = 2_000_000; // ~1.5MB

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
const round1 = (n: number) => Math.round(n * 10) / 10;
const optMicro = (v: unknown): number | null => {
  const n = num(v);
  return n === null ? null : round1(Math.max(0, n));
};
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

// POST /api/meals/nutrition-reports — report de correção + ajuste pessoal (premium).
// (a) cria NutritionReport pending com a foto; (b) upsert do UserBarcodeOverride.
// NUNCA toca BarcodeProduct (base global só muda via admin/resolve).
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const userId = result.session.user.id;

    const body = await request.json();

    const barcode = str(body?.barcode);
    if (!barcode || !/^\d{8,14}$/.test(barcode)) {
      return NextResponse.json({ ok: false, error: "Código de barras inválido" }, { status: 400 });
    }

    const name = str(body?.name);
    if (!name) {
      return NextResponse.json({ ok: false, error: "Nome é obrigatório" }, { status: 400 });
    }

    const photoBase64 = typeof body?.photoBase64 === "string" ? body.photoBase64 : "";
    if (!photoBase64.startsWith("data:image/")) {
      return NextResponse.json(
        { ok: false, error: "Foto da tabela é obrigatória (data URL de imagem)" },
        { status: 400 }
      );
    }
    if (photoBase64.length > MAX_PHOTO_CHARS) {
      return NextResponse.json(
        { ok: false, error: "Foto muito grande. Comprima antes de enviar." },
        { status: 400 }
      );
    }

    const proteinG = round1(Math.max(0, num(body?.proteinG) ?? 0));
    const carbsG = round1(Math.max(0, num(body?.carbsG) ?? 0));
    const fatG = round1(Math.max(0, num(body?.fatG) ?? 0));
    let caloriesKcal = num(body?.caloriesKcal);
    if (caloriesKcal === null || caloriesKcal <= 0) {
      caloriesKcal = Math.round(proteinG * 4 + carbsG * 4 + fatG * 9);
    } else {
      caloriesKcal = Math.round(caloriesKcal);
    }
    if (caloriesKcal <= 0 && proteinG <= 0 && carbsG <= 0 && fatG <= 0) {
      return NextResponse.json(
        { ok: false, error: "Informe ao menos uma macro ou calorias maior que 0" },
        { status: 400 }
      );
    }

    const brand = str(body?.brand);
    const servingSize = str(body?.servingSize);
    const per100g = body?.per100g === true;

    const reportData = {
      barcode,
      name,
      brand,
      servingSize,
      per100g,
      caloriesKcal,
      proteinG,
      carbsG,
      fatG,
      fiberG: optMicro(body?.fiberG),
      sugarG: optMicro(body?.sugarG),
      sodiumMg: optMicro(body?.sodiumMg),
      calciumMg: optMicro(body?.calciumMg),
      ironMg: optMicro(body?.ironMg),
    };

    const overrideData = { barcode, name, brand, servingSize, per100g, caloriesKcal, proteinG, carbsG, fatG };

    const [report] = await prisma.$transaction([
      prisma.nutritionReport.create({
        data: { ...reportData, photoUrl: photoBase64, status: "pending", userId },
      }),
      prisma.userBarcodeOverride.upsert({
        where: { userId_barcode: { userId, barcode } },
        create: { ...overrideData, userId },
        update: overrideData,
      }),
    ]);

    const product: BarcodeProductDTO = {
      barcode,
      name,
      brand,
      servingSize,
      per100g,
      caloriesKcal,
      proteinG,
      carbsG,
      fatG,
      source: "user_override",
      verified: false,
      personalOverride: true,
    };

    return NextResponse.json({ ok: true, reportId: report.id, product });
  } catch (error) {
    console.error("Error creating nutrition report:", error);
    return NextResponse.json({ ok: false, error: "report_failed" }, { status: 500 });
  }
}
