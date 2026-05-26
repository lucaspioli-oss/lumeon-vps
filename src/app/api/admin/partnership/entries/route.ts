import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isPartnershipMember, LEDGER_TYPES, type LedgerType } from "@/lib/admin-partnership";

export const dynamic = "force-dynamic";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isLedgerType(v: unknown): v is LedgerType {
  return typeof v === "string" && (LEDGER_TYPES as readonly string[]).includes(v);
}

export async function GET() {
  const session = await auth();
  const email = session?.user?.email;
  if (!email || !(await isPartnershipMember(email))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rows = await prisma.partnershipLedger.findMany({ orderBy: { date: "desc" } });
  return NextResponse.json({
    entries: rows.map((e) => ({
      id: e.id,
      type: e.type,
      amountBrl: e.amountCents / 100,
      date: e.date,
      description: e.description,
      category: e.category,
      paymentMethod: e.paymentMethod,
      createdAt: e.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: NextRequest) {
  const session = await auth();
  const email = session?.user?.email;
  if (!email || !(await isPartnershipMember(email))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    if (!isLedgerType(body.type)) {
      return NextResponse.json({ error: "type inválido" }, { status: 400 });
    }
    const amountBrl = Number(body.amountBrl);
    if (!Number.isFinite(amountBrl) || amountBrl <= 0) {
      return NextResponse.json({ error: "amountBrl deve ser > 0" }, { status: 400 });
    }
    const date = String(body.date ?? "");
    if (!ISO_DATE.test(date)) {
      return NextResponse.json({ error: "date deve estar no formato YYYY-MM-DD" }, { status: 400 });
    }
    const description = body.description != null ? String(body.description).slice(0, 500) : null;
    const category = body.category != null ? String(body.category).slice(0, 60) : null;
    const paymentMethod = body.paymentMethod != null ? String(body.paymentMethod).slice(0, 30) : null;

    const created = await prisma.partnershipLedger.create({
      data: {
        type: body.type,
        amountCents: Math.round(amountBrl * 100),
        date,
        description,
        category,
        paymentMethod,
      },
    });

    return NextResponse.json({
      id: created.id,
      type: created.type,
      amountBrl: created.amountCents / 100,
      date: created.date,
      description: created.description,
      category: created.category,
      paymentMethod: created.paymentMethod,
      createdAt: created.createdAt.toISOString(),
    });
  } catch (error) {
    console.error("[api/admin/partnership/entries POST] error:", error);
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const session = await auth();
  const email = session?.user?.email;
  if (!email || !(await isPartnershipMember(email))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id é obrigatório" }, { status: 400 });

  try {
    await prisma.partnershipLedger.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/admin/partnership/entries DELETE] error:", error);
    return NextResponse.json({ error: "Não foi possível remover" }, { status: 400 });
  }
}
