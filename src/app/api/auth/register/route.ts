import { NextRequest, NextResponse } from "next/server"
import { hash } from "bcryptjs"
import { prisma } from "@/lib/db"
import { registerSchema } from "@/lib/validations/auth"
import { isUsernameReserved } from "@/lib/validations/social"
import { sendWelcomeEmail } from "@/lib/email"

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const validated = registerSchema.safeParse(body)

    if (!validated.success) {
      return NextResponse.json(
        { error: validated.error.flatten().fieldErrors },
        { status: 422 }
      )
    }

    const { name, email, password } = validated.data
    const username = validated.data.username.toLowerCase()

    if (isUsernameReserved(username)) {
      return NextResponse.json(
        { error: { username: ["Este username é reservado"] } },
        { status: 422 }
      )
    }

    const [existingUsername, existingEmail] = await Promise.all([
      prisma.user.findUnique({ where: { username } }),
      prisma.user.findUnique({ where: { email } }),
    ])

    if (existingUsername) {
      return NextResponse.json(
        { error: { username: ["Este username já está em uso"] } },
        { status: 422 }
      )
    }

    if (existingEmail) {
      return NextResponse.json(
        { error: { email: ["Este email já está em uso"] } },
        { status: 422 }
      )
    }

    const hashedPassword = await hash(password, 12)
    await prisma.user.create({
      data: { name, username, email, password: hashedPassword },
    })

    sendWelcomeEmail(email).catch((err) => {
      console.error(`[auth/register] sendWelcomeEmail failed for ${email}:`, err)
    })

    return NextResponse.json({ success: true }, { status: 201 })
  } catch {
    return NextResponse.json(
      { error: { _form: ["Erro ao criar conta. Tente novamente."] } },
      { status: 500 }
    )
  }
}
