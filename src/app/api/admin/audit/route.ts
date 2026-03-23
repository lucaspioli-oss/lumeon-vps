import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { compare } from "bcryptjs";
import { rollbackUser, rollbackAll, detectAnomalies, logAudit } from "@/lib/audit";

// ─── Rollback Cooldown (in-memory, resets on deploy) ─────────

const COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes
const lastRollbackByAdmin = new Map<string, number>();

function checkCooldown(adminId: string): { ok: boolean; remainingSec: number } {
  const last = lastRollbackByAdmin.get(adminId);
  if (!last) return { ok: true, remainingSec: 0 };
  const elapsed = Date.now() - last;
  if (elapsed >= COOLDOWN_MS) return { ok: true, remainingSec: 0 };
  return { ok: false, remainingSec: Math.ceil((COOLDOWN_MS - elapsed) / 1000) };
}

// ─── Confirmation phrases ────────────────────────────────────

const CONFIRM_INDIVIDUAL = "REVERTER";
const CONFIRM_MASS = "REVERTER TODOS";

// GET — List audit logs with filters
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true },
    });

    if (!isAdmin(currentUser?.email)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const searchParams = request.nextUrl.searchParams;
    const userId = searchParams.get("userId");
    const action = searchParams.get("action");
    const source = searchParams.get("source");
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    const perPage = Math.min(100, Math.max(1, parseInt(searchParams.get("perPage") || "50")));
    const mode = searchParams.get("mode"); // "anomalies" for anomaly detection

    // Anomaly detection mode
    if (mode === "anomalies") {
      const since = from ? new Date(from) : undefined;
      const anomalies = await detectAnomalies(since);
      return NextResponse.json({ anomalies });
    }

    // Build filter
    const where: Record<string, unknown> = {};
    if (userId) where.userId = userId;
    if (action) where.action = action;
    if (source) where.source = source;
    if (from || to) {
      where.createdAt = {
        ...(from && { gte: new Date(from) }),
        ...(to && { lte: new Date(to) }),
      };
    }

    const [logs, total, users] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          user: { select: { name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
      prisma.auditLog.count({ where }),
      // Get users list for filter dropdown
      prisma.user.findMany({
        select: { id: true, name: true, email: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({
      logs,
      total,
      page,
      perPage,
      totalPages: Math.ceil(total / perPage),
      users,
    });
  } catch (error) {
    console.error("[admin/audit] GET error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// POST — Trigger rollback (secured)
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 1. Verify admin
    const currentUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true, password: true, name: true },
    });

    if (!isAdmin(currentUser?.email)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const { userId, targetDate, mode: rollbackMode, password, confirmPhrase } = body;

    // 2. Require password re-authentication
    if (!password) {
      return NextResponse.json({ error: "Senha obrigatória para rollback" }, { status: 400 });
    }

    const passwordValid = await compare(password, currentUser!.password);
    if (!passwordValid) {
      // Log failed attempt
      console.warn(`[SECURITY] Rollback attempt with wrong password by ${currentUser!.email}`);
      logAudit({
        userId: session.user.id,
        action: "admin_rollback",
        source: "admin",
        detail: `TENTATIVA BLOQUEADA: senha incorreta. Admin: ${currentUser!.email}`,
      }).catch(() => {});
      return NextResponse.json({ error: "Senha incorreta" }, { status: 403 });
    }

    // 3. Require targetDate
    if (!targetDate) {
      return NextResponse.json({ error: "targetDate é obrigatório" }, { status: 400 });
    }

    // 4. Check cooldown (5 min between rollbacks per admin)
    const cooldown = checkCooldown(session.user.id);
    if (!cooldown.ok) {
      return NextResponse.json(
        { error: `Aguarde ${cooldown.remainingSec}s antes de outro rollback (cooldown de segurança)` },
        { status: 429 }
      );
    }

    // 5. Mass rollback — extra security
    if (rollbackMode === "all") {
      if (confirmPhrase !== CONFIRM_MASS) {
        return NextResponse.json({ error: `Digite "${CONFIRM_MASS}" para confirmar` }, { status: 400 });
      }

      console.warn(`[SECURITY] MASS ROLLBACK triggered by ${currentUser!.email} to ${targetDate}`);
      logAudit({
        userId: session.user.id,
        action: "admin_rollback",
        source: "admin",
        detail: `ROLLBACK UNIVERSAL iniciado por ${currentUser!.email} para ${targetDate}`,
        snapshot: true,
      }).catch(() => {});

      lastRollbackByAdmin.set(session.user.id, Date.now());
      const result = await rollbackAll(new Date(targetDate));
      return NextResponse.json(result);
    }

    // 6. Single user rollback
    if (!userId) {
      return NextResponse.json({ error: "userId é obrigatório para rollback individual" }, { status: 400 });
    }

    if (confirmPhrase !== CONFIRM_INDIVIDUAL) {
      return NextResponse.json({ error: `Digite "${CONFIRM_INDIVIDUAL}" para confirmar` }, { status: 400 });
    }

    console.warn(`[SECURITY] Rollback triggered by ${currentUser!.email} for user ${userId} to ${targetDate}`);

    lastRollbackByAdmin.set(session.user.id, Date.now());
    const result = await rollbackUser(userId, new Date(targetDate));
    return NextResponse.json(result);
  } catch (error) {
    console.error("[admin/audit] POST error:", error);
    const message = error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
