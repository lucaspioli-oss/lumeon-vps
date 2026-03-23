import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { RankingClient } from "./ranking-client";

export default async function RankingPage() {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  return <RankingClient userId={session.user.id} />;
}
