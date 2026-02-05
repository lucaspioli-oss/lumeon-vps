"use server"

import { hash } from "bcryptjs"
import { prisma } from "@/lib/db"
import { registerSchema } from "@/lib/validations/auth"

export async function registerUser(formData: {
  name: string
  email: string
  password: string
  confirmPassword: string
}) {
  const validatedData = registerSchema.safeParse(formData)

  if (!validatedData.success) {
    return { 
      error: validatedData.error.flatten().fieldErrors,
      success: false 
    }
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: validatedData.data.email }
  })

  if (existingUser) {
    return { 
      error: { email: ["Este email já está em uso"] },
      success: false 
    }
  }

  const hashedPassword = await hash(validatedData.data.password, 12)

  try {
    const user = await prisma.user.create({
      data: {
        name: validatedData.data.name,
        email: validatedData.data.email,
        password: hashedPassword,
      }
    })

    return { success: true, userId: user.id }
  } catch {
    return { 
      error: { _form: ["Erro ao criar conta. Tente novamente."] },
      success: false 
    }
  }
}
