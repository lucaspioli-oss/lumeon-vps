import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { classifyTransactions } from "@/lib/ai-classify";

export async function POST() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const classified = await classifyTransactions(session.user.id);

    return NextResponse.json({ classified });
  } catch (error) {
    console.error("[classify] Error:", error);
    return NextResponse.json({ error: "Classification failed" }, { status: 500 });
  }
}
