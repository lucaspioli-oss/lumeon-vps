import { auth } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { investmentsEnabledFor } from "@/lib/feature-flags";
import { CarteiraClient } from "./carteira-client";

export async function generateMetadata() {
  const t = await getTranslations("investments");
  return {
    title: `${t("page.title")} | Lumeon`,
  };
}

export default async function Page() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  // Fora do gate a página não existe — 404, não "acesso negado". Não há por que
  // anunciar uma feature que a pessoa não pode usar, e as rotas de API por trás
  // respondem 503 de qualquer forma.
  if (!investmentsEnabledFor(session.user.email)) notFound();

  return <CarteiraClient />;
}
