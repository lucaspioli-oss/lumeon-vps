import NextAuth from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import { compare } from "bcryptjs"
import { prisma } from "./db"
import { getEffectivePlan } from "./plan/effective-plan"
import { isAlwaysWizard } from "./admin"

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null
        }

        const user = await prisma.user.findUnique({
          where: { email: credentials.email as string }
        })

        if (!user || !user.password) {
          return null
        }

        const passwordMatch = await compare(
          credentials.password as string,
          user.password
        )

        if (!passwordMatch) {
          return null
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
        }
      }
    })
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id
        // Contas "always wizard" (teste de onboarding): re-disparam o wizard e o
        // tutorial in-app (tour da Lu) a cada login. Reseta as flags aqui; o
        // /api/onboarding/preferences e o POST /api/tutorial as marcam true de
        // novo ao concluir, então o usuário completa e entra normalmente.
        if (isAlwaysWizard(user.email)) {
          try {
            await prisma.user.update({
              where: { id: user.id },
              data: { onboardingCompleted: false },
            })
            await prisma.settings.updateMany({
              where: { userId: user.id },
              data: { onboardingCompleted: false, tutorialCompleted: false },
            })
            token.onboardingCompleted = false
          } catch (err) {
            console.error("[auth] always-wizard reset failed:", err instanceof Error ? err.message : err)
          }
        }
      }
      // wizardReplay: derivado do email em runtime (mesma lista do always-wizard),
      // sem coluna no DB. Recalculado a cada request pra valer também nos JWTs já
      // emitidos e refletir mudança na env sem exigir novo login.
      token.wizardReplay = isAlwaysWizard((user?.email ?? token.email) as string | null | undefined)
      // Refresh plan status from DB periodically
      // Short interval (15s) ensures quick activation after checkout webhook
      const now = Date.now()
      // Usa intervalo curto enquanto onboarding não completou (pra pegar flag atualizada do DB)
      const refreshInterval = (token.planStatus === "active" && token.onboardingCompleted !== false) ? 5 * 60 * 1000 : 15 * 1000
      if (!token.planRefreshedAt || now - (token.planRefreshedAt as number) > refreshInterval) {
        try {
          const dbUser = await prisma.user.findUnique({
            where: { id: token.id as string },
            select: {
              plan: true,
              planStatus: true,
              planExpiresAt: true,
              iapPlan: true,
              iapPlanStatus: true,
              iapPlanExpiresAt: true,
              iapGracePeriodExpiresAt: true,
              iapEnvironment: true,
              onboardingCompleted: true,
              locale: true,
              familyApprovalStatus: true,
            },
          })
          const effective = getEffectivePlan(dbUser ?? {
            plan: null, planStatus: null, planExpiresAt: null,
            iapPlan: null, iapPlanStatus: null, iapPlanExpiresAt: null, iapGracePeriodExpiresAt: null,
          })
          token.planStatus = effective.status
          token.onboardingCompleted = dbUser?.onboardingCompleted ?? false
          token.locale = dbUser?.locale ?? null
          token.familyApprovalStatus = dbUser?.familyApprovalStatus ?? null
          token.planRefreshedAt = now
        } catch (err) {
          console.error("[auth] JWT plan refresh failed:", err instanceof Error ? err.message : err)
        }
      } else if (token.onboardingCompleted === false && token.id) {
        // Re-lê onboardingCompleted a cada request enquanto não completou —
        // garante que o middleware enxerga true imediatamente após /api/onboarding/preferences
        try {
          const dbUser = await prisma.user.findUnique({
            where: { id: token.id as string },
            select: { onboardingCompleted: true },
          })
          token.onboardingCompleted = dbUser?.onboardingCompleted ?? false
        } catch {
          // mantém valor existente em caso de erro
        }
      }
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string
        ;(session.user as Record<string, unknown>).planStatus = token.planStatus || null
        ;(session.user as Record<string, unknown>).onboardingCompleted = token.onboardingCompleted ?? false
        ;(session.user as Record<string, unknown>).locale = token.locale ?? null
        ;(session.user as Record<string, unknown>).familyApprovalStatus = token.familyApprovalStatus ?? null
        ;(session.user as Record<string, unknown>).wizardReplay = token.wizardReplay === true
      }
      return session
    }
  }
})
