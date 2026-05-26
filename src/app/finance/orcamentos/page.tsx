import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { OrcamentosClient } from "./orcamentos-client";

export async function generateMetadata() {
  const t = await getTranslations("finance");
  return {
    title: `${t("budgets.pageTitle")} | Lumeon`,
  };
}

export default async function Page() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }
  return <OrcamentosClient />;
}
