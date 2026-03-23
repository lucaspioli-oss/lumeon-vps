import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getHexesInViewport } from "@/lib/territory";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const { searchParams } = request.nextUrl;

    const latParam = searchParams.get("lat");
    const lngParam = searchParams.get("lng");
    const zoomParam = searchParams.get("zoom");

    if (!latParam || !lngParam || !zoomParam) {
      return NextResponse.json(
        { error: "Parâmetros lat, lng e zoom são obrigatórios" },
        { status: 400 }
      );
    }

    const lat = parseFloat(latParam);
    const lng = parseFloat(lngParam);
    const zoom = parseFloat(zoomParam);

    if (isNaN(lat) || isNaN(lng) || isNaN(zoom)) {
      return NextResponse.json(
        { error: "Parâmetros lat, lng e zoom devem ser números válidos" },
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

    const hexes = await getHexesInViewport(lat, lng, zoom, userId, friendIds);

    return NextResponse.json({ hexes });
  } catch (error) {
    console.error("Error fetching territory hexes:", error);
    return NextResponse.json(
      { error: "Falha ao buscar hexágonos do território" },
      { status: 500 }
    );
  }
}
