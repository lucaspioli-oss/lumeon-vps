import Link from "next/link"
import { ArrowLeft, FileText } from "lucide-react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Lumeon — Termos de Servico",
  description: "Termos de Servico do Lumeon",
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
              Termos de Servico
            </h1>
            <p className="text-zinc-400 text-sm mt-1">
              Ultima atualizacao: Fevereiro de 2026
            </p>
          </div>
        </div>

        <div className="space-y-10 text-zinc-300 leading-relaxed">
          {/* Introducao */}
          <Section title="1. Aceitacao dos Termos">
            <p>
              Estes Termos de Servico (&quot;Termos&quot;) regem o uso do aplicativo{" "}
              <strong className="text-white">Lumeon</strong>, acessivel em{" "}
              <span className="text-primary-400">lumeonapp.com</span>. Ao criar uma conta
              ou utilizar o Lumeon, voce concorda integralmente com estes Termos.
            </p>
            <p>
              Caso nao concorde com qualquer disposicao destes Termos, voce nao devera
              utilizar o aplicativo. Recomendamos a leitura atenta e periodica deste
              documento.
            </p>
          </Section>

          {/* Descricao do Servico */}
          <Section title="2. Descricao do Servico">
            <p>
              O Lumeon e um aplicativo de produtividade e bem-estar pessoal que oferece
              as seguintes funcionalidades:
            </p>
            <ul className="list-disc list-inside space-y-1 text-zinc-400">
              <li>Acompanhamento e gamificacao de habitos diarios</li>
              <li>Gerenciamento de tarefas com prioridades e reordenacao</li>
              <li>Registro e analise nutricional de refeicoes com inteligencia artificial</li>
              <li>Controle financeiro manual e via Open Finance (Pluggy)</li>
              <li>Timers de produtividade (Pomodoro e cronometro)</li>
              <li>Calendario integrado com Google Calendar</li>
              <li>Dashboard personalizavel com widgets arrastáveis</li>
              <li>Notificacoes via WhatsApp</li>
              <li>Assistente de voz Lu com inteligencia artificial</li>
              <li>Sistema de gamificacao com XP, moedas, niveis e streaks</li>
            </ul>
            <p>
              O servico e fornecido &quot;como esta&quot; (as is) e pode ser atualizado,
              modificado ou descontinuado a qualquer momento, com aviso previo quando possivel.
            </p>
          </Section>

          {/* Conta do Usuario */}
          <Section title="3. Conta do Usuario">
            <SubSection title="3.1 Criacao de Conta">
              <p>
                Para utilizar o Lumeon, e necessario criar uma conta fornecendo nome, endereco
                de e-mail valido e uma senha. Voce e responsavel por manter a confidencialidade
                de suas credenciais de acesso.
              </p>
            </SubSection>

            <SubSection title="3.2 Responsabilidade da Conta">
              <p>Voce e inteiramente responsavel por:</p>
              <ul className="list-disc list-inside space-y-1 text-zinc-400">
                <li>Todas as atividades realizadas em sua conta</li>
                <li>Manter sua senha segura e nao compartilha-la com terceiros</li>
                <li>Notificar imediatamente o Lumeon sobre qualquer uso nao autorizado</li>
                <li>Garantir que as informacoes fornecidas sao precisas e atualizadas</li>
              </ul>
            </SubSection>

            <SubSection title="3.3 Uma Conta por Pessoa">
              <p>
                Cada usuario deve manter apenas uma conta. A criacao de multiplas contas por
                uma mesma pessoa podera resultar na suspensao ou exclusao das contas.
              </p>
            </SubSection>
          </Section>

          {/* Uso Aceitavel */}
          <Section title="4. Uso Aceitavel">
            <p>Ao utilizar o Lumeon, voce concorda em nao:</p>
            <ul className="list-disc list-inside space-y-2 text-zinc-400">
              <li>
                Utilizar o servico para qualquer finalidade ilegal ou nao autorizada
              </li>
              <li>
                Tentar acessar, modificar ou interferir em areas restritas do sistema,
                servidores ou redes conectadas ao servico
              </li>
              <li>
                Enviar ou transmitir virus, malware ou qualquer codigo de natureza destrutiva
              </li>
              <li>
                Realizar engenharia reversa, descompilar ou tentar extrair o codigo-fonte
                do aplicativo
              </li>
              <li>
                Utilizar bots, scrapers ou ferramentas automatizadas para acessar o servico
                sem autorizacao
              </li>
              <li>
                Inserir dados falsos, enganosos ou ofensivos no sistema
              </li>
              <li>
                Compartilhar sua conta ou credenciais com terceiros
              </li>
              <li>
                Revender, sublicenciar ou explorar comercialmente o servico sem autorizacao
                expressa
              </li>
            </ul>
            <p>
              O descumprimento destas regras podera resultar na suspensao ou encerramento
              da sua conta, sem aviso previo.
            </p>
          </Section>

          {/* Propriedade Intelectual */}
          <Section title="5. Propriedade Intelectual">
            <SubSection title="5.1 Direitos do Lumeon">
              <p>
                Todo o conteudo, design, codigo-fonte, marca, logotipo, interface e
                funcionalidades do Lumeon sao de propriedade exclusiva do Lumeon e estao
                protegidos pelas leis brasileiras de propriedade intelectual e direitos
                autorais.
              </p>
              <p>
                E expressamente proibida a reproducao, distribuicao, modificacao ou uso
                comercial de qualquer parte do aplicativo sem autorizacao previa e por escrito.
              </p>
            </SubSection>

            <SubSection title="5.2 Conteudo do Usuario">
              <p>
                Voce mantem a propriedade de todos os dados e conteudos que inserir no Lumeon
                (habitos, tarefas, refeicoes, transacoes, eventos, etc.). Ao utilizar o servico,
                voce nos concede uma licenca limitada, nao exclusiva e revogavel para processar
                esses dados exclusivamente com o objetivo de fornecer o servico.
              </p>
              <p>
                Nao utilizamos seu conteudo para fins publicitarios nem o compartilhamos com
                terceiros, exceto quando necessario para o funcionamento do servico (conforme
                descrito na Politica de Privacidade).
              </p>
            </SubSection>
          </Section>

          {/* Integracoes com Terceiros */}
          <Section title="6. Integracoes com Terceiros">
            <p>
              O Lumeon oferece integracoes com servicos de terceiros, incluindo:
            </p>
            <ul className="list-disc list-inside space-y-1 text-zinc-400">
              <li>
                <strong className="text-zinc-300">Pluggy (Open Finance):</strong> para conexao
                com instituicoes financeiras
              </li>
              <li>
                <strong className="text-zinc-300">Google Calendar:</strong> para sincronizacao
                de eventos
              </li>
              <li>
                <strong className="text-zinc-300">OpenAI:</strong> para funcionalidades de
                inteligencia artificial
              </li>
              <li>
                <strong className="text-zinc-300">WhatsApp:</strong> para envio de notificacoes
              </li>
            </ul>
            <p>
              Essas integracoes sao opcionais e requerem seu consentimento explicito. O Lumeon
              nao se responsabiliza pelo funcionamento, disponibilidade ou politicas de
              privacidade de servicos de terceiros. O uso dessas integracoes esta sujeito aos
              termos e politicas dos respectivos provedores.
            </p>
          </Section>

          {/* Inteligencia Artificial */}
          <Section title="7. Uso de Inteligencia Artificial">
            <p>
              O Lumeon utiliza modelos de inteligencia artificial (OpenAI GPT-4o-mini e TTS-1)
              para as seguintes funcionalidades:
            </p>
            <ul className="list-disc list-inside space-y-1 text-zinc-400">
              <li>Classificacao automatica de transacoes financeiras</li>
              <li>Estimativa nutricional de refeicoes (por foto, texto, codigo de barras ou rotulo)</li>
              <li>Geracao de planos alimentares personalizados</li>
              <li>Analise financeira e insights</li>
              <li>Assistente de voz Lu (processamento de comandos e sintese de fala)</li>
            </ul>
            <p>
              Os resultados gerados por IA sao estimativas e sugestoes, nao devendo ser
              considerados como aconselhamento medico, nutricional ou financeiro profissional.
              O Lumeon nao se responsabiliza por decisoes tomadas com base nas informacoes
              geradas pela inteligencia artificial.
            </p>
          </Section>

          {/* Gamificacao */}
          <Section title="8. Sistema de Gamificacao">
            <p>
              O Lumeon possui um sistema de gamificacao com XP, moedas, niveis e streaks.
              Estes elementos sao puramente virtuais e nao possuem valor monetario real.
              Nao e possivel trocar, vender, transferir ou converter XP, moedas ou qualquer
              item virtual em dinheiro ou bens reais.
            </p>
            <p>
              O Lumeon reserva-se o direito de ajustar, resetar ou modificar o sistema de
              gamificacao a qualquer momento para manter o equilibrio e a qualidade do servico.
            </p>
          </Section>

          {/* Limitacao de Responsabilidade */}
          <Section title="9. Limitacao de Responsabilidade">
            <p>
              Na extensao maxima permitida pela legislacao aplicavel, o Lumeon e seus
              desenvolvedores nao serao responsaveis por:
            </p>
            <ul className="list-disc list-inside space-y-2 text-zinc-400">
              <li>
                <strong className="text-zinc-300">Danos indiretos:</strong> incluindo perda de
                dados, lucros cessantes, danos morais ou consequenciais decorrentes do uso ou
                impossibilidade de uso do servico
              </li>
              <li>
                <strong className="text-zinc-300">Decisoes do usuario:</strong> acoes tomadas
                com base em dados, analises ou sugestoes fornecidas pelo aplicativo, incluindo
                informacoes geradas por inteligencia artificial
              </li>
              <li>
                <strong className="text-zinc-300">Servicos de terceiros:</strong> falhas,
                indisponibilidade ou alteracoes nos servicos integrados (Pluggy, Google, OpenAI,
                WhatsApp)
              </li>
              <li>
                <strong className="text-zinc-300">Precisao dos dados:</strong> imprecisoes em
                estimativas nutricionais, classificacoes financeiras ou qualquer outra analise
                automatizada
              </li>
              <li>
                <strong className="text-zinc-300">Interrupcoes:</strong> indisponibilidade
                temporaria do servico por manutencao, atualizacoes ou eventos fora de nosso
                controle
              </li>
            </ul>
            <p>
              O Lumeon nao substitui acompanhamento medico, nutricional ou financeiro
              profissional. Consulte sempre profissionais qualificados antes de tomar decisoes
              importantes sobre saude ou financas.
            </p>
          </Section>

          {/* Disponibilidade */}
          <Section title="10. Disponibilidade do Servico">
            <p>
              O Lumeon se esforca para manter o servico disponivel 24 horas por dia, 7 dias
              por semana. No entanto, nao garantimos disponibilidade ininterrupta. O servico
              pode estar temporariamente indisponivel por:
            </p>
            <ul className="list-disc list-inside space-y-1 text-zinc-400">
              <li>Manutencao programada ou de emergencia</li>
              <li>Atualizacoes de sistema</li>
              <li>Problemas tecnicos ou de infraestrutura</li>
              <li>Eventos de forca maior</li>
            </ul>
          </Section>

          {/* Encerramento */}
          <Section title="11. Encerramento de Conta">
            <SubSection title="11.1 Pelo Usuario">
              <p>
                Voce pode solicitar o encerramento da sua conta a qualquer momento. Ao
                encerrar sua conta, todos os seus dados serao permanentemente excluidos em
                ate 30 (trinta) dias, conforme descrito na Politica de Privacidade.
              </p>
            </SubSection>

            <SubSection title="11.2 Pelo Lumeon">
              <p>
                O Lumeon podera suspender ou encerrar sua conta, sem aviso previo, caso:
              </p>
              <ul className="list-disc list-inside space-y-1 text-zinc-400">
                <li>Voce viole estes Termos de Servico</li>
                <li>Voce utilize o servico de forma abusiva ou fraudulenta</li>
                <li>Seja necessario por motivos legais ou de seguranca</li>
                <li>O servico seja descontinuado</li>
              </ul>
            </SubSection>
          </Section>

          {/* Isencao de Garantias */}
          <Section title="12. Isencao de Garantias">
            <p>
              O Lumeon e fornecido &quot;como esta&quot; (as is) e &quot;conforme
              disponivel&quot; (as available), sem garantias de qualquer tipo, expressas ou
              implicitas, incluindo, mas nao se limitando a, garantias de comercialidade,
              adequacao a uma finalidade especifica ou nao violacao.
            </p>
            <p>
              Nao garantimos que o servico sera ininterrupto, livre de erros, seguro ou que
              atenda a todas as suas expectativas. O uso do servico e por sua conta e risco.
            </p>
          </Section>

          {/* Alteracoes nos Termos */}
          <Section title="13. Alteracoes nos Termos">
            <p>
              Reservamo-nos o direito de modificar estes Termos de Servico a qualquer momento.
              Alteracoes significativas serao comunicadas por meio do aplicativo ou por e-mail
              com antecedencia razoavel.
            </p>
            <p>
              O uso continuado do Lumeon apos a publicacao das alteracoes constitui sua
              concordancia com os termos revisados. Caso nao concorde com as alteracoes, voce
              devera interromper o uso do servico e solicitar o encerramento da sua conta.
            </p>
          </Section>

          {/* Legislacao Aplicavel */}
          <Section title="14. Legislacao Aplicavel e Foro">
            <p>
              Estes Termos sao regidos pelas leis da Republica Federativa do Brasil. Para a
              resolucao de quaisquer controversias decorrentes destes Termos, fica eleito o
              foro da comarca do domicilio do usuario, conforme disposto no Codigo de Defesa
              do Consumidor (Lei n. 8.078/1990).
            </p>
          </Section>

          {/* Disposicoes Gerais */}
          <Section title="15. Disposicoes Gerais">
            <ul className="list-disc list-inside space-y-2 text-zinc-400">
              <li>
                Se qualquer disposicao destes Termos for considerada invalida ou inexequivel,
                as demais disposicoes permanecerao em pleno vigor e efeito.
              </li>
              <li>
                A tolerancia quanto ao descumprimento de qualquer disposicao nao constituira
                renuncia ao direito de exigir o cumprimento posterior.
              </li>
              <li>
                Estes Termos constituem o acordo integral entre voce e o Lumeon em relacao
                ao uso do servico, substituindo quaisquer acordos anteriores.
              </li>
            </ul>
          </Section>

          {/* Contato */}
          <Section title="16. Contato">
            <p>
              Para duvidas ou questoes sobre estes Termos de Servico, entre em contato conosco:
            </p>
            <div className="bg-surface-card rounded-2xl border border-slate-700/60 p-6 mt-4">
              <p className="text-white font-medium mb-2">Lumeon</p>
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
            Voltar ao inicio
          </Link>
          <Link
            href="/privacidade"
            className="text-primary-400 hover:text-primary-300 transition-colors text-sm"
          >
            Politica de Privacidade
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
