import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import MktClient from "./mkt-client";

export const metadata: Metadata = {
  title: "Central de Marketing · Lumeon",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function MktPage() {
  // O middleware já barra /mkt, mas repetir aqui garante que a página nunca
  // renderize dados de receita se o matcher mudar.
  const session = await auth();
  if (!isAdmin(session?.user?.email)) redirect("/dash");

  return <MktClient />;
}
