import Link from "next/link"
import { ArrowLeft, Trash2 } from "lucide-react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Lumeon — Exclusão de Conta e Dados",
  description:
    "Como solicitar a exclusão da sua conta Lumeon e dos seus dados pessoais, quais dados são removidos, quais são mantidos e por quanto tempo.",
}

const SUPPORT_EMAIL = "contato@lumeonapp.com"

export default function ExcluirContaPage() {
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
            Voltar
          </Link>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-4xl mx-auto px-6 py-12">
        {/* Title */}
        <div className="flex items-center gap-4 mb-10">
          <div className="w-12 h-12 bg-red-500/15 rounded-2xl flex items-center justify-center shrink-0">
            <Trash2 className="text-red-400" size={24} />
          </div>
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-white">
              Exclusão de Conta e Dados
            </h1>
            <p className="text-zinc-400 text-sm mt-1">
              Aplicativo Lumeon — última atualização: 25 de maio de 2026
            </p>
          </div>
        </div>

        <div className="space-y-10 text-zinc-300 leading-relaxed">
          <Section title="Sobre esta página">
            <p>
              Esta página explica como você, usuário do aplicativo{" "}
              <strong className="text-white">Lumeon</strong> (desenvolvido por{" "}
              <strong className="text-white">Lumeon</strong> e acessível em{" "}
              <a
                href="https://lumeonapp.com"
                className="text-primary-400 hover:text-primary-300 transition-colors"
              >
                lumeonapp.com
              </a>
              ), pode solicitar a exclusão da sua conta e dos dados pessoais
              associados a ela. Tratamos seus dados em conformidade com a LGPD
              (Lei nº 13.709/2018) e o GDPR.
            </p>
          </Section>

          {/* Etapas para solicitar */}
          <Section title="Como solicitar a exclusão da sua conta">
            <p>
              Para solicitar a exclusão da sua conta Lumeon e de todos os dados
              associados, siga as etapas abaixo:
            </p>
            <ol className="list-decimal list-inside space-y-3 text-zinc-300">
              <li>
                Envie um e-mail para{" "}
                <a
                  href={`mailto:${SUPPORT_EMAIL}?subject=Solicita%C3%A7%C3%A3o%20de%20exclus%C3%A3o%20de%20conta%20-%20Lumeon`}
                  className="text-primary-400 hover:text-primary-300 transition-colors font-medium"
                >
                  {SUPPORT_EMAIL}
                </a>{" "}
                com o assunto{" "}
                <strong className="text-white">
                  &ldquo;Solicitação de exclusão de conta&rdquo;</strong>.
              </li>
              <li>
                No corpo do e-mail, informe o{" "}
                <strong className="text-white">endereço de e-mail cadastrado</strong>{" "}
                na sua conta Lumeon, para que possamos localizá-la e confirmar
                sua identidade.
              </li>
              <li>
                Nossa equipe confirmará o recebimento e processará a exclusão em
                até <strong className="text-white">30 dias corridos</strong>,
                enviando uma confirmação por e-mail ao final.
              </li>
            </ol>
            <p className="text-zinc-400 text-sm">
              Por segurança, a solicitação deve partir do mesmo endereço de
              e-mail usado no cadastro. Caso não consiga, descreva a situação no
              e-mail para que possamos verificar sua identidade por outros meios.
            </p>
          </Section>

          {/* Dados excluídos */}
          <Section title="Dados que são excluídos">
            <p>
              Ao processar sua solicitação, excluímos de forma permanente os
              seguintes dados pessoais associados à sua conta:
            </p>
            <ul className="list-disc list-inside space-y-1 text-zinc-400">
              <li>Dados de cadastro (nome, e-mail e senha criptografada);</li>
              <li>
                Registros de uso do app (hábitos, tarefas, metas, eventos de
                agenda, refeições, ingestão de água, treinos e cronômetros);
              </li>
              <li>
                Dados financeiros importados via Open Finance/Pluggy e registros
                de gastos e contas;
              </li>
              <li>
                Histórico de mensagens e interações com o assistente (incluindo
                o bot de WhatsApp) e gravações/transcrições de voz;
              </li>
              <li>
                Dados de gamificação (XP, moedas, níveis, streaks, conquistas) e
                itens do Quarto 3D;
              </li>
              <li>
                Perfil social, conexões e qualquer conteúdo público associado ao
                seu usuário;
              </li>
              <li>Tokens de integração (Google Calendar, etc.).</li>
            </ul>
          </Section>

          {/* Dados mantidos */}
          <Section title="Dados que podem ser mantidos e período de retenção">
            <p>
              Alguns dados podem ser mantidos após a exclusão da conta, sempre de
              forma limitada e quando exigido por lei ou para fins legítimos:
            </p>
            <ul className="list-disc list-inside space-y-1 text-zinc-400">
              <li>
                <strong className="text-zinc-200">Registros fiscais e de pagamento:</strong>{" "}
                dados de transações e faturamento (processados por Stripe e/ou
                Apple) são retidos pelo prazo exigido pela legislação fiscal
                aplicável — em geral até{" "}
                <strong className="text-white">5 anos</strong>.
              </li>
              <li>
                <strong className="text-zinc-200">Registros legais/antifraude:</strong>{" "}
                informações mínimas necessárias para cumprir obrigações legais,
                resolver disputas e prevenir fraudes.
              </li>
              <li>
                <strong className="text-zinc-200">Backups:</strong> cópias de
                segurança são sobrescritas no ciclo normal de retenção e
                eliminadas em até <strong className="text-white">90 dias</strong>.
              </li>
              <li>
                <strong className="text-zinc-200">Dados anonimizados:</strong>{" "}
                podem ser mantidos de forma agregada e sem identificação para
                fins estatísticos.
              </li>
            </ul>
            <p className="text-zinc-400 text-sm">
              Os dados de pagamento são tratados diretamente pelos respectivos
              processadores (Stripe e Apple) conforme as políticas de privacidade
              deles. Não armazenamos números completos de cartão.
            </p>
          </Section>

          <Section title="Dúvidas">
            <p>
              Em caso de dúvidas sobre a exclusão de conta ou o tratamento dos
              seus dados, entre em contato pelo e-mail{" "}
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="text-primary-400 hover:text-primary-300 transition-colors font-medium"
              >
                {SUPPORT_EMAIL}
              </a>
              . Consulte também a nossa{" "}
              <Link
                href="/privacidade"
                className="text-primary-400 hover:text-primary-300 transition-colors"
              >
                Política de Privacidade
              </Link>
              .
            </p>
          </Section>
        </div>

        {/* Footer nav */}
        <div className="mt-12 pt-8 border-t border-slate-700/60 flex items-center gap-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-zinc-400 hover:text-zinc-200 transition-colors text-sm"
          >
            <ArrowLeft size={14} />
            Voltar ao início
          </Link>
          <Link
            href="/privacidade"
            className="text-primary-400 hover:text-primary-300 transition-colors text-sm"
          >
            Política de Privacidade
          </Link>
        </div>
      </main>
    </div>
  )
}

function Section({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section>
      <h2 className="text-xl font-semibold text-white mb-4">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  )
}
