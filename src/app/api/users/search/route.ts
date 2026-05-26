import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

/**
 * GET /api/users/search?q=...
 * Busca leve de usuários por username para autocomplete de menções (@).
 * Retorna qualquer usuário com username, ordenando os que começam com o termo.
 */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.toLowerCase().trim();

  if (!q || q.length < 1) {
    return NextResponse.json({ results: [] });
  }

  const users = await prisma.user.findMany({
    where: {
      username: { contains: q, mode: "insensitive" },
    },
    select: {
      id: true,
      username: true,
      name: true,
      image: true,
    },
    take: 8,
  });

  // Prioriza quem começa com o termo (prefixo) sobre quem só contém.
  const results = users.sort((a, b) => {
    const aStarts = a.username?.toLowerCase().startsWith(q) ? 0 : 1;
    const bStarts = b.username?.toLowerCase().startsWith(q) ? 0 : 1;
    if (aStarts !== bStarts) return aStarts - bStarts;
    return (a.username ?? "").localeCompare(b.username ?? "");
  });

  return NextResponse.json({ results });
}
