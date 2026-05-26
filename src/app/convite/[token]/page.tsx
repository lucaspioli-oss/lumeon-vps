import { Suspense } from "react"
import { getTranslations } from "next-intl/server"
import Link from "next/link"
import Image from "next/image"
import { InviteRegisterForm } from "@/components/auth/invite-register-form"

interface Props {
  params: Promise<{ token: string }>
}

export default async function ConvitePage({ params }: Props) {
  const { token } = await params
  const t = await getTranslations("common")

  return (
    <div className="min-h-screen bg-gradient-to-br from-surface-base via-surface-card to-surface-base flex flex-col">
      <header className="px-6 py-4">
        <Link href="/welcome" className="inline-block">
          <Image src="/logo-lumeon-light.png" alt="Lumeon" width={600} height={122} className="h-6 w-auto dark:hidden" priority />
          <Image src="/logo-lumeon.png" alt="Lumeon" width={600} height={122} className="h-6 w-auto hidden dark:block" priority />
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4">
        <Suspense fallback={<div className="text-white">{t("loading")}</div>}>
          <InviteRegisterForm token={token} />
        </Suspense>
      </main>
    </div>
  )
}
