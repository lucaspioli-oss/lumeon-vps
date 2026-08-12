import Link from "next/link"
import Image from "next/image"
import type { Metadata } from "next"
import { Trial30Card } from "./trial30-client"

export const metadata: Metadata = {
  title: "30 dias grátis — Lumeon",
  description: "Convite especial: teste o Lumeon Pro por 30 dias grátis.",
  robots: { index: false, follow: false },
}

export default function Trial30Page() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-surface-base via-surface-card to-surface-base flex flex-col">
      <header className="px-6 py-4">
        <Link href="/" className="inline-block">
          <Image src="/logo-lumeon-light.png" alt="Lumeon" width={600} height={122} className="h-6 w-auto dark:hidden" priority />
          <Image src="/logo-lumeon.png" alt="Lumeon" width={600} height={122} className="h-6 w-auto hidden dark:block" priority />
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 pb-10">
        <Trial30Card />
      </main>
    </div>
  )
}
