/**
 * GET /api/iap/account-token
 *
 * Devolve o `iapAppAccountToken` (UUID v4) que o app deve enviar no
 * `PurchaseParam.applicationUserName` em todo `buy()`. Esse token é a ponte
 * entre o webhook ASN v2 (que chega sem auth) e o `User` correspondente.
 *
 * Apple só aceita UUID v4 nesse campo; o `User.id` do Lumeon é CUID, então
 * mantemos um UUID dedicado em `User.iapAppAccountToken @unique`.
 *
 * Idempotente: chama várias vezes → mesmo token. Geração lazy na primeira call.
 */

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { iapEnabled } from "@/lib/feature-flags";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  if (!iapEnabled()) {
    return NextResponse.json(
      { error: "IAP disabled", code: "IAP_DISABLED" },
      { status: 503 }
    );
  }

  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { iapAppAccountToken: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  if (existing.iapAppAccountToken) {
    return NextResponse.json({ token: existing.iapAppAccountToken });
  }

  const token = crypto.randomUUID();

  try {
    await prisma.user.update({
      where: { id: userId },
      data: { iapAppAccountToken: token },
    });
    console.log(`[iap-account-token] generated user=${userId}`);
    return NextResponse.json({ token });
  } catch (err) {
    // P2002 = corrida com outro request paralelo do mesmo user. Re-lê.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const refreshed = await prisma.user.findUnique({
        where: { id: userId },
        select: { iapAppAccountToken: true },
      });
      if (refreshed?.iapAppAccountToken) {
        return NextResponse.json({ token: refreshed.iapAppAccountToken });
      }
    }
    console.error(
      `[iap-account-token] db_error user=${userId} err=${err instanceof Error ? err.message : String(err)}`
    );
    return NextResponse.json(
      { error: "Internal error", code: "DB_ERROR" },
      { status: 500 }
    );
  }
}
