import { NextResponse } from "next/server";
import { sendTextMessage } from "@/lib/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Canal de saída do Lumeon Agent Gateway: o gateway POSTa aqui e a mensagem
 * sai pelo WhatsApp do Lumeon para o administrador. Protegido por segredo
 * compartilhado — sem ele, 401 (a rota é pública no middleware via /api/internal/).
 */
export async function POST(req: Request) {
  const secret = req.headers.get("x-agent-secret");
  if (!secret || secret !== process.env.AGENT_GATEWAY_SECRET) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const adminPhone = (process.env.AGENT_ADMIN_PHONE || "").replace(/\D/g, "");
  if (!adminPhone) {
    return NextResponse.json({ error: "AGENT_ADMIN_PHONE não configurado" }, { status: 500 });
  }

  let text: string;
  try {
    const body = (await req.json()) as { text?: string };
    text = String(body.text || "").trim();
  } catch {
    return NextResponse.json({ error: "json inválido" }, { status: 400 });
  }
  if (!text) {
    return NextResponse.json({ error: "texto vazio" }, { status: 400 });
  }

  try {
    await sendTextMessage(adminPhone, text, { kind: "operational" });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[agent-outbound] Falha ao enviar WhatsApp:", error);
    return NextResponse.json({ error: "falha no envio" }, { status: 502 });
  }
}
