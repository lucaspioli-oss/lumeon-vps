import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { MessagesClient } from "./messages-client";

export default async function MessagesPage() {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  return <MessagesClient userId={session.user.id} />;
}
