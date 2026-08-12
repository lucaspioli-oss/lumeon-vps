import Link from "next/link"
import { ArrowLeft, Shield } from "lucide-react"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Lumeon — Política de Privacidade",
  description: "Política de Privacidade do Lumeon — como coletamos, usamos, compartilhamos e protegemos seus dados.",
}

export default function PrivacidadePage() {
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
            <Shield className="text-primary-400" size={24} />
          </div>
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-white">
              Política de Privacidade
            </h1>
            <p className="text-zinc-400 text-sm mt-1">
              Última atualização: 26 de fevereiro de 2026
            </p>
          </div>
        </div>

        <div className="space-y-10 text-zinc-300 leading-relaxed">
          {/* 1. Introdução */}
          <Section title="1. Introdução">
            <p>
              Bem-vindo ao <strong className="text-white">Lumeon</strong> (acessível em{" "}
              <a href="https://lumeonapp.com" className="text-primary-400 hover:text-primary-300 transition-colors">lumeonapp.com</a>).
              Esta Política de Privacidade descreve como coletamos, usamos, armazenamos,
              compartilhamos, transferimos e protegemos as suas informações pessoais quando
              você utiliza nosso aplicativo de produtividade e bem-estar pessoal.
            </p>
            <p>
              Ao utilizar o Lumeon, você concorda com as práticas descritas nesta Política.
              Recomendamos a leitura atenta deste documento. Caso não concorde com os termos
              aqui descritos, por favor, não utilize o aplicativo.
            </p>
            <p>
              O Lumeon está comprometido com a proteção de seus dados pessoais em conformidade
              com a Lei Geral de Proteção de Dados Pessoais (LGPD — Lei nº 13.709/2018),
              o Regulamento Geral sobre a Proteção de Dados da União Europeia (GDPR) e
              demais legislações aplicáveis, incluindo a{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary-400 hover:text-primary-300 transition-colors"
              >
                Política de Dados do Usuário dos Serviços de API do Google
              </a>.
            </p>
          </Section>

          {/* 2. Dados Coletados */}
          <Section title="2. Dados que Coletamos">
            <p>Coletamos as seguintes categorias de dados pessoais:</p>

            <SubSection title="2.1 Dados de Cadastro">
              <ul className="list-disc list-inside space-y-1 text-zinc-400">
                <li>Nome completo</li>
                <li>Endereço de e-mail</li>
                <li>Senha (armazenada de forma criptografada com bcrypt, 12 rounds)</li>
              </ul>
            </SubSection>

            <SubSection title="2.2 Dados de Uso do Aplicativo">
              <ul className="list-disc list-inside space-y-1 text-zinc-400">
                <li>Hábitos diários e metas mensais</li>
                <li>Registros de tarefas e produtividade (Pomodoro, cronômetros)</li>
                <li>Registros de refeições, macronutrientes e ingestão de água</li>
                <li>Dados de saúde (medicamentos, suplementos)</li>
                <li>Eventos de calendário e compromissos</li>
                <li>Dados de gamificação (XP, moedas, níveis, streaks)</li>
                <li>Configurações e preferências do usuário</li>
              </ul>
            </SubSection>

            <SubSection title="2.3 Dados Financeiros">
              <ul className="list-disc list-inside space-y-1 text-zinc-400">
                <li>Transações financeiras registradas manualmente</li>
                <li>
                  Dados bancários obtidos via Open Finance (Pluggy), incluindo saldos,
                  transações, cartões de crédito e empréstimos — somente mediante seu
                  consentimento explícito
                </li>
              </ul>
            </SubSection>

            <SubSection title="2.4 Dados Obtidos do Google (Google Calendar)">
              <p className="text-zinc-400 mb-2">
                Mediante sua autorização explícita via OAuth 2.0, o Lumeon pode acessar
                os seguintes dados da sua conta Google:
              </p>
              <ul className="list-disc list-inside space-y-1 text-zinc-400">
                <li>Eventos do Google Calendar (título, data, horário, descrição e cor)</li>
                <li>Endereço de e-mail associado à conta Google (para identificação da conexão)</li>
              </ul>
              <p className="text-zinc-400 mt-2">
                <strong className="text-zinc-300">Importante:</strong> O Lumeon acessa
                apenas os dados estritamente necessários para a funcionalidade de
                sincronização de calendário. Não acessamos seus contatos, e-mails,
                arquivos do Google Drive, fotos ou qualquer outro dado do Google que
                não esteja listado acima.
              </p>
            </SubSection>

            <SubSection title="2.5 Dados de Comunicação">
              <ul className="list-disc list-inside space-y-1 text-zinc-400">
                <li>Número de telefone para notificações via WhatsApp (opcional)</li>
              </ul>
            </SubSection>

            <SubSection title="2.6 Dados Técnicos">
              <ul className="list-disc list-inside space-y-1 text-zinc-400">
                <li>Dados de sessão e autenticação (tokens JWT)</li>
                <li>Informações do dispositivo e navegador para funcionamento adequado</li>
              </ul>
            </SubSection>
          </Section>

          {/* 3. Uso dos Dados */}
          <Section title="3. Como Utilizamos seus Dados">
            <p>Seus dados pessoais são utilizados exclusivamente para as seguintes finalidades:</p>
            <ul className="list-disc list-inside space-y-2 text-zinc-400">
              <li>
                <strong className="text-zinc-300">Prestação do serviço:</strong> permitir o
                funcionamento dos módulos de hábitos, tarefas, alimentação, finanças,
                calendário, produtividade e gamificação
              </li>
              <li>
                <strong className="text-zinc-300">Análise por inteligência artificial:</strong>{" "}
                utilizamos a API da OpenAI (GPT-4o-mini) para classificação de transações
                financeiras, estimativa nutricional de refeições, geração de planos alimentares
                e interação por voz com a assistente Lu. Seus dados são enviados de forma
                anonimizada quando possível
              </li>
              <li>
                <strong className="text-zinc-300">Sincronização de calendário:</strong> os dados do
                Google Calendar são utilizados exclusivamente para exibir e sincronizar seus
                eventos dentro do Lumeon, permitindo uma visão unificada da sua agenda
              </li>
              <li>
                <strong className="text-zinc-300">Notificações:</strong> envio de lembretes e
                resumos via WhatsApp, incluindo check-in/check-out diário, lembretes de hábitos,
                alertas de streak em risco e resumos do dia
              </li>
              <li>
                <strong className="text-zinc-300">Melhoria do serviço:</strong> análise agregada
                e anonimizada para aprimorar funcionalidades e experiência do usuário
              </li>
              <li>
                <strong className="text-zinc-300">Segurança:</strong> proteção contra acesso
                não autorizado e atividades fraudulentas
              </li>
            </ul>
          </Section>

          {/* 4. COMPARTILHAMENTO — Seção exigida pelo Google */}
          <Section title="4. Compartilhamento, Transferência e Divulgação de Dados">
            <p>
              O Lumeon <strong className="text-white">não vende, aluga ou comercializa</strong> seus
              dados pessoais com terceiros para fins de marketing, publicidade ou qualquer
              outra finalidade comercial.
            </p>
            <p>
              Seus dados podem ser compartilhados ou transferidos <strong className="text-white">apenas</strong> nas
              seguintes situações específicas e limitadas:
            </p>

            <SubSection title="4.1 Provedores de Serviço (Subprocessadores)">
              <p className="text-zinc-400 mb-3">
                Compartilhamos dados estritamente necessários com os seguintes provedores
                de serviço, que atuam como subprocessadores sob nossas instruções e apenas
                para viabilizar as funcionalidades do Lumeon:
              </p>
              <div className="space-y-3">
                <SharingItem
                  name="Supabase (PostgreSQL)"
                  data="Todos os dados da conta (cadastro, hábitos, tarefas, finanças, etc.)"
                  purpose="Hospedagem e armazenamento seguro do banco de dados"
                  link="https://supabase.com/privacy"
                />
                <SharingItem
                  name="OpenAI"
                  data="Texto de comandos de voz, descrições de refeições, dados de transações financeiras (anonimizados quando possível)"
                  purpose="Classificação por IA, estimativa nutricional, assistente de voz e síntese de fala"
                  link="https://openai.com/privacy"
                />
                <SharingItem
                  name="Pluggy (Open Finance)"
                  data="Credenciais de conexão bancária e tokens de acesso (mediante consentimento explícito)"
                  purpose="Conexão com instituições financeiras para importação de dados bancários"
                  link="https://pluggy.ai/privacy"
                />
                <SharingItem
                  name="Google (Calendar API)"
                  data="Tokens OAuth de autenticação; eventos criados no Lumeon são sincronizados de volta ao Google Calendar"
                  purpose="Sincronização bidirecional de eventos de calendário"
                  link="https://policies.google.com/privacy"
                />
                <SharingItem
                  name="WhatsApp (via protocolo de mensagens)"
                  data="Número de telefone e conteúdo das notificações (lembretes, resumos)"
                  purpose="Envio de notificações e lembretes configurados pelo usuário"
                  link="https://www.whatsapp.com/legal/privacy-policy"
                />
              </div>
            </SubSection>

            <SubSection title="4.2 Dados do Google — Uso Limitado">
              <div className="bg-surface-elevated/50 rounded-xl border border-primary-500/30 p-5 mt-2">
                <p className="text-zinc-300 mb-3">
                  O uso e a transferência de informações recebidas de APIs do Google pelo
                  Lumeon aderem à{" "}
                  <a
                    href="https://developers.google.com/terms/api-services-user-data-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary-400 hover:text-primary-300 transition-colors font-medium"
                  >
                    Política de Dados do Usuário dos Serviços de API do Google
                  </a>
                  , incluindo os requisitos de Uso Limitado. Especificamente:
                </p>
                <ul className="list-disc list-inside space-y-2 text-zinc-400">
                  <li>
                    <strong className="text-zinc-300">Não compartilhamos</strong> dados do Google
                    Calendar com terceiros, exceto conforme necessário para fornecer ou melhorar
                    o serviço de sincronização, quando exigido por lei, ou em transações de
                    fusão/aquisição com consentimento prévio
                  </li>
                  <li>
                    <strong className="text-zinc-300">Não utilizamos</strong> dados do Google
                    para exibir, vender ou fornecer publicidade
                  </li>
                  <li>
                    <strong className="text-zinc-300">Não utilizamos</strong> dados do Google
                    para treinar modelos de inteligência artificial ou aprendizado de máquina
                    de uso geral
                  </li>
                  <li>
                    <strong className="text-zinc-300">Não permitimos</strong> que humanos leiam
                    seus dados do Google, exceto com seu consentimento explícito, para fins de
                    segurança, para cumprir a lei, ou quando os dados são agregados e
                    anonimizados para operações internas
                  </li>
                  <li>
                    Os dados do Google Calendar são armazenados apenas no banco de dados
                    do Lumeon (Supabase) e são utilizados exclusivamente para exibir seus
                    eventos no aplicativo
                  </li>
                </ul>
              </div>
            </SubSection>

            <SubSection title="4.3 Obrigações Legais">
              <p className="text-zinc-400">
                Podemos divulgar seus dados pessoais quando exigido por lei, ordem judicial,
                processo legal ou solicitação de autoridades governamentais competentes. Nestes
                casos, limitaremos a divulgação ao mínimo necessário e, quando legalmente
                permitido, notificaremos você sobre a solicitação.
              </p>
            </SubSection>

            <SubSection title="4.4 Proteção de Direitos">
              <p className="text-zinc-400">
                Podemos divulgar dados quando acreditarmos de boa-fé que a divulgação é
                necessária para proteger nossos direitos legais, sua segurança ou a segurança
                de terceiros, investigar fraudes ou responder a uma solicitação governamental.
              </p>
            </SubSection>

            <SubSection title="4.5 Com seu Consentimento">
              <p className="text-zinc-400">
                Podemos compartilhar seus dados com terceiros quando você nos der
                consentimento explícito para fazê-lo. Você será informado sobre a
                finalidade do compartilhamento antes de conceder autorização.
              </p>
            </SubSection>

            <SubSection title="4.6 Situações em que NÃO Compartilhamos Dados">
              <ul className="list-disc list-inside space-y-1 text-zinc-400">
                <li>Não vendemos dados pessoais a terceiros sob nenhuma circunstância</li>
                <li>Não compartilhamos dados com redes de publicidade</li>
                <li>Não compartilhamos dados com corretores de dados (data brokers)</li>
                <li>Não fornecemos dados a empresas de marketing</li>
                <li>Não compartilhamos dados com qualquer entidade não listada nesta política</li>
              </ul>
            </SubSection>
          </Section>

          {/* 5. Armazenamento */}
          <Section title="5. Armazenamento e Segurança dos Dados">
            <p>
              Seus dados são armazenados em banco de dados PostgreSQL hospedado na infraestrutura
              do <strong className="text-white">Supabase</strong>, com criptografia em trânsito
              (TLS/SSL) e em repouso.
            </p>
            <p>Adotamos as seguintes medidas de segurança:</p>
            <ul className="list-disc list-inside space-y-1 text-zinc-400">
              <li>Senhas criptografadas com bcrypt (12 rounds)</li>
              <li>Autenticação via tokens JWT com renovação automática</li>
              <li>Comunicação exclusivamente via HTTPS</li>
              <li>Acesso ao banco de dados restrito e protegido por credenciais seguras</li>
              <li>Separação de ambientes e variáveis de configuração</li>
              <li>Tokens OAuth do Google armazenados de forma criptografada</li>
              <li>Sistema de auditoria e detecção de anomalias em ações sensíveis</li>
            </ul>
            <p>
              Embora adotemos medidas rigorosas de segurança, nenhum sistema é 100% imune a
              riscos. Em caso de incidente de segurança que possa afetar seus dados, você será
              notificado conforme exigido pela LGPD.
            </p>
          </Section>

          {/* 6. Cookies */}
          <Section title="6. Cookies e Armazenamento Local">
            <p>O Lumeon utiliza:</p>
            <ul className="list-disc list-inside space-y-1 text-zinc-400">
              <li>
                <strong className="text-zinc-300">Cookies de sessão:</strong> para manter sua
                autenticação ativa durante o uso do aplicativo
              </li>
              <li>
                <strong className="text-zinc-300">LocalStorage:</strong> para armazenar
                preferências de tema (paleta de cores, modo claro/escuro) e configurações
                de interface no seu navegador
              </li>
            </ul>
            <p>
              Não utilizamos cookies de rastreamento, cookies de publicidade ou ferramentas
              de analytics de terceiros. Não rastreamos seu comportamento para fins publicitários.
            </p>
          </Section>

          {/* 7. Transferência Internacional */}
          <Section title="7. Transferência Internacional de Dados">
            <p>
              Alguns dos serviços de terceiros utilizados pelo Lumeon processam dados em
              servidores localizados fora do Brasil. Especificamente:
            </p>
            <ul className="list-disc list-inside space-y-2 text-zinc-400">
              <li>
                <strong className="text-zinc-300">Supabase:</strong> servidores nos Estados Unidos
                e União Europeia
              </li>
              <li>
                <strong className="text-zinc-300">OpenAI:</strong> servidores nos Estados Unidos
              </li>
              <li>
                <strong className="text-zinc-300">Google:</strong> servidores distribuídos
                globalmente
              </li>
            </ul>
            <p>
              Nestas situações, garantimos que a transferência é feita para países ou
              organizações que proporcionem grau de proteção de dados pessoais adequado ao
              previsto na LGPD, ou mediante a adoção de cláusulas contratuais padrão e
              salvaguardas apropriadas.
            </p>
          </Section>

          {/* 8. Direitos LGPD */}
          <Section title="8. Seus Direitos">
            <p>
              Em conformidade com a LGPD e demais legislações aplicáveis, você tem
              os seguintes direitos em relação aos seus dados pessoais:
            </p>
            <ul className="list-disc list-inside space-y-2 text-zinc-400">
              <li>
                <strong className="text-zinc-300">Confirmação e acesso:</strong> confirmar a
                existência de tratamento e acessar seus dados pessoais
              </li>
              <li>
                <strong className="text-zinc-300">Correção:</strong> solicitar a correção de
                dados incompletos, inexatos ou desatualizados
              </li>
              <li>
                <strong className="text-zinc-300">Anonimização, bloqueio ou eliminação:</strong>{" "}
                solicitar o tratamento de dados desnecessários, excessivos ou em desconformidade
              </li>
              <li>
                <strong className="text-zinc-300">Portabilidade:</strong> solicitar a
                portabilidade dos seus dados para outro fornecedor de serviço
              </li>
              <li>
                <strong className="text-zinc-300">Eliminação:</strong> solicitar a exclusão
                dos dados pessoais tratados com base no seu consentimento
              </li>
              <li>
                <strong className="text-zinc-300">Informação sobre compartilhamento:</strong>{" "}
                saber com quais entidades públicas e privadas seus dados são compartilhados
                (detalhado na Seção 4 desta Política)
              </li>
              <li>
                <strong className="text-zinc-300">Revogação do consentimento:</strong> revogar
                o consentimento a qualquer momento, sem prejuízo das ações já realizadas
              </li>
              <li>
                <strong className="text-zinc-300">Revogar acesso ao Google:</strong> você pode
                revogar o acesso do Lumeon à sua conta Google a qualquer momento através das{" "}
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary-400 hover:text-primary-300 transition-colors"
                >
                  configurações de segurança da sua conta Google
                </a>. Ao revogar, a sincronização de calendário será interrompida
                imediatamente e os tokens de acesso serão removidos do nosso sistema
              </li>
            </ul>
            <p>
              Para exercer qualquer um desses direitos, entre em contato conosco através dos
              canais indicados na Seção 12 (Contato).
            </p>
          </Section>

          {/* 9. Retenção */}
          <Section title="9. Retenção de Dados">
            <p>
              Seus dados pessoais são mantidos enquanto sua conta estiver ativa. Ao solicitar
              a exclusão da sua conta, todos os seus dados serão permanentemente removidos de
              nossos sistemas em até 30 (trinta) dias, salvo obrigações legais que exijam a
              retenção por período superior.
            </p>
            <p>
              Dados do Google Calendar sincronizados são removidos imediatamente quando você
              desconecta sua conta Google ou solicita a exclusão da conta.
            </p>
            <p>
              Dados anonimizados e agregados podem ser mantidos indefinidamente para fins
              estatísticos e de melhoria do serviço, desde que não permitam a identificação
              do usuário.
            </p>
          </Section>

          {/* 10. Menores */}
          <Section title="10. Menores de Idade">
            <p>
              O Lumeon não é destinado a menores de 18 anos. Não coletamos intencionalmente
              dados de menores de idade. Caso identifiquemos que dados de um menor foram
              coletados sem o consentimento dos responsáveis legais, procederemos com a
              exclusão imediata dessas informações.
            </p>
          </Section>

          {/* 11. Alterações */}
          <Section title="11. Alterações nesta Política">
            <p>
              Reservamo-nos o direito de atualizar esta Política de Privacidade periodicamente.
              Alterações significativas serão comunicadas por meio do aplicativo ou por e-mail.
              A data de última atualização será sempre indicada no topo desta página.
            </p>
            <p>
              O uso continuado do Lumeon após as alterações constitui sua concordância com a
              política revisada.
            </p>
          </Section>

          {/* 12. Contato */}
          <Section title="12. Contato">
            <p>
              Para dúvidas, solicitações ou exercício de direitos relacionados a esta Política
              de Privacidade, entre em contato conosco:
            </p>
            <div className="bg-surface-card rounded-2xl border border-slate-700/60 p-6 mt-4">
              <p className="text-white font-medium">Vivid Digital Ltda</p>
              <p className="text-zinc-400 mb-2 text-sm">
                CNPJ 50.313.798/0001-08 · Rua Caldas Novas, 50 — Conj. 85, Bethaville I,
                Barueri/SP, CEP 06404-301 · controladora dos dados tratados pelo Lumeon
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
              <p className="text-zinc-400 mt-2 text-sm">
                Responderemos a todas as solicitações em até 15 (quinze) dias úteis,
                conforme previsto na LGPD.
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
            href="/termos"
            className="text-primary-400 hover:text-primary-300 transition-colors text-sm"
          >
            Termos de Serviço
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

function SharingItem({
  name,
  data,
  purpose,
  link,
}: {
  name: string
  data: string
  purpose: string
  link: string
}) {
  return (
    <div className="bg-surface-elevated/50 rounded-xl border border-slate-700/40 p-4">
      <p className="text-white font-medium text-sm">{name}</p>
      <p className="text-zinc-400 text-sm mt-1">
        <strong className="text-zinc-300">Dados compartilhados:</strong> {data}
      </p>
      <p className="text-zinc-400 text-sm mt-1">
        <strong className="text-zinc-300">Finalidade:</strong> {purpose}
      </p>
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary-400 hover:text-primary-300 transition-colors text-xs mt-2 inline-block"
      >
        Política de privacidade do serviço →
      </a>
    </div>
  )
}
