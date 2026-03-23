import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

interface Props {
  params: Promise<{ username: string }>;
}

export default async function AddFriendPage({ params }: Props) {
  const { username } = await params;
  const session = await auth();

  // Not logged in — redirect to login with callback
  if (!session?.user?.id) {
    redirect(`/login?callbackUrl=/add/${encodeURIComponent(username)}`);
  }

  const userId = session.user.id;
  const targetUsername = username.toLowerCase();

  // Find target user
  const target = await prisma.user.findUnique({
    where: { username: targetUsername },
    select: { id: true },
  });

  if (!target) {
    redirect(`/u/${targetUsername}?error=not_found`);
  }

  // Don't add self
  if (target.id === userId) {
    redirect(`/profile`);
  }

  // Check existing friendship
  const existing = await prisma.friendship.findFirst({
    where: {
      OR: [
        { requesterId: userId, addresseeId: target.id },
        { requesterId: target.id, addresseeId: userId },
      ],
    },
  });

  if (!existing) {
    // Check pending limit
    const pendingCount = await prisma.friendship.count({
      where: { requesterId: userId, status: "pending" },
    });

    if (pendingCount < 50) {
      // Send friend request
      await prisma.friendship.create({
        data: {
          requesterId: userId,
          addresseeId: target.id,
          status: "pending",
        },
      });
    }
  }

  redirect(`/u/${targetUsername}?from=invite`);
}
