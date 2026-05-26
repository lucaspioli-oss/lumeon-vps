import Link from "next/link"
import {
  ArrowLeft,
  LifeBuoy,
  Mail,
  Clock,
  User,
  CreditCard,
  Sparkles,
  Shield,
  Settings,
  ChevronDown,
} from "lucide-react"
import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("system")
  return {
    title: t("support.metaTitle"),
    description: t("support.metaDescription"),
  }
}

const SUPPORT_EMAIL = "contato@lumeonapp.com"

export default async function SuportePage() {
  const t = await getTranslations("system")

  return (
    <div className="min-h-screen bg-surface-base">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-surface-base/80 backdrop-blur-lg border-b border-slate-700/60">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-zinc-400 hover:text-zinc-200 transition-colors text-sm"
          >
            <ArrowLeft size={16} />
            {t("support.back")}
          </Link>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-4xl mx-auto px-6 py-12">
        {/* Title */}
        <div className="flex items-center gap-4 mb-6">
          <div className="w-12 h-12 bg-primary-500/20 rounded-2xl flex items-center justify-center shrink-0">
            <LifeBuoy className="text-primary-400" size={24} />
          </div>
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-white">
              {t("support.heading")}
            </h1>
            <p className="text-zinc-400 text-sm mt-1">
              {t("support.subheading")}
            </p>
          </div>
        </div>

        {/* Contato em destaque */}
        <div className="bg-surface-card rounded-2xl border border-slate-700/60 p-6 md:p-8 mb-12">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <h2 className="text-lg font-semibold text-white mb-1">
                {t("support.contactTitle")}
              </h2>
              <p className="text-zinc-400 text-sm max-w-md">
                {t.rich("support.contactDescription", {
                  strong: (chunks) => (
                    <strong className="text-zinc-200">{chunks}</strong>
                  ),
                })}
              </p>
              <p className="text-zinc-500 text-xs mt-3 inline-flex items-center gap-1.5">
                <Clock size={13} />
                {t("support.contactHours")}
              </p>
            </div>
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=Suporte%20Lumeon`}
              className="inline-flex items-center justify-center gap-2 bg-primary-500 hover:bg-primary-600 text-white font-medium rounded-xl px-5 py-3 transition-colors shrink-0"
            >
              <Mail size={18} />
              {SUPPORT_EMAIL}
            </a>
          </div>
        </div>

        {/* Perguntas Frequentes */}
        <div className="mb-12">
          <h2 className="text-xl font-semibold text-white mb-6">
            {t("support.faqTitle")}
          </h2>

          {/* Conta e acesso */}
          <FaqGroup icon={<User size={18} />} title={t("support.groupAccount")}>
            <Faq question={t("support.q1Question")}>
              <p>
                {t.rich("support.q1Answer", {
                  strong: (chunks) => <strong className="text-zinc-200">{chunks}</strong>,
                  link: (chunks) => <ExternalLink href="https://lumeonapp.com">{chunks}</ExternalLink>,
                })}
              </p>
            </Faq>
            <Faq question={t("support.q2Question")}>
              <p>
                {t.rich("support.q2Answer", {
                  strong: (chunks) => <strong className="text-zinc-200">{chunks}</strong>,
                })}
              </p>
            </Faq>
            <Faq question={t("support.q3Question")}>
              <p>
                {t.rich("support.q3Answer", {
                  strong: (chunks) => <strong className="text-zinc-200">{chunks}</strong>,
                  link: (chunks) => <InternalLink href="/privacidade">{chunks}</InternalLink>,
                })}
              </p>
            </Faq>
          </FaqGroup>

          {/* Assinatura e pagamento */}
          <FaqGroup icon={<CreditCard size={18} />} title={t("support.groupBilling")}>
            <Faq question={t("support.q4Question")}>
              <p>{t("support.q4Answer")}</p>
            </Faq>
            <Faq question={t("support.q5Question")}>
              <p>
                {t.rich("support.q5Answer1", {
                  strong: (chunks) => <strong className="text-zinc-200">{chunks}</strong>,
                })}
              </p>
              <p>
                {t.rich("support.q5Answer2", {
                  strong: (chunks) => <strong className="text-zinc-200">{chunks}</strong>,
                })}
              </p>
            </Faq>
            <Faq question={t("support.q6Question")}>
              <p>
                {t.rich("support.q6Answer", {
                  link: (chunks) => <ExternalLink href="https://reportaproblem.apple.com">{chunks}</ExternalLink>,
                })}
              </p>
            </Faq>
          </FaqGroup>

          {/* Recursos do app */}
          <FaqGroup icon={<Sparkles size={18} />} title={t("support.groupFeatures")}>
            <Faq question={t("support.q7Question")}>
              <p>
                {t.rich("support.q7Answer", {
                  strong: (chunks) => <strong className="text-zinc-200">{chunks}</strong>,
                })}
              </p>
            </Faq>
            <Faq question={t("support.q8Question")}>
              <p>{t("support.q8Answer")}</p>
            </Faq>
            <Faq question={t("support.q9Question")}>
              <p>{t("support.q9Answer")}</p>
            </Faq>
          </FaqGroup>

          {/* Privacidade e segurança */}
          <FaqGroup icon={<Shield size={18} />} title={t("support.groupPrivacy")}>
            <Faq question={t("support.q10Question")}>
              <p>
                {t.rich("support.q10Answer", {
                  link: (chunks) => <InternalLink href="/privacidade">{chunks}</InternalLink>,
                })}
              </p>
            </Faq>
            <Faq question={t("support.q11Question")}>
              <p>{t("support.q11Answer")}</p>
            </Faq>
          </FaqGroup>

          {/* Problemas técnicos */}
          <FaqGroup icon={<Settings size={18} />} title={t("support.groupTechnical")}>
            <Faq question={t("support.q12Question")}>
              <p>
                {t.rich("support.q12Answer", {
                  email: SUPPORT_EMAIL,
                  link: (chunks) => <ExternalLink href={`mailto:${SUPPORT_EMAIL}`}>{chunks}</ExternalLink>,
                })}
              </p>
            </Faq>
            <Faq question={t("support.q13Question")}>
              <p>
                {t.rich("support.q13Answer", {
                  email: SUPPORT_EMAIL,
                  link: (chunks) => <ExternalLink href={`mailto:${SUPPORT_EMAIL}`}>{chunks}</ExternalLink>,
                })}
              </p>
            </Faq>
          </FaqGroup>
        </div>

        {/* Footer link */}
        <div className="mt-16 pt-8 border-t border-slate-700/60 flex flex-col sm:flex-row items-center justify-between gap-4">
          <Link
            href="/"
            className="text-zinc-400 hover:text-zinc-200 transition-colors text-sm inline-flex items-center gap-2"
          >
            <ArrowLeft size={14} />
            {t("support.footerBack")}
          </Link>
          <div className="flex items-center gap-5 text-sm">
            <Link
              href="/privacidade"
              className="text-primary-400 hover:text-primary-300 transition-colors"
            >
              {t("support.privacy")}
            </Link>
            <Link
              href="/termos"
              className="text-primary-400 hover:text-primary-300 transition-colors"
            >
              {t("support.terms")}
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}

function FaqGroup({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="mb-8">
      <h3 className="flex items-center gap-2.5 text-base font-medium text-zinc-200 mb-3">
        <span className="text-primary-400">{icon}</span>
        {title}
      </h3>
      <div className="space-y-3">{children}</div>
    </section>
  )
}

function Faq({
  question,
  children,
}: {
  question: string
  children: React.ReactNode
}) {
  return (
    <details className="group bg-surface-card rounded-2xl border border-slate-700/60 overflow-hidden">
      <summary className="flex items-center justify-between gap-4 cursor-pointer list-none px-5 py-4 text-zinc-100 hover:text-white transition-colors [&::-webkit-details-marker]:hidden">
        <span className="font-medium">{question}</span>
        <ChevronDown
          size={18}
          className="text-zinc-500 shrink-0 transition-transform duration-200 group-open:rotate-180"
        />
      </summary>
      <div className="px-5 pb-5 pt-0 space-y-3 text-zinc-400 leading-relaxed text-sm">
        {children}
      </div>
    </details>
  )
}

function InternalLink({
  href,
  children,
}: {
  href: string
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      className="text-primary-400 hover:text-primary-300 transition-colors"
    >
      {children}
    </Link>
  )
}

function ExternalLink({
  href,
  children,
}: {
  href: string
  children: React.ReactNode
}) {
  return (
    <a
      href={href}
      className="text-primary-400 hover:text-primary-300 transition-colors"
    >
      {children}
    </a>
  )
}
