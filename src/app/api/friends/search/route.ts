import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getFriendshipStatus } from "@/lib/friendship";

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.toLowerCase().trim();

  if (!q || q.length < 1) {
    return NextResponse.json({ results: [] });
  }

  const users = await prisma.user.findMany({
    where: {
      username: { contains: q, mode: "insensitive" },
      id: { not: userId },
    },
    select: {
      id: true,
      username: true,
      name: true,
      image: true,
      profilePublic: true,
      stats: { select: { level: true, title: true } },
    },
    take: 10,
  });

  // Get friendship status for each result
  const results = await Promise.all(
    users.map(async (u) => {
      const { status, friendshipId } = await getFriendshipStatus(userId, u.id);
      return {
        id: u.id,
        username: u.username,
        name: u.name,
        image: u.image,
        profilePublic: u.profilePublic,
        level: u.stats?.level ?? 1,
        title: u.stats?.title ?? "Iniciante",
        friendshipStatus: status,
        friendshipId,
      };
    })
  );

  return NextResponse.json({ results });
}
