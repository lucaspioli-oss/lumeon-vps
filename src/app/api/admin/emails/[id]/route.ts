import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!isAdmin(session?.user?.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;
  const body = await request.json();

  const data: { read?: boolean; repliedAt?: Date | null } = {};
  if (typeof body.read === "boolean") data.read = body.read;
  if (body.replied === true) data.repliedAt = new Date();
  if (body.replied === false) data.repliedAt = null;

  const email = await prisma.inboundEmail.update({ where: { id }, data });
  return NextResponse.json(email);
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!isAdmin(session?.user?.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;
  await prisma.inboundEmail.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
