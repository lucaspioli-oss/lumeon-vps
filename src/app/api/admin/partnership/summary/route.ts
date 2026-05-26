import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { computePartnershipSummary, isPartnershipMember } from "@/lib/admin-partnership";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const session = await auth();
  const email = session?.user?.email;
  if (!email || !(await isPartnershipMember(email))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const sinceParam = searchParams.get("since");
  const untilParam = searchParams.get("until");
  const since = sinceParam ? new Date(`${sinceParam}T00:00:00`) : null;
  const until = untilParam ? new Date(`${untilParam}T23:59:59`) : null;

  try {
    const summary = await computePartnershipSummary({ since, until });
    return NextResponse.json(summary);
  } catch (error) {
    console.error("[api/admin/partnership/summary] error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
