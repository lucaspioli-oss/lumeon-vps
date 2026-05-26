import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { loadPartnershipConfig, savePartnershipConfig } from "@/lib/admin-partnership";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user?.email || !isAdmin(session.user.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const config = await loadPartnershipConfig();
  return NextResponse.json(config);
}

export async function PUT(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.email || !isAdmin(session.user.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = await request.json();
    const patch: Parameters<typeof savePartnershipConfig>[0] = {};
    if (typeof body.partnerEmail === "string") patch.partnerEmail = body.partnerEmail;
    if (typeof body.startedAt === "string") patch.startedAt = body.startedAt;
    if (typeof body.userCutoff === "string") patch.userCutoff = body.userCutoff;
    if (body.splitPct != null && !Number.isNaN(Number(body.splitPct))) {
      const pct = Number(body.splitPct);
      if (pct < 0 || pct > 100) {
        return NextResponse.json({ error: "splitPct must be 0-100" }, { status: 400 });
      }
      patch.splitPct = pct;
    }
    const updated = await savePartnershipConfig(patch);
    return NextResponse.json(updated);
  } catch (error) {
    console.error("[api/admin/partnership/settings] error:", error);
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
}
