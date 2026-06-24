import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { prisma } from "@/lib/db";
import { stripe } from "@/lib/stripe";

export async function POST(request: NextRequest) {
  try {
    const { sessionId, utm } = await request.json();

    if (!sessionId) {
      return NextResponse.json({ error: "Session ID required" }, { status: 400 });
    }

    // Retrieve checkout session from Stripe (subscription expandida p/ extrair o valor recorrente real)
    const checkoutSession = await stripe.checkout.sessions.retrieve(sessionId, {
      expand: ["subscription"],
    });

    if (!checkoutSession || checkoutSession.payment_status !== "paid") {
      return NextResponse.json({ error: "Invalid or unpaid session" }, { status: 400 });
    }

    // Moeda + valores reais da transação, para o Pixel client-side reportar a conversão
    // na moeda efetivamente cobrada (BRL nacional, USD internacional ou Adaptive Pricing).
    const sub = checkoutSession.subscription && typeof checkoutSession.subscription !== "string"
      ? (checkoutSession.subscription as Stripe.Subscription)
      : null;
    const subItem = sub?.items?.data?.[0];
    const recurringAmount = subItem?.price?.unit_amount != null ? subItem.price.unit_amount / 100 : null;
    const fbCurrency = (checkoutSession.currency || subItem?.price?.currency || "BRL").toUpperCase();
    const amountTotal = checkoutSession.amount_total != null ? checkoutSession.amount_total / 100 : null;

    const email =
      checkoutSession.customer_details?.email ||
      checkoutSession.customer_email ||
      null;

    if (!email) {
      return NextResponse.json({ error: "No email found in session" }, { status: 400 });
    }

    // Find user by email — retry com backoff exponencial pra dar tempo
    // ao webhook do Stripe criar o usuário no DB.
    // 6 tentativas: 0 + 1s + 2s + 3s + 4s + 5s = ~15s total no pior caso.
    const normalizedEmail = email.toLowerCase().trim();
    const MAX_ATTEMPTS = 6;
    let user = null;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      user = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: {
          id: true,
          email: true,
          name: true,
          onboardingCompleted: true,
        },
      });
      if (user) break;
      if (attempt < MAX_ATTEMPTS) {
        const delayMs = attempt * 1000; // 1s, 2s, 3s, 4s, 5s
        console.log(`[onboarding/init] usuário não encontrado (tentativa ${attempt}/${MAX_ATTEMPTS}), aguardando ${delayMs}ms…`);
        await new Promise((res) => setTimeout(res, delayMs));
      }
    }

    if (!user) {
      console.warn(`[onboarding/init] usuário não encontrado após ${MAX_ATTEMPTS} tentativas, email:`, normalizedEmail);
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Salva UTMs de atribuição (first touch) no usuário
    if (utm && typeof utm === "object") {
      const attrData: Record<string, unknown> = {};
      if (utm.source) attrData.attrSource = String(utm.source).slice(0, 255);
      if (utm.medium) attrData.attrMedium = String(utm.medium).slice(0, 255);
      if (utm.campaign) attrData.attrCampaign = String(utm.campaign).slice(0, 512);
      if (utm.content) attrData.attrContent = String(utm.content).slice(0, 512);
      if (utm.term) attrData.attrTerm = String(utm.term).slice(0, 255);
      if (utm.xcod) attrData.attrXcod = String(utm.xcod).slice(0, 512);
      if (utm.landedAt) attrData.attrLandedAt = new Date(utm.landedAt);
      if (Object.keys(attrData).length > 0) {
        await prisma.user.update({ where: { id: user.id }, data: attrData });
      }
    }

    return NextResponse.json({
      userId: user.id,
      email: user.email,
      name: user.name || checkoutSession.customer_details?.name || "",
      onboardingCompleted: user.onboardingCompleted,
      // Dados reais da transação p/ o Pixel (Purchase/StartTrial) reportar moeda/valor corretos
      currency: fbCurrency,
      amountTotal,
      recurringAmount,
    });
  } catch (error) {
    console.error("Onboarding init error:", error);
    return NextResponse.json({ error: "Failed to initialize onboarding" }, { status: 500 });
  }
}
