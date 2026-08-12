import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { captureHexes, polylineToH3Cells } from "@/lib/territory";
import { checkBadges } from "@/lib/badges";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;
    const session = planCheck.session;

    const userId = session.user.id;

    let body: { sessionId: string; encodedPolyline: string };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Body inválido" }, { status: 400 });
    }

    const { sessionId, encodedPolyline } = body;

    if (!sessionId || typeof sessionId !== "string") {
      return NextResponse.json(
        { error: "sessionId é obrigatório" },
        { status: 400 }
      );
    }

    if (!encodedPolyline || typeof encodedPolyline !== "string") {
      return NextResponse.json(
        { error: "encodedPolyline é obrigatório" },
        { status: 400 }
      );
    }

    // Get user's accepted friends
    const friendships = await prisma.friendship.findMany({
      where: {
        status: "accepted",
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
      select: { requesterId: true, addresseeId: true },
    });

    const friendIds = friendships.map((f) =>
      f.requesterId === userId ? f.addresseeId : f.requesterId
    );

    // Convert polyline to H3 cells
    const h3Cells = polylineToH3Cells(encodedPolyline);

    if (h3Cells.length === 0) {
      return NextResponse.json(
        { error: "Nenhum hexágono encontrado na rota" },
        { status: 400 }
      );
    }

    // Capture hexes
    const result = await captureHexes(userId, sessionId, h3Cells, friendIds);

    // Check territory badges (non-blocking)
    checkBadges(userId, "territory", {
      captured: result.captured,
      stolen: result.stolen,
      totalOwned: result.totalOwned,
    }).catch(() => {});

    return NextResponse.json({
      captured: result.captured,
      stolen: result.stolen,
      totalOwned: result.totalOwned,
    });
  } catch (error) {
    console.error("Error capturing territory hexes:", error);
    return NextResponse.json(
      { error: "Falha ao capturar hexágonos" },
      { status: 500 }
    );
  }
}
