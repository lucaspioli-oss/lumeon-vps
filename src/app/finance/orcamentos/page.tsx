import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { OrcamentosClient } from "./orcamentos-client";

export const metadata = {
  title: "Orçamentos | Lumeon",
};

export default async function Page() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }
  return <OrcamentosClient />;
}
