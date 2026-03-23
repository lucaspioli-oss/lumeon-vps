import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { runpodGraphQL, getPodsStatus } from "@/lib/runpod";

export async function GET() {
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

    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      recentJobs,
      totalJobs,
      completedJobs,
      failedJobs,
      totalCostAllTime,
      totalCostMonth,
      avgDuration,
      dailyCostsRaw,
      perUserCosts,
      podStatus,
    ] = await Promise.all([
      // Recent render jobs
      prisma.renderJob.findMany({
        take: 50,
        orderBy: { createdAt: "desc" },
        include: { user: { select: { name: true, email: true } } },
      }),

      // Total count
      prisma.renderJob.count(),

      // Completed count
      prisma.renderJob.count({ where: { status: "completed" } }),

      // Failed count
      prisma.renderJob.count({ where: { status: "failed" } }),

      // All-time cost
      prisma.renderJob.aggregate({
        _sum: { costCents: true },
      }),

      // Monthly cost
      prisma.renderJob.aggregate({
        where: { createdAt: { gte: startOfMonth } },
        _sum: { costCents: true },
      }),

      // Avg duration
      prisma.renderJob.aggregate({
        where: { status: "completed", durationSec: { not: null } },
        _avg: { durationSec: true },
      }),

      // Daily costs 30d
      prisma.$queryRaw`
        SELECT DATE("createdAt") as date, SUM("costCents")::int as "costCents", COUNT(*)::int as count
        FROM "RenderJob"
        WHERE "createdAt" >= ${thirtyDaysAgo}
        GROUP BY DATE("createdAt")
        ORDER BY date ASC
      ` as Promise<{ date: Date; costCents: number; count: number }[]>,

      // Per-user costs
      prisma.$queryRaw`
        SELECT r."userId", u.name, u.email,
          COUNT(*)::int as renders,
          SUM(r."costCents")::int as "totalCostCents",
          AVG(r."durationSec")::int as "avgDurationSec"
        FROM "RenderJob" r
        LEFT JOIN "User" u ON u.id = r."userId"
        WHERE r."userId" IS NOT NULL
        GROUP BY r."userId", u.name, u.email
        ORDER BY "totalCostCents" DESC
      ` as Promise<{ userId: string; name: string | null; email: string; renders: number; totalCostCents: number; avgDurationSec: number | null }[]>,

      // RunPod pod status
      getPodsStatus(),
    ]);

    const dailyCosts = ((dailyCostsRaw as { date: Date; costCents: number; count: number }[]) || []).map((row) => ({
      date: row.date instanceof Date ? row.date.toISOString().split("T")[0] : String(row.date),
      costCents: Number(row.costCents) || 0,
      count: Number(row.count) || 0,
    }));

    const userCosts = ((perUserCosts as { userId: string; name: string | null; email: string; renders: number; totalCostCents: number; avgDurationSec: number | null }[]) || []).map((row) => ({
      userId: row.userId,
      name: row.name,
      email: row.email,
      renders: Number(row.renders),
      totalCostCents: Number(row.totalCostCents) || 0,
      avgDurationSec: row.avgDurationSec ? Number(row.avgDurationSec) : null,
    }));

    // Parse pod info
    const pods = podStatus?.data?.myself?.pods || [];
    const podInfo = pods.map((p: { id: string; name: string; desiredStatus: string; costPerHr: number; adjustedCostPerHr: number; runtime: { uptimeInSeconds: number; gpus: { id: string; gpuUtilPercent: number; memoryUtilPercent: number }[] } | null }) => ({
      id: p.id,
      name: p.name,
      status: p.desiredStatus || "UNKNOWN",
      uptimeSeconds: p.runtime?.uptimeInSeconds || 0,
      costPerHr: p.costPerHr ?? 0,
      adjustedCostPerHr: p.adjustedCostPerHr ?? 0,
      gpus: p.runtime?.gpus || [],
    }));

    return NextResponse.json({
      recentJobs: recentJobs.map((j) => ({
        ...j,
        createdAt: j.createdAt.toISOString(),
        startedAt: j.startedAt?.toISOString() || null,
        completedAt: j.completedAt?.toISOString() || null,
      })),
      summary: {
        totalJobs,
        completedJobs,
        failedJobs,
        totalCostAllTimeCents: totalCostAllTime._sum.costCents ?? 0,
        totalCostMonthCents: totalCostMonth._sum.costCents ?? 0,
        avgDurationSec: avgDuration._avg.durationSec ? Math.round(avgDuration._avg.durationSec) : null,
      },
      dailyCosts,
      userCosts,
      pods: podInfo,
    });
  } catch (error) {
    console.error("[Admin Renders] Error:", error);
    return NextResponse.json({ error: "Failed to fetch render data" }, { status: 500 });
  }
}

// POST: control pods (start/stop) or log a render
export async function POST(request: NextRequest) {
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

    const body = await request.json();
    const { action } = body;

    if (action === "stop-pod") {
      const { podId } = body;
      if (!podId) return NextResponse.json({ error: "podId required" }, { status: 400 });

      const result = await runpodGraphQL(
        `mutation { podStop(input: { podId: "${podId}" }) { id desiredStatus } }`
      );
      return NextResponse.json({ success: true, result: result.data });
    }

    if (action === "start-pod") {
      const { podId } = body;
      if (!podId) return NextResponse.json({ error: "podId required" }, { status: 400 });

      const result = await runpodGraphQL(
        `mutation { podResume(input: { podId: "${podId}", gpuCount: 1 }) { id desiredStatus } }`
      );
      return NextResponse.json({ success: true, result: result.data });
    }

    if (action === "log-render") {
      const job = await prisma.renderJob.create({
        data: {
          userId: body.userId || null,
          status: body.status || "completed",
          templateFile: body.templateFile || "unknown",
          assets: body.assets || null,
          gpuType: body.gpuType || null,
          podId: body.podId || null,
          durationSec: body.durationSec || null,
          frames: body.frames || 1,
          outputUrl: body.outputUrl || null,
          costCents: body.costCents || 0,
          errorMessage: body.errorMessage || null,
          startedAt: body.startedAt ? new Date(body.startedAt) : null,
          completedAt: body.completedAt ? new Date(body.completedAt) : null,
        },
      });
      return NextResponse.json({ success: true, job });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    console.error("[Admin Renders POST] Error:", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
