import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { invalidateCacheEntries } from "@/lib/admin-revenue-cache";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.email || !isAdmin(session.user.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const allowed = ["tax_rate", "other_costs_monthly"];

  await Promise.all(
    Object.entries(body)
      .filter(([key]) => allowed.includes(key))
      .map(([key, value]) =>
        prisma.adminConfig.upsert({
          where: { key },
          create: { key, value: String(value) },
          update: { value: String(value) },
        })
      )
  );

  await invalidateCacheEntries("period:*", "global");
  return NextResponse.json({ ok: true });
}
