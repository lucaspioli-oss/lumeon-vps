import { MessageCircle, ArrowUpRight } from "lucide-react";
import { getTranslations } from "next-intl/server";

const WHATSAPP_URL = process.env.NEXT_PUBLIC_WHATSAPP_COMMUNITY_URL;

export async function CommWhatsAppBanner() {
  if (!WHATSAPP_URL) return null;

  const t = await getTranslations("community");

  return (
    <a
      href={WHATSAPP_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative block rounded-2xl overflow-hidden border border-emerald-500/30 hover:border-emerald-400/60 transition-all"
      style={{
        background: `
          radial-gradient(120% 80% at 0% 0%, rgba(37,211,102,0.18) 0%, transparent 55%),
          radial-gradient(100% 70% at 100% 100%, rgba(16,185,129,0.10) 0%, transparent 60%),
          linear-gradient(180deg, rgba(15,23,42,0.92) 0%, rgba(11,15,26,0.96) 100%)
        `,
        boxShadow: "inset 3px 0 0 #25D366",
      }}
    >
      {/* scan-line top */}
      <div className="absolute top-0 left-0 right-0 h-px opacity-50 group-hover:opacity-100 transition-opacity bg-gradient-to-r from-transparent via-emerald-400 to-transparent" />

      {/* glow blob */}
      <div className="absolute -bottom-12 -right-12 w-40 h-40 rounded-full opacity-20 group-hover:opacity-30 transition-opacity pointer-events-none blur-3xl bg-emerald-400" />

      {/* grid pattern */}
      <div
        className="absolute inset-0 opacity-[0.04] pointer-events-none"
        style={{
          backgroundImage:
            "linear-gradient(#25D366 1px, transparent 1px), linear-gradient(90deg, #25D366 1px, transparent 1px)",
          backgroundSize: "28px 28px",
        }}
      />

      <div className="relative flex items-center gap-4 p-4 lg:p-5">
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105"
          style={{
            background: "linear-gradient(135deg, rgba(37,211,102,0.25), rgba(16,185,129,0.15))",
            border: "1px solid rgba(37,211,102,0.5)",
            boxShadow: "0 0 18px rgba(37,211,102,0.35), inset 0 0 14px rgba(37,211,102,0.15)",
          }}
        >
          <MessageCircle className="w-5 h-5" style={{ color: "#25D366" }} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-[10px] uppercase tracking-widest font-black text-emerald-300">
              {t("whatsappBanner.label")}
            </span>
          </div>
          <h3 className="text-sm lg:text-base font-bold text-zinc-100 leading-tight">
            {t("whatsappBanner.title")}
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5 hidden sm:block">
            {t("whatsappBanner.subtitle")}
          </p>
        </div>

        <div className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 group-hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 font-bold text-xs transition-colors">
          {t("whatsappBanner.join")}
          <ArrowUpRight className="w-3.5 h-3.5" />
        </div>
      </div>
    </a>
  );
}
