import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { ProposeCommunityForm } from "@/components/community/propose-community-form";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ProposeCommunityPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?next=/comunidade/propor");

  const t = await getTranslations("community");

  return (
    <div className="max-w-2xl mx-auto px-5 lg:px-8 py-8">
      <Link
        href="/comunidade/explorar"
        className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-200 mb-6"
      >
        <ChevronLeft className="w-4 h-4" />
        {t("propose.back")}
      </Link>

      <div className="mb-6">
        <h1 className="text-3xl font-bold text-zinc-100 mb-2">
          {t("propose.title")}
        </h1>
        <p className="text-zinc-400">
          {t("propose.subtitle")}
        </p>
      </div>

      <ProposeCommunityForm />
    </div>
  );
}
