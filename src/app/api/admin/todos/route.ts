import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";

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
    const status = searchParams.get("status");
    const category = searchParams.get("category");

    const where: Record<string, string> = {};
    if (status) where.status = status;
    if (category) where.category = category;

    const todos = await prisma.adminTodo.findMany({
      where,
      orderBy: [{ position: "asc" }, { createdAt: "desc" }],
    });

    return NextResponse.json(todos);
  } catch (error) {
    console.error("Admin todos GET error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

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
    const { title, description, category, status, priority } = body;

    if (!title || typeof title !== "string" || title.trim().length === 0) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }

    const maxPosition = await prisma.adminTodo.aggregate({
      _max: { position: true },
    });

    const todo = await prisma.adminTodo.create({
      data: {
        title: title.trim(),
        description: description?.trim() || null,
        category: category || "feature",
        status: status || "todo",
        priority: priority || "medium",
        position: (maxPosition._max.position ?? -1) + 1,
      },
    });

    return NextResponse.json(todo);
  } catch (error) {
    console.error("Admin todos POST error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
