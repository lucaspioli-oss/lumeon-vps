import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { 
  Sparkles, 
  Target, 
  Zap, 
  Trophy, 
  Flame,
  BarChart3,
  Moon,
  ChevronRight,
  DollarSign,
  Utensils,
  CheckSquare,
  Calendar,
  Home
} from "lucide-react"
import { cn } from "@/lib/utils"

export default function WelcomePage() {
  return (
    <div className="min-h-screen bg-zinc-950">
      {/* Header */}
      <header className="fixed top-0 w-full z-50 bg-zinc-950/80 backdrop-blur-lg border-b border-zinc-800">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link href="/welcome" className="flex items-center gap-2 text-white font-bold text-xl">
            <Sparkles className="text-primary-500" />
            LifeQuest
          </Link>
          <div className="flex items-center gap-3">
            <Link 
              href="/login"
              className={cn(
                "inline-flex items-center justify-center font-medium rounded-xl transition-all duration-200",
                "focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500",
                "active:scale-[0.98]",
                "bg-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800",
                "px-4 py-2 text-sm text-zinc-300"
              )}
            >
              Entrar
            </Link>
            <Link 
              href="/cadastro"
              className={cn(
                "inline-flex items-center justify-center font-medium rounded-xl transition-all duration-200",
                "focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500",
                "active:scale-[0.98]",
                "bg-primary-600 text-white hover:bg-primary-700",
                "px-4 py-2 text-sm"
              )}
            >
              Começar Grátis
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-32 pb-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary-500/10 border border-primary-500/30 rounded-full text-primary-400 text-sm mb-8">
            <Sparkles size={16} />
            Gamifique sua vida
          </div>
          
          <h1 className="text-5xl md:text-7xl font-bold text-white mb-6 leading-tight">
            Transforme Hábitos em{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary-400 to-emerald-400">
              Conquistas
            </span>
          </h1>
          
          <p className="text-xl text-zinc-400 mb-10 max-w-2xl mx-auto">
            Gamifique sua rotina, ganhe XP a cada tarefa completada e evolua na vida real. 
            Seu progresso pessoal nunca foi tão divertido.
          </p>
          
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link 
              href="/cadastro"
              className={cn(
                "inline-flex items-center justify-center font-medium rounded-xl transition-all duration-200",
                "focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500",
                "active:scale-[0.98]",
                "bg-primary-600 text-white hover:bg-primary-700",
                "px-6 py-3 text-lg"
              )}
            >
              Começar Jornada
              <ChevronRight size={20} className="ml-2" />
            </Link>
            <Link 
              href="/login"
              className={cn(
                "inline-flex items-center justify-center font-medium rounded-xl transition-all duration-200",
                "focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500",
                "active:scale-[0.98]",
                "bg-zinc-200 text-zinc-900 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600",
                "px-6 py-3 text-lg"
              )}
            >
              Já tenho conta
            </Link>
          </div>
        </div>
      </section>

      {/* Módulos/Funcionalidades */}
      <section className="py-20 px-6 bg-zinc-900/30">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-white text-center mb-4">5 Módulos Poderosos</h2>
          <p className="text-zinc-400 text-center mb-12 max-w-xl mx-auto">
            Tudo integrado em um só lugar para você organizar sua vida
          </p>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            <ModuleCard
              icon={<Home className="text-primary-400" size={32} />}
              title="Dashboard Hoje"
              description="Check-in diário, progresso de hábitos e quick actions em um só lugar"
              color="primary"
            />
            <ModuleCard
              icon={<DollarSign className="text-green-400" size={32} />}
              title="Finanças"
              description="Controle receitas e despesas, categorias personalizadas e resumo mensal"
              color="green"
            />
            <ModuleCard
              icon={<Utensils className="text-orange-400" size={32} />}
              title="Alimentação"
              description="Registre refeições, acompanhe qualidade nutricional e ganhe XP"
              color="orange"
            />
            <ModuleCard
              icon={<CheckSquare className="text-blue-400" size={32} />}
              title="Tarefas Kanban"
              description="Organize tarefas da semana em kanban visual com prioridades"
              color="blue"
            />
            <ModuleCard
              icon={<Calendar className="text-purple-400" size={32} />}
              title="Visão Mensal"
              description="Acompanhe consistência de hábitos ao longo do mês"
              color="purple"
            />
            <ModuleCard
              icon={<BarChart3 className="text-cyan-400" size={32} />}
              title="Analytics"
              description="Gráficos detalhados de progresso, finanças e alimentação"
              color="cyan"
            />
          </div>
        </div>
      </section>

      {/* How it Works */}
      <section className="py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-white text-center mb-4">Como Funciona</h2>
          <p className="text-zinc-400 text-center mb-12 max-w-xl mx-auto">
            Três passos simples para transformar sua rotina em uma aventura
          </p>
          
          <div className="grid md:grid-cols-3 gap-8">
            <Card className="p-8 bg-zinc-900 border-zinc-800 text-center group hover:border-primary-500/50 transition-colors">
              <div className="w-16 h-16 bg-primary-500/20 rounded-2xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform">
                <Target className="text-primary-500" size={32} />
              </div>
              <h3 className="text-xl font-semibold text-white mb-3">1. Defina Metas</h3>
              <p className="text-zinc-400">
                Crie hábitos diários e metas mensais personalizadas para seu estilo de vida
              </p>
            </Card>
            
            <Card className="p-8 bg-zinc-900 border-zinc-800 text-center group hover:border-primary-500/50 transition-colors">
              <div className="w-16 h-16 bg-orange-500/20 rounded-2xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform">
                <Zap className="text-orange-500" size={32} />
              </div>
              <h3 className="text-xl font-semibold text-white mb-3">2. Complete Desafios</h3>
              <p className="text-zinc-400">
                Faça check-in diário e acompanhe seu progresso com uma interface intuitiva
              </p>
            </Card>
            
            <Card className="p-8 bg-zinc-900 border-zinc-800 text-center group hover:border-primary-500/50 transition-colors">
              <div className="w-16 h-16 bg-yellow-500/20 rounded-2xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform">
                <Trophy className="text-yellow-500" size={32} />
              </div>
              <h3 className="text-xl font-semibold text-white mb-3">3. Ganhe Recompensas</h3>
              <p className="text-zinc-400">
                Acumule XP, colecione coins e mantenha streaks para subir de nível
              </p>
            </Card>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 px-6 bg-zinc-900/30">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-white text-center mb-4">Sistema de Gamificação</h2>
          <p className="text-zinc-400 text-center mb-12 max-w-xl mx-auto">
            Cada ação te faz evoluir e desbloquear conquistas
          </p>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            <FeatureCard
              icon={<Sparkles className="text-purple-400" />}
              title="Sistema de XP"
              description="Ganhe experiência a cada hábito, tarefa e registro completado"
              color="purple"
            />
            <FeatureCard
              icon={<Trophy className="text-yellow-400" />}
              title="Níveis e Títulos"
              description="Suba de nível e desbloqueie títulos especiais"
              color="yellow"
            />
            <FeatureCard
              icon={<Flame className="text-orange-400" />}
              title="Streaks"
              description="Mantenha sequências e ganhe bônus por consistência"
              color="orange"
            />
            <FeatureCard
              icon={<Moon className="text-zinc-400" />}
              title="Modo Escuro"
              description="Interface elegante e confortável para os olhos"
              color="zinc"
            />
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 px-6">
        <div className="max-w-4xl mx-auto">
          <Card className="p-12 bg-gradient-to-br from-primary-500/20 to-emerald-500/10 border-primary-500/30 text-center">
            <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
              Pronto para começar sua jornada?
            </h2>
            <p className="text-zinc-300 mb-8 max-w-lg mx-auto">
              Crie sua conta grátis e comece a transformar sua vida hoje mesmo
            </p>
            <Link 
              href="/cadastro"
              className={cn(
                "inline-flex items-center justify-center font-medium rounded-xl transition-all duration-200",
                "focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500",
                "active:scale-[0.98]",
                "bg-primary-600 text-white hover:bg-primary-700",
                "px-10 py-4 text-lg font-semibold"
              )}
            >
              Criar Conta Grátis
              <ChevronRight size={24} className="ml-2" />
            </Link>
          </Card>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-8 px-6 border-t border-zinc-800">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-zinc-400">
            <Sparkles className="text-primary-500" size={20} />
            <span>LifeQuest Planner</span>
          </div>
          <p className="text-zinc-500 text-sm">
            2025 LifeQuest. Todos os direitos reservados.
          </p>
        </div>
      </footer>
    </div>
  )
}

function ModuleCard({ 
  icon, 
  title, 
  description, 
  color 
}: { 
  icon: React.ReactNode
  title: string
  description: string
  color: string
}) {
  return (
    <Card className="p-6 bg-zinc-900 border-zinc-800 hover:border-primary-500/50 transition-all hover:scale-105">
      <div className="mb-4">
        {icon}
      </div>
      <h3 className="text-lg font-semibold text-white mb-2">{title}</h3>
      <p className="text-zinc-400 text-sm">{description}</p>
    </Card>
  )
}

function FeatureCard({ 
  icon, 
  title, 
  description, 
  color 
}: { 
  icon: React.ReactNode
  title: string
  description: string
  color: string
}) {
  return (
    <Card className="p-6 bg-zinc-900/50 border-zinc-800 hover:border-zinc-700 transition-colors">
      <div className="w-12 h-12 rounded-xl flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="text-lg font-semibold text-white mb-2">{title}</h3>
      <p className="text-zinc-400 text-sm">{description}</p>
    </Card>
  )
}
