"use server"

import { hash } from "bcryptjs"
import { prisma } from "@/lib/db"
import { registerSchema } from "@/lib/validations/auth"
import { isUsernameReserved } from "@/lib/validations/social"
import type { UtmData } from "@/lib/utm"

export async function registerUser(formData: {
  name: string
  username: string
  email: string
  password: string
  confirmPassword: string
  utm?: UtmData
  leadEventId?: string
  regEventId?: string
}) {
  const validatedData = registerSchema.safeParse(formData)

  if (!validatedData.success) {
    return {
      error: validatedData.error.flatten().fieldErrors,
      success: false
    }
  }

  const username = validatedData.data.username.toLowerCase()

  // Check reserved usernames
  if (isUsernameReserved(username)) {
    return {
      error: { username: ["Este username é reservado"] },
      success: false
    }
  }

  // Check username uniqueness
  const existingUsername = await prisma.user.findUnique({
    where: { username }
  })

  if (existingUsername) {
    return {
      error: { username: ["Este username já está em uso"] },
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
    const { utm } = formData
    const user = await prisma.user.create({
      data: {
        name: validatedData.data.name,
        username,
        email: validatedData.data.email,
        password: hashedPassword,
        ...(utm?.source && { attrSource: String(utm.source).slice(0, 255) }),
        ...(utm?.medium && { attrMedium: String(utm.medium).slice(0, 255) }),
        ...(utm?.campaign && { attrCampaign: String(utm.campaign).slice(0, 512) }),
        ...(utm?.content && { attrContent: String(utm.content).slice(0, 512) }),
        ...(utm?.term && { attrTerm: String(utm.term).slice(0, 255) }),
        ...(utm?.xcod && { attrXcod: String(utm.xcod).slice(0, 512) }),
        ...(utm?.landedAt && { attrLandedAt: new Date(utm.landedAt) }),
      }
    })

    // CAPI: Lead + CompleteRegistration server-side (dedup com pixel via eventId)
    import("@/lib/fb-capi").then(({ sendFbCapiLead, sendFbCapiCompleteRegistration }) => {
      sendFbCapiLead({ email: user.email, name: user.name, eventId: formData.leadEventId }).catch(() => {})
      sendFbCapiCompleteRegistration({ email: user.email, name: user.name, eventId: formData.regEventId }).catch(() => {})
    })

    return { success: true, userId: user.id }
  } catch {
    return {
      error: { _form: ["Erro ao criar conta. Tente novamente."] },
      success: false
    }
  }
}
