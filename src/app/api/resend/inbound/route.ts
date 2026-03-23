import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// Resend Inbound Email Webhook
// Documentação: https://resend.com/docs/dashboard/emails/inbound-emails
// Configurar MX records do domínio lumeonapp.com para apontar para Resend
// E criar rota no dashboard do Resend: suporte@lumeonapp.com → https://lumeonapp.com/api/resend/inbound

export async function POST(request: NextRequest) {
  try {
    // Validação opcional via secret header
    const secret = request.headers.get("x-resend-webhook-secret");
    if (process.env.RESEND_WEBHOOK_SECRET && secret !== process.env.RESEND_WEBHOOK_SECRET) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();

    // Resend inbound payload structure
    const from: string = body.from || body.sender || "";
    const to: string = Array.isArray(body.to) ? body.to[0] : (body.to || "suporte@lumeonapp.com");
    const subject: string = body.subject || "";
    const textBody: string = body.text || body.plain || "";
    const htmlBody: string = body.html || "";

    // Ignorar payloads vazios (health checks, bounce notifications, etc.)
    if (!from || (!subject && !textBody && !htmlBody)) {
      return NextResponse.json({ ok: true, skipped: true });
    }

    // Extrair nome do remetente do formato "Nome <email@ex.com>"
    let fromName: string | null = null;
    const nameMatch = from.match(/^(.+?)\s*<.+>$/);
    if (nameMatch) fromName = nameMatch[1].trim();

    await prisma.inboundEmail.create({
      data: {
        from: from.replace(/^.*<(.+)>.*$/, "$1").trim() || from,
        fromName,
        to,
        subject: subject || "(sem assunto)",
        textBody: textBody || null,
        htmlBody: htmlBody || null,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Inbound email webhook error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
