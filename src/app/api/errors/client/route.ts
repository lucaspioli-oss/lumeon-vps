import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { message, stack, page, browser, appVersion } = body;

    if (!message || typeof message !== "string") {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    // Pega userId se estiver logado (não obrigatório)
    let userId: string | null = null;
    try {
      const session = await auth();
      userId = session?.user?.id ?? null;
    } catch { /* session opcional */ }

    await prisma.clientError.create({
      data: {
        message: String(message).slice(0, 500),
        stack: stack ? String(stack).slice(0, 5000) : null,
        page: String(page || "unknown").slice(0, 300),
        userId,
        browser: browser ? String(browser).slice(0, 200) : null,
        appVersion: appVersion ? String(appVersion).slice(0, 50) : null,
      },
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
