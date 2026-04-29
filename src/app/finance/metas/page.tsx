import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { MetasClient } from "./metas-client";

export const metadata = {
  title: "Metas Financeiras | Lumeon",
};

export default async function Page() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  return <MetasClient />;
}
