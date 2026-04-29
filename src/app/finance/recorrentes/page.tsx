import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { RecorrentesClient } from "./recorrentes-client";

export const metadata = {
  title: "Despesas recorrentes | Lumeon",
};

export default async function Page() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  return <RecorrentesClient />;
}
