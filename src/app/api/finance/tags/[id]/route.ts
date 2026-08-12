import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { tagUpdateSchema } from "@/lib/validations/finance-tags";
import {
  requireAuth,
  serverError,
  withValidationAndParams,
  requireAuthWithPlan,
} from "@/lib/api-helpers";

export const PUT = withValidationAndParams<
  ReturnType<typeof tagUpdateSchema.parse>,
  { id: string }
>(tagUpdateSchema, async (data, session, _request, { id }) => {
  try {
    const existing = await prisma.financeTag.findFirst({
      where: { id, userId: session.user.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Tag not found" }, { status: 404 });
    }
    const updated = await prisma.financeTag.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name.trim() } : {}),
        ...(data.color !== undefined ? { color: data.color } : {}),
        ...(data.emoji !== undefined ? { emoji: data.emoji } : {}),
      },
    });
    return NextResponse.json({ tag: updated });
  } catch (error) {
    return serverError("update tag", error);
  }
});

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authed = await requireAuthWithPlan();
  if (!authed.ok) return authed.response;
  try {
    const { id } = await context.params;
    const existing = await prisma.financeTag.findFirst({
      where: { id, userId: authed.session.user.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Tag not found" }, { status: 404 });
    }
    await prisma.financeTag.delete({ where: { id } });
    return NextResponse.json({ success: true, deletedId: id });
  } catch (error) {
    return serverError("delete tag", error);
  }
}
