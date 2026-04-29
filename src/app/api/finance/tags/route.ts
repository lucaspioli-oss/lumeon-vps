import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { tagCreateSchema } from "@/lib/validations/finance-tags";
import { requireAuth, serverError, withValidation } from "@/lib/api-helpers";

// GET /api/finance/tags
export async function GET() {
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;
  try {
    const tags = await prisma.financeTag.findMany({
      where: { userId: authed.session.user.id },
      orderBy: [{ createdAt: "desc" }],
    });
    return NextResponse.json({ tags });
  } catch (error) {
    return serverError("list tags", error);
  }
}

// POST /api/finance/tags
export const POST = withValidation(tagCreateSchema, async (data, session) => {
  try {
    const tag = await prisma.financeTag.create({
      data: {
        userId: session.user.id,
        name: data.name.trim(),
        color: data.color ?? "#8B5CF6",
        emoji: data.emoji ?? null,
      },
    });
    return NextResponse.json({ tag }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Unique")) {
      return NextResponse.json(
        { error: "Tag com esse nome já existe" },
        { status: 409 },
      );
    }
    return serverError("create tag", error);
  }
});
