import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { usernameSchema, isUsernameReserved } from "@/lib/validations/social";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const username = searchParams.get("username")?.toLowerCase().trim();

  if (!username) {
    return NextResponse.json({ available: false, reason: "Username obrigatório" });
  }

  // Validate format
  const parsed = usernameSchema.safeParse(username);
  if (!parsed.success) {
    return NextResponse.json({
      available: false,
      reason: parsed.error.errors[0]?.message || "Username inválido",
    });
  }

  // Check reserved
  if (isUsernameReserved(username)) {
    return NextResponse.json({ available: false, reason: "Este username é reservado" });
  }

  // Check database
  const existing = await prisma.user.findUnique({
    where: { username },
    select: { id: true },
  });

  return NextResponse.json({
    available: !existing,
    reason: existing ? "Este username já está em uso" : undefined,
  });
}
