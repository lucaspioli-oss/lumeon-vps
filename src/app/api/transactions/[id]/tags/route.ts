import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { transactionTagsSchema } from "@/lib/validations/finance-tags";
import {
  requireAuth,
  serverError,
  withValidationAndParams,
} from "@/lib/api-helpers";

// GET /api/transactions/[id]/tags
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;
  try {
    const { id } = await context.params;
    const tx = await prisma.transaction.findFirst({
      where: { id, userId: authed.session.user.id },
      select: { id: true },
    });
    if (!tx) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const links = await prisma.transactionTag.findMany({
      where: { transactionId: id },
      include: { tag: true },
    });
    return NextResponse.json({ tags: links.map((l) => l.tag) });
  } catch (error) {
    return serverError("list transaction tags", error);
  }
}

// PUT /api/transactions/[id]/tags — substitui o conjunto de tags
export const PUT = withValidationAndParams<
  ReturnType<typeof transactionTagsSchema.parse>,
  { id: string }
>(transactionTagsSchema, async (data, session, _request, { id }) => {
  const userId = session.user.id;
  try {
    const tx = await prisma.transaction.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!tx) return NextResponse.json({ error: "Not found" }, { status: 404 });

    // Garante que cada tag pertence ao mesmo user
    if (data.tagIds.length > 0) {
      const owned = await prisma.financeTag.count({
        where: { id: { in: data.tagIds }, userId },
      });
      if (owned !== data.tagIds.length) {
        return NextResponse.json(
          { error: "Uma ou mais tags inválidas" },
          { status: 400 },
        );
      }
    }

    await prisma.$transaction([
      prisma.transactionTag.deleteMany({ where: { transactionId: id } }),
      ...(data.tagIds.length > 0
        ? [
            prisma.transactionTag.createMany({
              data: data.tagIds.map((tagId) => ({ transactionId: id, tagId })),
              skipDuplicates: true,
            }),
          ]
        : []),
    ]);

    const links = await prisma.transactionTag.findMany({
      where: { transactionId: id },
      include: { tag: true },
    });
    return NextResponse.json({ tags: links.map((l) => l.tag) });
  } catch (error) {
    return serverError("set transaction tags", error);
  }
});
