import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { sendTextMessage } from "@/lib/whatsapp";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { title, description, category, severity } = body;

    if (!title?.trim() || !description?.trim()) {
      return NextResponse.json({ error: "Título e descrição são obrigatórios" }, { status: 400 });
    }

    const report = await prisma.bugReport.create({
      data: {
        userId: session.user.id,
        title: title.trim().slice(0, 255),
        description: description.trim(),
        category: category || "geral",
        severity: severity || "medio",
        userAgent: request.headers.get("user-agent") ?? undefined,
      },
      include: { user: { select: { name: true, email: true } } },
    });

    // Send WhatsApp alert to all admins (no cooldown — every report matters)
    try {
      const adminEmailsRaw = process.env.ADMIN_EMAILS ?? "";
      const adminEmails = adminEmailsRaw.split(",").map((e) => e.trim()).filter(Boolean);
      if (adminEmails.length > 0) {
        const adminSettings = await prisma.settings.findMany({
          where: {
            user: { email: { in: adminEmails } },
            whatsappPhone: { not: null },
            whatsappVerified: true,
          },
          select: { whatsappPhone: true },
        });
        const phones = adminSettings.map((s) => s.whatsappPhone).filter((p): p is string => Boolean(p));
        const severityEmoji: Record<string, string> = {
          baixo: "🟢",
          medio: "🟡",
          alto: "🔴",
          critico: "🚨",
        };
        const categoryLabel: Record<string, string> = {
          geral: "Geral",
          visual: "Visual/UI",
          funcionalidade: "Funcionalidade",
          desempenho: "Desempenho",
          dados: "Dados",
        };
        const msg =
          `🐛 *NOVO BUG REPORT*\n\n` +
          `👤 *Usuário:* ${report.user.name ?? report.user.email}\n` +
          `📌 *Título:* ${report.title}\n` +
          `🗂 *Categoria:* ${categoryLabel[report.category] ?? report.category}\n` +
          `${severityEmoji[report.severity] ?? "🟡"} *Severidade:* ${report.severity}\n\n` +
          `📝 *Descrição:*\n${report.description}\n\n` +
          `_${new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}_\n` +
          `Ver em: lumeonapp.com/admin/bug-reports`;
        await Promise.allSettled(phones.map((phone) => sendTextMessage(phone, msg)));
      }
    } catch (alertErr) {
      console.error("[bug-reports] Failed to send WhatsApp alert:", alertErr);
    }

    return NextResponse.json({ success: true, id: report.id }, { status: 201 });
  } catch (error) {
    console.error("[bug-reports] POST error:", error);
    return NextResponse.json({ error: "Falha ao enviar relato" }, { status: 500 });
  }
}
