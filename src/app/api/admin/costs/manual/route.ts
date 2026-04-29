import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { invalidateCacheEntries } from "@/lib/admin-revenue-cache";

async function checkAdmin() {
  const session = await auth();
  if (!session?.user?.id) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { email: true },
  });
  return isAdmin(user?.email) ? user : null;
}

export async function GET() {
  try {
    if (!(await checkAdmin())) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const costs = await prisma.manualCost.findMany({
      orderBy: { date: "desc" },
    });

    return NextResponse.json({ costs });
  } catch (error) {
    console.error("[Manual Costs GET]", error);
    return NextResponse.json({ error: "Failed to fetch" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!(await checkAdmin())) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const { description, category, costCents, date, recurring, notes } = body;

    if (!description || !category || !costCents || !date) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    const validCategories = ["vps", "domain", "database", "storage", "service", "other"];
    if (!validCategories.includes(category)) {
      return NextResponse.json({ error: "Invalid category" }, { status: 400 });
    }

    const cost = await prisma.manualCost.create({
      data: {
        description,
        category,
        costCents: Math.round(Number(costCents)),
        date,
        recurring: Boolean(recurring),
        notes: notes || null,
      },
    });

    if (Boolean(recurring)) await invalidateCacheEntries("period:*", "global");
    return NextResponse.json({ cost }, { status: 201 });
  } catch (error) {
    console.error("[Manual Costs POST]", error);
    return NextResponse.json({ error: "Failed to create" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    if (!(await checkAdmin())) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const { id, description, category, costCents, notes } = body;

    if (!id || !description || !category || !costCents) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    const cost = await prisma.manualCost.update({
      where: { id },
      data: {
        description,
        category,
        costCents: Math.round(Number(costCents)),
        notes: notes || null,
      },
    });

    await invalidateCacheEntries("period:*", "global");
    return NextResponse.json({ cost });
  } catch (error) {
    console.error("[Manual Costs PUT]", error);
    return NextResponse.json({ error: "Failed to update" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    if (!(await checkAdmin())) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }

    await prisma.manualCost.delete({ where: { id } });
    await invalidateCacheEntries("period:*", "global");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[Manual Costs DELETE]", error);
    return NextResponse.json({ error: "Failed to delete" }, { status: 500 });
  }
}
