import Link from "next/link"
import Image from "next/image"
import {
  Shield,
  Sparkles,
  Target,
  Zap,
  Trophy,
  Flame,
  BarChart3,
  ChevronRight,
  DollarSign,
  Utensils,
  CheckSquare,
  Calendar,
  Home,
  Bell,
  Mic,
  Timer,
  Droplets,
  Pill,
  Lock,
  Eye,
  Server,
  ExternalLink,
} from "lucide-react"

export const metadata = {
  title: "Lumeon — Gamifique sua Vida",
  description:
    "Plataforma completa de produtividade pessoal com gamificação. Hábitos, finanças, alimentação, tarefas e muito mais.",
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#0B0F1A] text-[#EDEDED]">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-[#0B0F1A]/80 backdrop-blur-lg border-b border-slate-700/60">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/homepage" className="inline-block">
            <Image
              src="/logo-lumeon.png"
              alt="Lumeon"
              width={600}
              height={122}
              className="h-6 w-auto"
              priority
            />
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm text-zinc-400">
            <a href="#funcionalidades" className="hover:text-white transition-colors">
              Funcionalidades
            </a>
            <a href="#dados" className="hover:text-white transition-colors">
              Seus Dados
            </a>
            <a href="#seguranca" className="hover:text-white transition-colors">
              Segurança
            </a>
            <Link href="/privacidade/nova" className="hover:text-white transition-colors">
              Privacidade
            </Link>
          </nav>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-4 py-2 text-sm font-medium text-zinc-300 hover:text-white transition-colors"
            >
              Entrar
            </Link>
            <Link
              href="/cadastro"
              className="px-4 py-2 text-sm font-medium bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition-colors"
            >
              Começar Grátis
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="pt-32 pb-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-violet-500/10 border border-violet-500/30 rounded-full text-violet-400 text-sm mb-8">
            <Sparkles size={16} />
            Produtividade gamificada
          </div>

          <h1 className="text-5xl md:text-7xl font-bold text-white mb-6 leading-tight">
            Organize sua vida.{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#00E5FF] via-violet-400 to-[#FF4FD8]">
              Evolua de verdade.
            </span>
          </h1>

          <p className="text-xl text-zinc-400 mb-10 max-w-2xl mx-auto">
            Lumeon é uma plataforma completa de produtividade pessoal que transforma
            seus hábitos, finanças, alimentação e tarefas em uma jornada gamificada
            com XP, níveis e conquistas.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href="/cadastro"
              className="inline-flex items-center px-6 py-3 text-lg font-medium bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition-colors"
            >
              Começar Jornada
              <ChevronRight size={20} className="ml-2" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center px-6 py-3 text-lg font-medium bg-zinc-800 text-zinc-100 rounded-xl hover:bg-zinc-700 transition-colors"
            >
              Já tenho conta
            </Link>
          </div>
        </div>
      </section>

      {/* ── Funcionalidades Completas ── */}
      <section id="funcionalidades" className="py-20 px-6 bg-[#0F172A]/50">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-white text-center mb-4">
            Tudo que Você Precisa em Um Só Lugar
          </h2>
          <p className="text-zinc-400 text-center mb-14 max-w-2xl mx-auto">
            O Lumeon integra 10 módulos completos para você organizar cada aspecto
            da sua vida pessoal, com uma interface intuitiva e gamificação inteligente.
          </p>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            <ModuleCard
              icon={<Home size={28} />}
              iconColor="text-violet-400"
              title="Dashboard Inteligente"
              description="Painel personalizável com widgets drag-and-drop. Visualize check-in diário, progresso de hábitos, tarefas, finanças e alimentação em um só lugar."
            />
            <ModuleCard
              icon={<Target size={28} />}
              iconColor="text-emerald-400"
              title="Hábitos e Remédios"
              description="Crie hábitos com metas mensais e frequência diária. Categoria especial para medicamentos com horários e lembretes. Streaks e bônus por consistência."
            />
            <ModuleCard
              icon={<DollarSign size={28} />}
              iconColor="text-green-400"
              title="Finanças"
              description="Controle receitas e despesas manualmente ou conecte suas contas bancárias via Open Finance (Pluggy). Análise de gastos com IA e lembretes de vencimento."
            />
            <ModuleCard
              icon={<Utensils size={28} />}
              iconColor="text-orange-400"
              title="Alimentação"
              description="Registre refeições por texto, foto, código de barras ou rótulo. Estimativa nutricional por IA (calorias, proteínas, carboidratos, gorduras). Controle de água e plano alimentar."
            />
            <ModuleCard
              icon={<CheckSquare size={28} />}
              iconColor="text-blue-400"
              title="Tarefas"
              description="Organize suas tarefas com prioridades (baixa, média, alta), drag-and-drop para reordenar e tipos variados: normais, arrastáveis e recorrentes."
            />
            <ModuleCard
              icon={<Timer size={28} />}
              iconColor="text-cyan-400"
              title="Produtividade"
              description="Timer Pomodoro e cronômetro de trabalho integrados. Sessões salvas no servidor para acompanhar seu foco e tempo investido ao longo da semana."
            />
            <ModuleCard
              icon={<Calendar size={28} />}
              iconColor="text-purple-400"
              title="Agenda e Calendário"
              description="Eventos locais com recorrência e integração bidirecional com Google Calendar. Categorias por cor e visualização mensal completa."
            />
            <ModuleCard
              icon={<BarChart3 size={28} />}
              iconColor="text-pink-400"
              title="Analytics"
              description="Gráficos detalhados de progresso em hábitos, finanças e alimentação. Visualize tendências, compare períodos e acompanhe sua evolução."
            />
            <ModuleCard
              icon={<Bell size={28} />}
              iconColor="text-yellow-400"
              title="Notificações WhatsApp"
              description="Receba lembretes de check-in, hábitos pendentes, risco de streak e resumos diários direto no WhatsApp. Verificação por código OTP."
            />
            <ModuleCard
              icon={<Mic size={28} />}
              iconColor="text-rose-400"
              title="Assistente de Voz &quot;Lu&quot;"
              description="Controle o app por voz com wake word. Registre hábitos, crie tarefas e consulte informações falando, com resposta em áudio gerada por IA."
            />
          </div>
        </div>
      </section>

      {/* ── Gamificação ── */}
      <section className="py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-white text-center mb-4">
            Sistema de Gamificação
          </h2>
          <p className="text-zinc-400 text-center mb-14 max-w-xl mx-auto">
            Cada ação do seu dia te faz evoluir. Ganhe XP, suba de nível e
            mantenha streaks para desbloquear conquistas.
          </p>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <FeatureCard
              icon={<Sparkles className="text-violet-400" size={24} />}
              title="XP e Coins"
              description="Ganhe experiência e moedas completando hábitos (+5 XP), tarefas (+3 XP), refeições (+2 XP) e metas de água (+5 XP)."
            />
            <FeatureCard
              icon={<Trophy className="text-yellow-400" size={24} />}
              title="10+ Níveis"
              description="De Iniciante a Lenda — cada nível desbloqueia um novo título. Suba com consistência e acumule XP ao longo do tempo."
            />
            <FeatureCard
              icon={<Flame className="text-orange-400" size={24} />}
              title="Streaks e Escudos"
              description="Mantenha sequências diárias e ganhe multiplicadores de XP. Use escudos (comprados com coins) para proteger seu streak."
            />
            <FeatureCard
              icon={<Zap className="text-cyan-400" size={24} />}
              title="Badges e Conquistas"
              description="Desbloqueie badges por marcos especiais: 7 dias seguidos, 100 hábitos, nível máximo e muito mais."
            />
          </div>
        </div>
      </section>

      {/* ── Transparência de Dados ── */}
      <section id="dados" className="py-20 px-6 bg-[#0F172A]/50">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-14">
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500/10 border border-emerald-500/30 rounded-full text-emerald-400 text-sm mb-6">
              <Eye size={16} />
              Transparência total
            </div>
            <h2 className="text-3xl font-bold text-white mb-4">
              Como e Por Que Usamos Seus Dados
            </h2>
            <p className="text-zinc-400 max-w-2xl mx-auto">
              O Lumeon solicita acesso a determinados dados para oferecer suas
              funcionalidades. Aqui explicamos cada permissão com total transparência.
            </p>
          </div>

          <div className="space-y-6">
            <DataCard
              icon={<Calendar size={24} className="text-purple-400" />}
              title="Google Calendar"
              permission="Leitura e escrita de eventos"
              reason="Para sincronizar seus eventos do Google Calendar com a agenda do Lumeon. Você pode criar, editar e visualizar eventos de ambos os lados. A sincronização é bidirecional e pode ser desconectada a qualquer momento nas configurações."
            />
            <DataCard
              icon={<DollarSign size={24} className="text-green-400" />}
              title="Open Finance (Pluggy)"
              permission="Leitura de transações bancárias"
              reason="Para importar automaticamente suas transações de bancos e cartões de crédito para o módulo de finanças. Os dados são processados via Pluggy (regulada pelo Banco Central) e armazenados de forma segura. A conexão pode ser revogada a qualquer momento."
            />
            <DataCard
              icon={<Lock size={24} className="text-blue-400" />}
              title="Conta e Autenticação"
              permission="E-mail e senha"
              reason="Para criar e autenticar sua conta no Lumeon. Senhas são criptografadas com bcrypt (12 rounds) e nunca armazenadas em texto plano. Utilizamos JWT para manter sua sessão segura."
            />
            <DataCard
              icon={<Bell size={24} className="text-yellow-400" />}
              title="WhatsApp (Opcional)"
              permission="Número de telefone"
              reason="Para enviar notificações e lembretes personalizados via WhatsApp: check-in matinal, hábitos pendentes, risco de perda de streak e resumo diário. A verificação é feita por código OTP e pode ser desativada a qualquer momento."
            />
            <DataCard
              icon={<Utensils size={24} className="text-orange-400" />}
              title="Fotos de Refeições (Opcional)"
              permission="Acesso à câmera/galeria"
              reason="Para estimar automaticamente as informações nutricionais das suas refeições usando visão computacional (IA). As fotos são processadas pela OpenAI para análise e não são armazenadas permanentemente nos nossos servidores."
            />
            <DataCard
              icon={<Mic size={24} className="text-rose-400" />}
              title="Microfone (Opcional)"
              permission="Acesso ao microfone do navegador"
              reason="Para a funcionalidade de assistente de voz 'Lu'. O reconhecimento de fala acontece localmente no navegador (Web Speech API). Comandos processados são enviados à IA para interpretação e resposta."
            />
          </div>
        </div>
      </section>

      {/* ── Segurança ── */}
      <section id="seguranca" className="py-20 px-6">
        <div className="max-w-5xl mx-auto text-center">
          <h2 className="text-3xl font-bold text-white mb-4">
            Segurança e Privacidade
          </h2>
          <p className="text-zinc-400 mb-14 max-w-2xl mx-auto">
            Seus dados são tratados com seriedade. Seguimos as melhores práticas de
            segurança e estamos em conformidade com a LGPD.
          </p>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="p-6 rounded-2xl bg-[#111827] border border-slate-700/60">
              <div className="w-14 h-14 bg-violet-500/20 rounded-xl flex items-center justify-center mx-auto mb-4">
                <Lock className="text-violet-400" size={28} />
              </div>
              <h3 className="text-lg font-semibold text-white mb-2">Criptografia</h3>
              <p className="text-zinc-400 text-sm">
                Senhas criptografadas com bcrypt. Comunicação via HTTPS/TLS.
                Tokens JWT com expiração automática.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-[#111827] border border-slate-700/60">
              <div className="w-14 h-14 bg-emerald-500/20 rounded-xl flex items-center justify-center mx-auto mb-4">
                <Shield className="text-emerald-400" size={28} />
              </div>
              <h3 className="text-lg font-semibold text-white mb-2">LGPD</h3>
              <p className="text-zinc-400 text-sm">
                Em conformidade com a Lei Geral de Proteção de Dados. Você pode
                solicitar exclusão dos seus dados a qualquer momento.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-[#111827] border border-slate-700/60">
              <div className="w-14 h-14 bg-blue-500/20 rounded-xl flex items-center justify-center mx-auto mb-4">
                <Server className="text-blue-400" size={28} />
              </div>
              <h3 className="text-lg font-semibold text-white mb-2">Infraestrutura</h3>
              <p className="text-zinc-400 text-sm">
                Banco de dados PostgreSQL hospedado na Supabase com backups
                automáticos. Servidor protegido com firewall e monitoramento.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="py-20 px-6">
        <div className="max-w-4xl mx-auto">
          <div className="p-12 rounded-2xl bg-gradient-to-br from-violet-500/20 to-[#FF4FD8]/10 border border-violet-500/30 text-center">
            <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
              Pronto para transformar sua rotina?
            </h2>
            <p className="text-zinc-300 mb-8 max-w-lg mx-auto">
              Crie sua conta gratuita e comece a gamificar sua vida hoje mesmo.
            </p>
            <Link
              href="/cadastro"
              className="inline-flex items-center px-10 py-4 text-lg font-semibold bg-violet-600 text-white rounded-xl hover:bg-violet-700 transition-colors"
            >
              Criar Conta Grátis
              <ChevronRight size={24} className="ml-2" />
            </Link>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="py-10 px-6 border-t border-slate-700/60">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <Image
                src="/logo-lumeon.png"
                alt="Lumeon"
                width={160}
                height={48}
                className="h-8 w-auto opacity-70"
              />
            </div>

            <div className="flex items-center gap-6 text-sm text-zinc-400">
              <Link
                href="/privacidade/nova"
                className="hover:text-white transition-colors flex items-center gap-1"
              >
                Política de Privacidade
                <ExternalLink size={12} />
              </Link>
              <Link
                href="/termos"
                className="hover:text-white transition-colors flex items-center gap-1"
              >
                Termos de Serviço
                <ExternalLink size={12} />
              </Link>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-slate-700/40 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-zinc-500">
            <p>&copy; 2026 Lumeon. Todos os direitos reservados.</p>
            <p>
              Contato:{" "}
              <a
                href="mailto:contato@lumeonapp.com"
                className="text-zinc-400 hover:text-white transition-colors"
              >
                contato@lumeonapp.com
              </a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}

/* ── Componentes locais ── */

function ModuleCard({
  icon,
  iconColor,
  title,
  description,
}: {
  icon: React.ReactNode
  iconColor: string
  title: string
  description: string
}) {
  return (
    <div className="p-6 rounded-2xl bg-[#111827] border border-slate-700/60 hover:border-violet-500/40 transition-colors">
      <div className={`mb-4 ${iconColor}`}>{icon}</div>
      <h3 className="text-lg font-semibold text-white mb-2">{title}</h3>
      <p className="text-zinc-400 text-sm leading-relaxed">{description}</p>
    </div>
  )
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode
  title: string
  description: string
}) {
  return (
    <div className="p-6 rounded-2xl bg-[#111827]/50 border border-slate-700/60 hover:border-zinc-700 transition-colors">
      <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="text-lg font-semibold text-white mb-2">{title}</h3>
      <p className="text-zinc-400 text-sm leading-relaxed">{description}</p>
    </div>
  )
}

function DataCard({
  icon,
  title,
  permission,
  reason,
}: {
  icon: React.ReactNode
  title: string
  permission: string
  reason: string
}) {
  return (
    <div className="flex gap-5 p-6 rounded-2xl bg-[#111827] border border-slate-700/60">
      <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-[#1E293B] flex items-center justify-center">
        {icon}
      </div>
      <div className="flex-1">
        <div className="flex items-center gap-3 mb-1">
          <h3 className="text-lg font-semibold text-white">{title}</h3>
          <span className="text-xs px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">
            {permission}
          </span>
        </div>
        <p className="text-zinc-400 text-sm leading-relaxed">{reason}</p>
      </div>
    </div>
  )
}
