import Link from "next/link"
import { ArrowLeft, FileText } from "lucide-react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Lumeon — Termos de Serviço",
  description: "Termos de Serviço do Lumeon",
}

export default function TermosPage() {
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
          <div className="w-12 h-12 bg-primary-500/20 rounded-2xl flex items-center justify-center shrink-0">
            <FileText className="text-primary-400" size={24} />
          </div>
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-white">
              Termos de Serviço
            </h1>
            <p className="text-zinc-400 text-sm mt-1">
              Última atualização: Fevereiro de 2026
            </p>
          </div>
        </div>

        <div className="space-y-10 text-zinc-300 leading-relaxed">
          {/* Introdução */}
          <Section title="1. Aceitação dos Termos">
            <p>
              Estes Termos de Serviço (&quot;Termos&quot;) regem o uso do aplicativo{" "}
              <strong className="text-white">Lumeon</strong>, acessível em{" "}
              <span className="text-primary-400">lumeonapp.com</span>. Ao criar uma conta
              ou utilizar o Lumeon, você concorda integralmente com estes Termos.
            </p>
            <p>
              Caso não concorde com qualquer disposição destes Termos, você não deverá
              utilizar o aplicativo. Recomendamos a leitura atenta e periódica deste
              documento.
            </p>
          </Section>

          {/* Descrição do Serviço */}
          <Section title="2. Descrição do Serviço">
            <p>
              O Lumeon é um aplicativo de produtividade e bem-estar pessoal que oferece
              as seguintes funcionalidades:
            </p>
            <ul className="list-disc list-inside space-y-1 text-zinc-400">
              <li>Acompanhamento e gamificação de hábitos diários</li>
              <li>Gerenciamento de tarefas com prioridades e reordenação</li>
              <li>Registro e análise nutricional de refeições com inteligência artificial</li>
              <li>Controle financeiro manual e via Open Finance (Pluggy)</li>
              <li>Timers de produtividade (Pomodoro e cronômetro)</li>
              <li>Calendário integrado com Google Calendar</li>
              <li>Dashboard personalizável com widgets arrastáveis</li>
              <li>Notificações via WhatsApp</li>
              <li>Assistente de voz Lu com inteligência artificial</li>
              <li>Sistema de gamificação com XP, moedas, níveis e streaks</li>
            </ul>
            <p>
              O serviço é fornecido &quot;como está&quot; (as is) e pode ser atualizado,
              modificado ou descontinuado a qualquer momento, com aviso prévio quando possível.
            </p>
          </Section>

          {/* Conta do Usuário */}
          <Section title="3. Conta do Usuário">
            <SubSection title="3.1 Criação de Conta">
              <p>
                Para utilizar o Lumeon, é necessário criar uma conta fornecendo nome, endereço
                de e-mail válido e uma senha. Você é responsável por manter a confidencialidade
                de suas credenciais de acesso.
              </p>
            </SubSection>

            <SubSection title="3.2 Responsabilidade da Conta">
              <p>Você é inteiramente responsável por:</p>
              <ul className="list-disc list-inside space-y-1 text-zinc-400">
                <li>Todas as atividades realizadas em sua conta</li>
                <li>Manter sua senha segura e não compartilhá-la com terceiros</li>
                <li>Notificar imediatamente o Lumeon sobre qualquer uso não autorizado</li>
                <li>Garantir que as informações fornecidas são precisas e atualizadas</li>
              </ul>
            </SubSection>

            <SubSection title="3.3 Uma Conta por Pessoa">
              <p>
                Cada usuário deve manter apenas uma conta. A criação de múltiplas contas por
                uma mesma pessoa poderá resultar na suspensão ou exclusão das contas.
              </p>
            </SubSection>
          </Section>

          {/* Uso Aceitável */}
          <Section title="4. Uso Aceitável">
            <p>Ao utilizar o Lumeon, você concorda em não:</p>
            <ul className="list-disc list-inside space-y-2 text-zinc-400">
              <li>
                Utilizar o serviço para qualquer finalidade ilegal ou não autorizada
              </li>
              <li>
                Tentar acessar, modificar ou interferir em áreas restritas do sistema,
                servidores ou redes conectadas ao serviço
              </li>
              <li>
                Enviar ou transmitir vírus, malware ou qualquer código de natureza destrutiva
              </li>
              <li>
                Realizar engenharia reversa, descompilar ou tentar extrair o código-fonte
                do aplicativo
              </li>
              <li>
                Utilizar bots, scrapers ou ferramentas automatizadas para acessar o serviço
                sem autorização
              </li>
              <li>
                Inserir dados falsos, enganosos ou ofensivos no sistema
              </li>
              <li>
                Compartilhar sua conta ou credenciais com terceiros
              </li>
              <li>
                Revender, sublicenciar ou explorar comercialmente o serviço sem autorização
                expressa
              </li>
            </ul>
            <p>
              O descumprimento destas regras poderá resultar na suspensão ou encerramento
              da sua conta, sem aviso prévio.
            </p>
          </Section>

          {/* Propriedade Intelectual */}
          <Section title="5. Propriedade Intelectual">
            <SubSection title="5.1 Direitos do Lumeon">
              <p>
                Todo o conteúdo, design, código-fonte, marca, logotipo, interface e
                funcionalidades do Lumeon são de propriedade exclusiva do Lumeon e estão
                protegidos pelas leis brasileiras de propriedade intelectual e direitos
                autorais.
              </p>
              <p>
                É expressamente proibida a reprodução, distribuição, modificação ou uso
                comercial de qualquer parte do aplicativo sem autorização prévia e por escrito.
              </p>
            </SubSection>

            <SubSection title="5.2 Conteúdo do Usuário">
              <p>
                Você mantém a propriedade de todos os dados e conteúdos que inserir no Lumeon
                (hábitos, tarefas, refeições, transações, eventos, etc.). Ao utilizar o serviço,
                você nos concede uma licença limitada, não exclusiva e revogável para processar
                esses dados exclusivamente com o objetivo de fornecer o serviço.
              </p>
              <p>
                Não utilizamos seu conteúdo para fins publicitários nem o compartilhamos com
                terceiros, exceto quando necessário para o funcionamento do serviço (conforme
                descrito na Política de Privacidade).
              </p>
            </SubSection>
          </Section>

          {/* Integrações com Terceiros */}
          <Section title="6. Integrações com Terceiros">
            <p>
              O Lumeon oferece integrações com serviços de terceiros, incluindo:
            </p>
            <ul className="list-disc list-inside space-y-1 text-zinc-400">
              <li>
                <strong className="text-zinc-300">Pluggy (Open Finance):</strong> para conexão
                com instituições financeiras
              </li>
              <li>
                <strong className="text-zinc-300">Google Calendar:</strong> para sincronização
                de eventos
              </li>
              <li>
                <strong className="text-zinc-300">OpenAI:</strong> para funcionalidades de
                inteligência artificial
              </li>
              <li>
                <strong className="text-zinc-300">WhatsApp:</strong> para envio de notificações
              </li>
            </ul>
            <p>
              Essas integrações são opcionais e requerem seu consentimento explícito. O Lumeon
              não se responsabiliza pelo funcionamento, disponibilidade ou políticas de
              privacidade de serviços de terceiros. O uso dessas integrações está sujeito aos
              termos e políticas dos respectivos provedores.
            </p>
          </Section>

          {/* Inteligência Artificial */}
          <Section title="7. Uso de Inteligência Artificial">
            <p>
              O Lumeon utiliza modelos de inteligência artificial (OpenAI GPT-4o-mini e TTS-1)
              para as seguintes funcionalidades:
            </p>
            <ul className="list-disc list-inside space-y-1 text-zinc-400">
              <li>Classificação automática de transações financeiras</li>
              <li>Estimativa nutricional de refeições (por foto, texto, código de barras ou rótulo)</li>
              <li>Geração de planos alimentares personalizados</li>
              <li>Análise financeira e insights</li>
              <li>Assistente de voz Lu (processamento de comandos e síntese de fala)</li>
            </ul>
            <p>
              Os resultados gerados por IA são estimativas e sugestões, não devendo ser
              considerados como aconselhamento médico, nutricional ou financeiro profissional.
              O Lumeon não se responsabiliza por decisões tomadas com base nas informações
              geradas pela inteligência artificial.
            </p>
          </Section>

          {/* Gamificação */}
          <Section title="8. Sistema de Gamificação">
            <p>
              O Lumeon possui um sistema de gamificação com XP, moedas, níveis e streaks.
              Estes elementos são puramente virtuais e não possuem valor monetário real.
              Não é possível trocar, vender, transferir ou converter XP, moedas ou qualquer
              item virtual em dinheiro ou bens reais.
            </p>
            <p>
              O Lumeon reserva-se o direito de ajustar, resetar ou modificar o sistema de
              gamificação a qualquer momento para manter o equilíbrio e a qualidade do serviço.
            </p>
          </Section>

          {/* Limitação de Responsabilidade */}
          <Section title="9. Limitação de Responsabilidade">
            <p>
              Na extensão máxima permitida pela legislação aplicável, o Lumeon e seus
              desenvolvedores não serão responsáveis por:
            </p>
            <ul className="list-disc list-inside space-y-2 text-zinc-400">
              <li>
                <strong className="text-zinc-300">Danos indiretos:</strong> incluindo perda de
                dados, lucros cessantes, danos morais ou consequenciais decorrentes do uso ou
                impossibilidade de uso do serviço
              </li>
              <li>
                <strong className="text-zinc-300">Decisões do usuário:</strong> ações tomadas
                com base em dados, análises ou sugestões fornecidas pelo aplicativo, incluindo
                informações geradas por inteligência artificial
              </li>
              <li>
                <strong className="text-zinc-300">Serviços de terceiros:</strong> falhas,
                indisponibilidade ou alterações nos serviços integrados (Pluggy, Google, OpenAI,
                WhatsApp)
              </li>
              <li>
                <strong className="text-zinc-300">Precisão dos dados:</strong> imprecisões em
                estimativas nutricionais, classificações financeiras ou qualquer outra análise
                automatizada
              </li>
              <li>
                <strong className="text-zinc-300">Interrupções:</strong> indisponibilidade
                temporária do serviço por manutenção, atualizações ou eventos fora de nosso
                controle
              </li>
            </ul>
            <p>
              O Lumeon não substitui acompanhamento médico, nutricional ou financeiro
              profissional. Consulte sempre profissionais qualificados antes de tomar decisões
              importantes sobre saúde ou finanças.
            </p>
          </Section>

          {/* Disponibilidade */}
          <Section title="10. Disponibilidade do Serviço">
            <p>
              O Lumeon se esforça para manter o serviço disponível 24 horas por dia, 7 dias
              por semana. No entanto, não garantimos disponibilidade ininterrupta. O serviço
              pode estar temporariamente indisponível por:
            </p>
            <ul className="list-disc list-inside space-y-1 text-zinc-400">
              <li>Manutenção programada ou de emergência</li>
              <li>Atualizações de sistema</li>
              <li>Problemas técnicos ou de infraestrutura</li>
              <li>Eventos de força maior</li>
            </ul>
          </Section>

          {/* Encerramento */}
          <Section title="11. Encerramento de Conta">
            <SubSection title="11.1 Pelo Usuário">
              <p>
                Você pode solicitar o encerramento da sua conta a qualquer momento. Ao
                encerrar sua conta, todos os seus dados serão permanentemente excluídos em
                até 30 (trinta) dias, conforme descrito na Política de Privacidade.
              </p>
            </SubSection>

            <SubSection title="11.2 Pelo Lumeon">
              <p>
                O Lumeon poderá suspender ou encerrar sua conta, sem aviso prévio, caso:
              </p>
              <ul className="list-disc list-inside space-y-1 text-zinc-400">
                <li>Você viole estes Termos de Serviço</li>
                <li>Você utilize o serviço de forma abusiva ou fraudulenta</li>
                <li>Seja necessário por motivos legais ou de segurança</li>
                <li>O serviço seja descontinuado</li>
              </ul>
            </SubSection>
          </Section>

          {/* Isenção de Garantias */}
          <Section title="12. Isenção de Garantias">
            <p>
              O Lumeon é fornecido &quot;como está&quot; (as is) e &quot;conforme
              disponível&quot; (as available), sem garantias de qualquer tipo, expressas ou
              implícitas, incluindo, mas não se limitando a, garantias de comercialidade,
              adequação a uma finalidade específica ou não violação.
            </p>
            <p>
              Não garantimos que o serviço será ininterrupto, livre de erros, seguro ou que
              atenda a todas as suas expectativas. O uso do serviço é por sua conta e risco.
            </p>
          </Section>

          {/* Alterações nos Termos */}
          <Section title="13. Alterações nos Termos">
            <p>
              Reservamo-nos o direito de modificar estes Termos de Serviço a qualquer momento.
              Alterações significativas serão comunicadas por meio do aplicativo ou por e-mail
              com antecedência razoável.
            </p>
            <p>
              O uso continuado do Lumeon após a publicação das alterações constitui sua
              concordância com os termos revisados. Caso não concorde com as alterações, você
              deverá interromper o uso do serviço e solicitar o encerramento da sua conta.
            </p>
          </Section>

          {/* Legislação Aplicável */}
          <Section title="14. Legislação Aplicável e Foro">
            <p>
              Estes Termos são regidos pelas leis da República Federativa do Brasil. Para a
              resolução de quaisquer controvérsias decorrentes destes Termos, fica eleito o
              foro da comarca do domicílio do usuário, conforme disposto no Código de Defesa
              do Consumidor (Lei n. 8.078/1990).
            </p>
          </Section>

          {/* Disposições Gerais */}
          <Section title="15. Disposições Gerais">
            <ul className="list-disc list-inside space-y-2 text-zinc-400">
              <li>
                Se qualquer disposição destes Termos for considerada inválida ou inexequível,
                as demais disposições permanecerão em pleno vigor e efeito.
              </li>
              <li>
                A tolerância quanto ao descumprimento de qualquer disposição não constituirá
                renúncia ao direito de exigir o cumprimento posterior.
              </li>
              <li>
                Estes Termos constituem o acordo integral entre você e o Lumeon em relação
                ao uso do serviço, substituindo quaisquer acordos anteriores.
              </li>
            </ul>
          </Section>

          {/* Contato */}
          <Section title="16. Contato">
            <p>
              Para dúvidas ou questões sobre estes Termos de Serviço, entre em contato conosco:
            </p>
            <div className="bg-surface-card rounded-2xl border border-slate-700/60 p-6 mt-4">
              <p className="text-white font-medium">Vivid Digital Ltda</p>
              <p className="text-zinc-400 mb-2 text-sm">
                CNPJ 50.313.798/0001-08 · Rua Caldas Novas, 50 — Conj. 85, Bethaville I,
                Barueri/SP, CEP 06404-301 · empresa responsável pelo aplicativo Lumeon
              </p>
              <p className="text-zinc-400">
                E-mail:{" "}
                <a
                  href="mailto:contato@lumeonapp.com"
                  className="text-primary-400 hover:text-primary-300 transition-colors"
                >
                  contato@lumeonapp.com
                </a>
              </p>
              <p className="text-zinc-400">
                Website:{" "}
                <a
                  href="https://lumeonapp.com"
                  className="text-primary-400 hover:text-primary-300 transition-colors"
                >
                  lumeonapp.com
                </a>
              </p>
            </div>
          </Section>
        </div>

        {/* Footer link */}
        <div className="mt-16 pt-8 border-t border-slate-700/60 flex items-center justify-between">
          <Link
            href="/"
            className="text-zinc-400 hover:text-zinc-200 transition-colors text-sm inline-flex items-center gap-2"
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

function SubSection({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="mt-4">
      <h3 className="text-base font-medium text-zinc-200 mb-2">{title}</h3>
      {children}
    </div>
  )
}
