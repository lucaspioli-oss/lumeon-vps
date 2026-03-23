import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { stripe } from "@/lib/stripe";

export async function POST(request: NextRequest) {
  try {
    const { sessionId, utm } = await request.json();

    if (!sessionId) {
      return NextResponse.json({ error: "Session ID required" }, { status: 400 });
    }

    // Retrieve checkout session from Stripe
    const checkoutSession = await stripe.checkout.sessions.retrieve(sessionId);

    if (!checkoutSession || checkoutSession.payment_status !== "paid") {
      return NextResponse.json({ error: "Invalid or unpaid session" }, { status: 400 });
    }

    const email =
      checkoutSession.customer_details?.email ||
      checkoutSession.customer_email ||
      null;

    if (!email) {
      return NextResponse.json({ error: "No email found in session" }, { status: 400 });
    }

    // Find user by email — retry até 3x com delay para dar tempo ao webhook criar o usuário
    const normalizedEmail = email.toLowerCase().trim();
    let user = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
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
      if (attempt < 3) {
        console.log(`[onboarding/init] usuário não encontrado (tentativa ${attempt}/3), aguardando webhook...`);
        await new Promise((res) => setTimeout(res, 1500));
      }
    }

    if (!user) {
      console.warn("[onboarding/init] usuário não encontrado após 3 tentativas, email:", normalizedEmail);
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
    });
  } catch (error) {
    console.error("Onboarding init error:", error);
    return NextResponse.json({ error: "Failed to initialize onboarding" }, { status: 500 });
  }
}
