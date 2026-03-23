import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { randomBytes } from "crypto";
import { sendPasswordResetEmail } from "@/lib/email";

export async function POST(request: Request) {
  try {
    const { email } = await request.json();

    if (!email || typeof email !== "string") {
      return NextResponse.json({ error: "Email é obrigatório" }, { status: 400 });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Always return success to prevent email enumeration
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, email: true },
    });

    if (user) {
      // Invalidate previous tokens for this email
      await prisma.passwordResetToken.updateMany({
        where: { email: normalizedEmail, used: false },
        data: { used: true },
      });

      // Generate secure token
      const token = randomBytes(32).toString("hex");
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

      await prisma.passwordResetToken.create({
        data: {
          token,
          email: normalizedEmail,
          expiresAt,
        },
      });

      // Send email (non-blocking for faster response, but await to catch errors)
      try {
        await sendPasswordResetEmail(user.email, token);
      } catch (emailError) {
        console.error("[forgot-password] Failed to send email:", emailError);
        return NextResponse.json(
          { error: "Erro ao enviar email. Tente novamente mais tarde." },
          { status: 500 }
        );
      }
    }

    // Same response whether user exists or not
    return NextResponse.json({
      message: "Se este email estiver cadastrado, você receberá um link para redefinir sua senha.",
    });
  } catch (error) {
    console.error("[forgot-password] Error:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
