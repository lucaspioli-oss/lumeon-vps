import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { sendUserChannels } from "@/lib/user-channels";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!isAdmin(session?.user?.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;
  const body = await request.json();
  const message = typeof body.message === "string" ? body.message.trim() : "";

  if (!message) {
    return NextResponse.json({ error: "Mensagem vazia" }, { status: 400 });
  }

  const ticket = await prisma.bugReport.findUnique({
    where: { id },
    include: { user: { select: { id: true, name: true, email: true } } },
  });

  if (!ticket) {
    return NextResponse.json({ error: "Ticket nao encontrado" }, { status: 404 });
  }

  const reply = await prisma.bugReportReply.create({
    data: {
      ticketId: id,
      fromAdmin: true,
      authorEmail: session?.user?.email ?? null,
      message,
    },
  });

  // Avanca status para em_andamento se ainda estava "aberto"
  if (ticket.status === "aberto") {
    await prisma.bugReport.update({
      where: { id },
      data: { status: "em_andamento" },
    });
  }

  // Notifica o cliente: push se tem app, WhatsApp se não. Transacional —
  // resposta de ticket não exige opt-in. sendUserChannels silencia se o user
  // não tem canal disponível.
  try {
    const whatsappBody =
      `💬 *Nova resposta no seu chamado*\n\n` +
      `📌 *Assunto:* ${ticket.title}\n\n` +
      `${message}\n\n` +
      `_Equipe Lumeon_`;
    await sendUserChannels({
      userId: ticket.userId,
      title: `Nova resposta: ${ticket.title}`,
      body: message,
      whatsappBody,
      data: { actionUrl: `/profile`, category: "support_reply", ticketId: id },
      mode: "prefer-push",
      // Resposta a um chamado que o próprio usuário abriu — conversa que ele
      // iniciou, então continua saindo por WhatsApp no modo replies-only.
      kind: "operational",
    });
  } catch (err) {
    console.error("[admin/suporte/reply] notify failed:", err);
  }

  return NextResponse.json({ reply });
}
