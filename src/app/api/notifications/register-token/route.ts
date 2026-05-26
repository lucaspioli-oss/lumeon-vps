import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const ALLOWED_PLATFORMS = new Set(["ios", "android"]);

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  let body: { token?: unknown; platform?: unknown; deviceId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  const token = typeof body.token === "string" ? body.token.trim() : "";
  const platform = typeof body.platform === "string" ? body.platform : "";
  const deviceId = typeof body.deviceId === "string" ? body.deviceId.trim() : "";

  if (!token || !deviceId || !ALLOWED_PLATFORMS.has(platform)) {
    return NextResponse.json(
      { error: "Campos obrigatórios: token, platform (ios|android), deviceId" },
      { status: 400 }
    );
  }

  await prisma.deviceToken.upsert({
    where: { userId_deviceId: { userId, deviceId } },
    create: { userId, deviceId, token, platform },
    update: { token, platform, lastSeenAt: new Date() },
  });

  return NextResponse.json({ success: true });
}
