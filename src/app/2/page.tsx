import { headers } from "next/headers"
import { detectCountry } from "@/lib/geo"
import { resolveLpPricing } from "@/lib/lp-pricing"
import { LandingClient2 } from "./landing-client-2"

export const metadata = {
  title: "Lumeon — O Sistema Operacional da Sua Vida",
  description:
    "Hábitos, finanças, nutrição, estudos, treinos e calendário — tudo num único lugar, com IA, app nativo e Modo Foco.",
}

export default async function RootPage2() {
  // Detecta o país do visitante e resolve o preço na moeda local, sobre a
  // base BRL. Brasileiro/falha/timeout → pricing null → LP usa os literais BRL.
  const country = await detectCountry(await headers())
  const pricing = await resolveLpPricing(
    country,
    "BRL",
    {
      monthlyPerMonth: 29.9,
      quarterlyPerMonth: 24.9,
      quarterlyTotal: 74.9,
      annualPerMonth: 19.9,
      annualTotal: 238.8,
    },
    "pt-BR",
  )
  return <LandingClient2 pricing={pricing} />
}
