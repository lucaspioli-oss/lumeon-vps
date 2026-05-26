import Link from "next/link"
import {
  ArrowLeft,
  XCircle,
  Smartphone,
  Globe,
  MessageCircle,
  ExternalLink,
  HelpCircle,
} from "lucide-react"
import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("subscription.cancelPage")
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
  }
}

const SUPPORT_WHATSAPP_URL =
  "https://wa.me/5511940887781?text=" +
  encodeURIComponent(
    "Olá! Gostaria de cancelar minha assinatura do Lumeon.\nE-mail da conta: ",
  )

const APPLE_SUBSCRIPTIONS_URL = "https://apps.apple.com/account/subscriptions"

export default async function CancelarAssinaturaPage() {
  const t = await getTranslations("subscription.cancelPage")
  return (
    <div className="min-h-screen bg-surface-base">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-surface-base/80 backdrop-blur-lg border-b border-slate-700/60">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-zinc-400 hover:text-zinc-200 transition-colors text-sm"
          >
            <ArrowLeft size={16} />
            {t("back")}
          </Link>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-3xl mx-auto px-6 py-12">
        {/* Title */}
        <div className="flex items-center gap-4 mb-8">
          <div className="w-12 h-12 bg-red-500/15 rounded-2xl flex items-center justify-center shrink-0">
            <XCircle className="text-red-400" size={24} />
          </div>
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-white">
              {t("title")}
            </h1>
            <p className="text-zinc-400 text-sm mt-1">
              {t("subtitle")}
            </p>
          </div>
        </div>

        {/* Aviso geral */}
        <div className="rounded-2xl border border-slate-700/60 bg-surface-card p-5 mb-10">
          <p className="text-sm text-zinc-300 leading-relaxed">
            {t.rich("generalNotice", {
              strong: (chunks) => <strong className="text-white">{chunks}</strong>,
            })}
          </p>
        </div>

        <div className="space-y-8">
          {/* Cenário 1: App Store */}
          <section className="rounded-2xl border border-slate-700/60 bg-surface-card p-6 md:p-8">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 bg-primary-500/15 rounded-xl flex items-center justify-center shrink-0">
                <Smartphone className="text-primary-400" size={20} />
              </div>
              <h2 className="text-xl font-semibold text-white">
                {t("appStoreTitle")}
              </h2>
            </div>

            <p className="text-sm text-zinc-300 leading-relaxed mb-4">
              {t("appStoreText")}
            </p>

            <div className="rounded-xl bg-zinc-900/60 border border-zinc-800/80 p-5 mb-5">
              <p className="text-xs uppercase tracking-wider text-zinc-500 font-medium mb-3">
                {t("stepByStep")}
              </p>
              <ol className="space-y-2.5 text-sm text-zinc-300 leading-relaxed">
                <li className="flex gap-3">
                  <span className="text-primary-400 font-semibold shrink-0">1.</span>
                  <span>
                    {t.rich("appStep1", {
                      strong: (chunks) => <strong className="text-white">{chunks}</strong>,
                    })}
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="text-primary-400 font-semibold shrink-0">2.</span>
                  <span>
                    {t.rich("appStep2", {
                      strong: (chunks) => <strong className="text-white">{chunks}</strong>,
                    })}
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="text-primary-400 font-semibold shrink-0">3.</span>
                  <span>
                    {t.rich("appStep3", {
                      strong: (chunks) => <strong className="text-white">{chunks}</strong>,
                    })}
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="text-primary-400 font-semibold shrink-0">4.</span>
                  <span>
                    {t.rich("appStep4", {
                      strong: (chunks) => <strong className="text-white">{chunks}</strong>,
                    })}
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="text-primary-400 font-semibold shrink-0">5.</span>
                  <span>
                    {t.rich("appStep5", {
                      strong: (chunks) => <strong className="text-white">{chunks}</strong>,
                    })}
                  </span>
                </li>
              </ol>
            </div>

            <a
              href={APPLE_SUBSCRIPTIONS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full sm:w-auto py-3 px-5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-semibold text-sm transition-colors"
            >
              <ExternalLink size={16} />
              {t("openSubscriptionsManager")}
            </a>

            <p className="text-xs text-zinc-500 mt-3 leading-relaxed">
              {t("appStoreNote")}
            </p>
          </section>

          {/* Cenário 2: Site */}
          <section className="rounded-2xl border border-slate-700/60 bg-surface-card p-6 md:p-8">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 bg-emerald-500/15 rounded-xl flex items-center justify-center shrink-0">
                <Globe className="text-emerald-400" size={20} />
              </div>
              <h2 className="text-xl font-semibold text-white">
                {t("siteTitle")}
              </h2>
            </div>

            <p className="text-sm text-zinc-300 leading-relaxed mb-4">
              {t("siteText")}
            </p>

            <div className="rounded-xl bg-zinc-900/60 border border-zinc-800/80 p-5 mb-5">
              <p className="text-xs uppercase tracking-wider text-zinc-500 font-medium mb-2">
                {t("whatToSend")}
              </p>
              <ul className="space-y-1.5 text-sm text-zinc-300 leading-relaxed">
                <li className="flex gap-2">
                  <span className="text-emerald-400 shrink-0">•</span>
                  <span>
                    {t.rich("siteItem1", {
                      strong: (chunks) => <strong className="text-white">{chunks}</strong>,
                    })}
                  </span>
                </li>
                <li className="flex gap-2">
                  <span className="text-emerald-400 shrink-0">•</span>
                  <span>
                    {t("siteItem2")}
                  </span>
                </li>
              </ul>
            </div>

            <a
              href={SUPPORT_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full sm:w-auto py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors"
            >
              <MessageCircle size={16} />
              {t("openWhatsapp")}
            </a>

            <p className="text-xs text-zinc-500 mt-3 leading-relaxed">
              {t.rich("siteNote", {
                link: (chunks) => (
                  <a
                    href="mailto:contato@lumeonapp.com"
                    className="text-primary-400 hover:text-primary-300 transition-colors"
                  >
                    {chunks}
                  </a>
                ),
              })}
            </p>
          </section>

          {/* Cenário 3: Não sei */}
          <section className="rounded-2xl border border-slate-700/60 bg-surface-card p-6 md:p-8">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-zinc-500/15 rounded-xl flex items-center justify-center shrink-0">
                <HelpCircle className="text-zinc-300" size={20} />
              </div>
              <h2 className="text-xl font-semibold text-white">
                {t("unsureTitle")}
              </h2>
            </div>

            <p className="text-sm text-zinc-300 leading-relaxed">
              {t("unsureText")}
            </p>
          </section>
        </div>

        {/* Footer */}
        <div className="mt-16 pt-8 border-t border-slate-700/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <Link
            href="/"
            className="text-zinc-400 hover:text-zinc-200 transition-colors text-sm inline-flex items-center gap-2"
          >
            <ArrowLeft size={14} />
            {t("backToHome")}
          </Link>
          <div className="text-xs text-zinc-500">
            {t.rich("questions", {
              link: (chunks) => (
                <a
                  href="mailto:contato@lumeonapp.com"
                  className="text-primary-400 hover:text-primary-300 transition-colors"
                >
                  {chunks}
                </a>
              ),
            })}
          </div>
        </div>
      </main>
    </div>
  )
}
