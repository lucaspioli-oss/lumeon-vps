# LifeQuest Planner — Documentação Completa do Projeto

> Última atualização: 6 de fevereiro de 2026
> Estado: Produção ativa em https://naturaltadala.online

---

## Índice

1. [Visão Geral](#1-visão-geral)
2. [Stack Tecnológica](#2-stack-tecnológica)
3. [Infraestrutura e Deploy](#3-infraestrutura-e-deploy)
4. [Estrutura de Diretórios](#4-estrutura-de-diretórios)
5. [Design System](#5-design-system)
6. [Banco de Dados (Prisma Schema)](#6-banco-de-dados-prisma-schema)
7. [Autenticação e Middleware](#7-autenticação-e-middleware)
8. [Sistema de Gamificação](#8-sistema-de-gamificação)
9. [Módulo: Dashboard (Página Inicial)](#9-módulo-dashboard-página-inicial)
10. [Módulo: Hábitos](#10-módulo-hábitos)
11. [Módulo: Tarefas](#11-módulo-tarefas)
12. [Módulo: Refeições e Nutrição](#12-módulo-refeições-e-nutrição)
13. [Módulo: Plano Alimentar Inteligente (IA)](#13-módulo-plano-alimentar-inteligente-ia)
14. [Módulo: Finanças](#14-módulo-finanças)
15. [Módulo: Hidratação (Água)](#15-módulo-hidratação-água)
16. [Módulo: Pomodoro Timer](#16-módulo-pomodoro-timer)
17. [Módulo: Visão Mensal](#17-módulo-visão-mensal)
18. [Módulo: Analytics](#18-módulo-analytics)
19. [Módulo: Perfil e Configurações](#19-módulo-perfil-e-configurações)
20. [API Routes — Referência Completa](#20-api-routes--referência-completa)
21. [Componentes UI Reutilizáveis](#21-componentes-ui-reutilizáveis)
22. [Hooks Customizados](#22-hooks-customizados)
23. [Utilitários e Bibliotecas](#23-utilitários-e-bibliotecas)
24. [Tipos TypeScript](#24-tipos-typescript)
25. [Padrões Arquiteturais](#25-padrões-arquiteturais)
26. [Variáveis de Ambiente](#26-variáveis-de-ambiente)
27. [Dependências](#27-dependências)

---

## 1. Visão Geral

LifeQuest Planner é uma aplicação web gamificada de produtividade pessoal e saúde. Combina tracking de hábitos, tarefas, nutrição, finanças e hidratação em uma interface unificada com elementos de RPG (XP, moedas, níveis, títulos, streaks).

**Idioma da interface:** Português brasileiro (pt-BR).

**Funcionalidades principais:**
- Check-in/Check-out diário com recompensas
- Tracking de hábitos com metas mensais e streaks
- Gerenciamento de tarefas com prioridades e drag-and-drop
- Plano alimentar gerado por IA (OpenAI GPT-4o-mini) com 7 opções por refeição
- Estimativa de macros por foto via IA
- Tracking de macronutrientes com metas TDEE
- Controle financeiro com categorias e gráficos
- Meta diária de água com quick-add
- Timer Pomodoro com persistência entre páginas
- Dashboard customizável com widgets drag-and-drop
- Visão mensal de hábitos com gráfico SVG
- Sistema de níveis com 10 títulos RPG

---

## 2. Stack Tecnológica

| Camada | Tecnologia | Versão |
|--------|-----------|--------|
| Framework | Next.js (App Router) | 16.1.6 |
| Runtime | React | 19.0.0 |
| Linguagem | TypeScript | 5.7.0 |
| Estilização | Tailwind CSS | 3.4.16 |
| Banco de Dados | PostgreSQL (Supabase) | — |
| ORM | Prisma Client | 5.22.0 |
| Autenticação | NextAuth v5 (beta 30) | 5.0.0-beta.30 |
| IA | OpenAI SDK | 6.18.0 |
| Drag & Drop | @dnd-kit | 6.3.1 |
| Ícones | Lucide React | 0.563.0 |
| Datas | date-fns | 4.1.0 |
| Validação | Zod | 4.3.6 |
| Senhas | bcryptjs | 3.0.3 |

---

## 3. Infraestrutura e Deploy

| Propriedade | Valor |
|-------------|-------|
| Servidor | VPS Ubuntu (IP: 92.113.33.203) |
| Porta do app | 3000 |
| Domínio | naturaltadala.online |
| Proxy reverso | Nginx |
| Node.js | v22.19.0 (via nvm em /root/) |
| Processo | `npm start` via nohup |

**Comandos de deploy:**
```bash
# Build
sudo PATH=/root/.nvm/versions/node/v22.19.0/bin:$PATH npm run build

# Start (após matar processo anterior)
sudo fuser -k 3000/tcp
sudo bash -c 'export PATH=/root/.nvm/versions/node/v22.19.0/bin:$PATH && cd /home/ubuntu/lifequest-planner && nohup npm start > /dev/null 2>&1 &'
```

**Outro projeto no mesmo servidor:**
- Desenrola AI: porta 3020, domínio desenrolaai.site, dir /home/ubuntu/desenrola

> IMPORTANTE: Nunca iniciar lifequest na porta 3020 (é a porta do Desenrola).

---

## 4. Estrutura de Diretórios

```
lifequest-planner/
├── prisma/
│   └── schema.prisma          # Schema do banco de dados
├── public/
│   └── sounds/reward.m4a      # Som de recompensa
├── src/
│   ├── app/                   # Next.js App Router
│   │   ├── layout.tsx         # Root layout (dark mode, providers)
│   │   ├── page.tsx           # Home/Dashboard (redirect se não logado)
│   │   ├── globals.css        # CSS global com tema cyberpunk
│   │   ├── loading.tsx        # Loading global
│   │   ├── not-found.tsx      # Página 404
│   │   ├── today-client.tsx   # Client component da home
│   │   ├── login/page.tsx     # Login
│   │   ├── cadastro/page.tsx  # Registro
│   │   ├── welcome/page.tsx   # Landing page
│   │   ├── profile/page.tsx   # Perfil do usuário
│   │   ├── settings/page.tsx  # Configurações
│   │   ├── analytics/page.tsx # Analytics de hábitos
│   │   ├── month/page.tsx     # Visão mensal
│   │   ├── meals/page.tsx     # Refeições e nutrição
│   │   ├── finance/page.tsx   # Finanças
│   │   ├── tools/page.tsx     # Ferramentas (Pomodoro)
│   │   └── api/               # API Routes (30+ endpoints)
│   ├── components/
│   │   ├── auth/              # LoginForm, RegisterForm
│   │   ├── dashboard/         # DashboardGrid, widgets, insight cards
│   │   ├── habits/            # HabitCard, HabitForm, HabitList, ManagementModal
│   │   ├── tasks/             # TaskCard, TaskForm, WeekView
│   │   ├── meals/             # MealPlanCard, WizardModal, AdjustModal, WaterCard, MacrosCard
│   │   ├── finance/           # TransactionForm, FinanceDashboardCard, MiniChart
│   │   ├── profile/           # UserAvatar, ProfileMenu, ProfileDropdown
│   │   ├── tools/             # PomodoroTimer, FloatingPomodoroWidget
│   │   ├── layout/            # Header, BottomNav
│   │   ├── ui/                # Button, Card, Badge, Input, Progress, Skeleton, etc.
│   │   └── providers/         # ClientProviders (PomodoroProvider)
│   ├── contexts/
│   │   └── pomodoro-context.tsx  # Context + Provider do Pomodoro
│   ├── hooks/
│   │   ├── use-server-date.ts    # Hook para data do servidor (anti-cheat)
│   │   └── useMealPlan.ts        # Hook para gerenciar plano alimentar
│   ├── lib/
│   │   ├── auth.ts            # Configuração NextAuth
│   │   ├── db.ts              # Singleton Prisma Client
│   │   ├── utils.ts           # cn(), formatDate, getDaysInMonth, etc.
│   │   ├── actions.ts         # Server actions (hábitos, completions, stats)
│   │   ├── constants.ts       # Rewards, categorias, tipos de refeição
│   │   ├── levels.ts          # Sistema de níveis RPG
│   │   ├── tdee.ts            # Calculadora TDEE (Mifflin-St Jeor)
│   │   ├── get-user.ts        # getCurrentUser, requireUser
│   │   ├── server-date.ts     # getServerDate, getServerYesterday
│   │   ├── time-messages.ts   # Mensagens motivacionais de check-in/out
│   │   ├── validations/auth.ts # Schemas Zod para login/registro
│   │   └── hooks/             # Hooks auxiliares
│   │       ├── use-macros-summary.ts
│   │       ├── use-meal-photo-estimate.ts
│   │       ├── use-pomodoro-sound.ts
│   │       └── use-reward-sound.ts
│   ├── server/
│   │   ├── meals/estimateFromPhoto.ts    # Estimativa por foto (OpenAI Vision)
│   │   └── mealPlan/generateMealPlan.ts  # Geração de plano alimentar (OpenAI)
│   └── types/
│       ├── index.ts           # Tipos principais (Habit, Task, Meal, etc.)
│       ├── meal-estimate.ts   # Tipos para estimativa por foto
│       ├── meal-plan.ts       # Tipos para plano alimentar
│       └── next-auth.d.ts     # Augmentation do NextAuth
├── middleware.ts              # Auth middleware (rotas protegidas)
├── tailwind.config.ts         # Tema Cyberpunk Neon Red
├── next.config.ts             # Config do Next.js
├── tsconfig.json              # Config TypeScript
├── package.json               # Dependências e scripts
└── .env                       # Variáveis de ambiente
```

---

## 5. Design System

### Tema: Cyberpunk Neon Red

**Paleta de cores primárias (tailwind.config.ts):**
```
primary-50:  #fef1f1
primary-100: #fee0e0
primary-200: #ffc7c7
primary-300: #ff9e9e
primary-400: #ff5252
primary-500: #E02B2B  ← Cor principal
primary-600: #c41e1e
primary-700: #a51a1a
primary-800: #881919
primary-900: #6e1616
primary-950: #3c0808
```

**Cores de fundo:**
- Background da página: `#0E0F12`
- Background de cards: `#111217`
- Skeleton/placeholder: `#16171C`

**Texto:**
- Primário: `#EDEDED`
- Secundário: `#8A8F98`

**Dark Mode:** Sempre ativo (html tem class="dark" permanente).

### Efeitos de Glow (globals.css)

CSS variables:
```css
--glow-primary: 0 0 10px rgba(224, 43, 43, 0.3);
--glow-primary-intense: 0 0 20px rgba(224, 43, 43, 0.4);
--glow-primary-max: 0 0 30px rgba(224, 43, 43, 0.5);
--neon-red: rgba(255, 46, 46, 0.5);
--neon-red-soft: rgba(255, 46, 46, 0.15);
```

Utility classes:
- `.glow-sm` — Sombra de glow suave
- `.glow-md` — Sombra de glow média
- `.glow-lg` — Sombra de glow forte
- `.glow-pulse` — Animação de pulsação de glow
- `.neon-breathe` — Animação de respiração neon

### Animações customizadas
- `fade-in` — Fade in
- `slide-in-from-top-2` — Slide de cima
- `slide-in-from-right` — Slide da direita
- `glow-pulse` — Pulsação do glow neon
- `neon-breathe` — Respiração do efeito neon
- `confetti` — Queda de confete
- `spin-slow` — Rotação lenta (3s)

### Responsividade
- **Mobile-first**: Estilos base para mobile
- **Breakpoint principal**: `lg` (1024px) para desktop
- Bottom navigation fixa no mobile
- Modais: bottom sheet no mobile, centralizado no desktop

---

## 6. Banco de Dados (Prisma Schema)

**Provider:** PostgreSQL via Supabase

### Modelos

#### User
```prisma
model User {
  id        String   @id @default(cuid())
  name      String?
  email     String   @unique
  password  String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  // Relações: habits, completions, days, stats, settings, meals, transactions, categories, tasks, waterIntakes, mealPlan
}
```

#### Habit
```prisma
model Habit {
  id          String   @id @default(cuid())
  name        String
  icon        String   @default("🎯")
  monthlyGoal Int      @default(30)
  userId      String
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  // Index: userId
}
```

#### Day
```prisma
model Day {
  id         String    @id @default(cuid())
  date       String    // YYYY-MM-DD
  checkInAt  DateTime?
  checkOutAt DateTime?
  status     String    @default("pending") // pending | active | completed
  userId     String
  // Unique: userId + date
}
```

#### Completion
```prisma
model Completion {
  id      String @id @default(cuid())
  habitId String
  date    String // YYYY-MM-DD
  userId  String
  // Unique: habitId + date
}
```

#### UserStats
```prisma
model UserStats {
  id           String   @id @default(cuid())
  totalXp      Int      @default(0)
  totalCoins   Int      @default(0)
  globalStreak Int      @default(0)
  level        Int      @default(1)
  title        String   @default("Iniciante")
  userId       String   @unique
  updatedAt    DateTime @updatedAt
}
```

#### Settings
```prisma
model Settings {
  id              String @id @default(cuid())
  checkInTime     String @default("06:00")
  checkOutTime    String @default("22:00")
  waterGoalMl     Int    @default(2500)
  dashboardLayout Json?
  userId          String @unique
}
```

#### Task
```prisma
model Task {
  id          String    @id @default(cuid())
  title       String
  date        String    // YYYY-MM-DD
  type        String    @default("normal")  // normal | draggable | recurring
  priority    String    @default("medium")  // low | medium | high
  completed   Boolean   @default(false)
  completedAt DateTime?
  position    Int?      // Ordem dentro do dia
  time        String?   // HH:MM
  userId      String
  // Indexes: userId, userId+date, userId+completed
}
```

#### Category (Finanças)
```prisma
model Category {
  id        String  @id @default(cuid())
  name      String
  emoji     String
  color     String  // Tailwind color name
  isDefault Boolean
  userId    String? // Null para categorias padrão
  // Unique: userId + name
}
```

#### Transaction (Finanças)
```prisma
model Transaction {
  id         String   @id @default(cuid())
  type       String   // income | expense
  amount     Float
  date       String   // YYYY-MM-DD
  note       String?
  userId     String
  categoryId String
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
  // Indexes: userId, userId+date, userId+categoryId
}
```

#### Meal
```prisma
model Meal {
  id             String  @id @default(cuid())
  date           String  // YYYY-MM-DD
  type           String  // breakfast | lunch | dinner | snack
  quality        String  // healthy | ok | heavy
  time           String? // HH:MM
  note           String?
  caloriesKcal   Int?
  proteinG       Float?
  carbsG         Float?
  fatG           Float?
  estimateSource String? // photo | manual | meal_plan
  estimateJson   Json?
  userId         String
  // Unique: userId + date + type
  // Relação: items (MealItemEstimate[])
}
```

#### MealItemEstimate
```prisma
model MealItemEstimate {
  id           String @id @default(cuid())
  mealId       String
  name         String
  portion      String?
  caloriesKcal Int?
  proteinG     Float?
  carbsG       Float?
  fatG         Float?
  createdAt    DateTime @default(now())
}
```

#### WaterIntake
```prisma
model WaterIntake {
  id          String  @id @default(cuid())
  date        String  // YYYY-MM-DD
  milliliters Int     @default(0)
  goalReached Boolean @default(false)
  userId      String
  // Unique: userId + date
}
```

#### MealPlan
```prisma
model MealPlan {
  id              String   @id @default(cuid())
  userId          String   @unique
  objective       String   // emagrecer | manter | ganhar_massa | energia | equilibrar
  mealsPerDay     Int      // 3, 4 ou 5
  heightCm        Int?
  weightKg        Float?
  age             Int?
  goalWeightKg    Float?
  dailyCalories   Int?     // TDEE calculado
  dailyProteinG   Float?
  dailyCarbsG     Float?
  dailyFatG       Float?
  dietaryStyle    String?  // JSON array
  restrictions    String?  // JSON array
  notes           String?
  locale          String   @default("pt-BR")
  planJson        Json     // MealPlanJson completo
  generationCount Int      @default(1)
  adjustmentCount Int      @default(0)
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt
}
```

---

## 7. Autenticação e Middleware

### NextAuth v5 (src/lib/auth.ts)
- **Estratégia:** JWT (sem sessões no banco)
- **Provider:** CredentialsProvider (email + senha)
- **Hashing:** bcryptjs
- **Callbacks:** Adiciona `user.id` ao JWT token e session
- **Adapter:** PrismaAdapter para leitura de usuários

### Middleware (middleware.ts)
- **Rotas públicas:** `/welcome`, `/login`, `/cadastro`, `/api/auth/*`
- **Comportamento:**
  - Usuário logado acessando `/login` ou `/cadastro` → redirect para `/`
  - Usuário não logado acessando rota protegida → redirect para `/welcome`
- **Matcher:** Todas as rotas exceto _next/static, _next/image, favicon, e arquivos estáticos

---

## 8. Sistema de Gamificação

### Recompensas (src/lib/constants.ts)

| Ação | XP | Moedas |
|------|----|--------|
| Completar hábito | 5 | 1 |
| Todos os hábitos do dia | 10 | 2 |
| Streak bonus | 2 | 0 |
| Registrar refeição | 2 | 0 |
| Bônus refeição saudável | 5 | 1 |
| Completar tarefa | 3 | 0 |
| Registrar transação | 2 | 0 |
| Copo de água | 1 | 0 |
| Meta de água atingida | 5 | 1 |

### Níveis (src/lib/levels.ts)

| Nível | XP Necessário | Título |
|-------|---------------|--------|
| 1 | 0 | Iniciante |
| 2 | 50 | Aprendiz |
| 3 | 150 | Praticante |
| 4 | 300 | Dedicado |
| 5 | 500 | Consistente |
| 6 | 800 | Disciplinado |
| 7 | 1200 | Guerreiro |
| 8 | 1700 | Veterano |
| 9 | 2450 | Mestre |
| 10 | 3450 | Lenda |
| 11+ | +500 por nível | Lenda II, III, IV... |

- Level-up dispara modal de celebração com confete e som
- XP exibido com formatação (ex: "5k")
- Barra de progresso de XP no header

### Anti-Cheat: Server Date
- Todas as ações usam `getServerDate()` em vez de data do cliente
- Endpoint público `/api/server-time` para sincronização
- Hook `useServerDate()` com cache de 5 minutos

---

## 9. Módulo: Dashboard (Página Inicial)

**Arquivo principal:** `src/app/page.tsx` → `src/app/today-client.tsx`

### Funcionalidades
- Check-in/Check-out diário com timestamps
- Grid de hábitos com toggle de conclusão
- Lista de tarefas do dia (com drag de ontem)
- Quick cards: Refeição rápida, Água, Finanças
- Widgets customizáveis via drag-and-drop
- Stats insight cards (XP, moedas, streak, nível)

### Componentes
- `DashboardGrid` — Layout 3 colunas com @dnd-kit
- `SortableWidgetCard` — Wrapper draggable para widgets
- `AddWidgetsModal` — Modal para adicionar widgets ocultos
- `StatsInsightCard` — Card de estatísticas do usuário
- `HabitsInsightCard` — Card de progresso de hábitos

### API consolidada
- `GET /api/dashboard` — Retorna stats, day, habits com progresso, completions, tasks do dia e de ontem, tudo em uma requisição

---

## 10. Módulo: Hábitos

### Funcionalidades
- CRUD de hábitos (nome, ícone emoji, meta mensal)
- Toggle de conclusão diária
- Cálculo de streak individual por hábito
- Progresso mensal (completions/monthlyGoal)
- Undo de conclusão do dia

### Componentes
- `HabitCard` — Card com ícone, nome, progresso, toggle, streak badge, undo strip
- `HabitForm` — Modal de criação (nome, ícone, meta)
- `HabitList` — Lista de HabitCards
- `HabitManagementModal` — CRUD completo com edição inline

### Fluxo de dados
1. `GET /api/habits` → lista de hábitos
2. `POST /api/completions/toggle` → toggle com XP/coins/levelUp
3. `GET /api/habits/[id]/streak` → streak individual

---

## 11. Módulo: Tarefas

### Funcionalidades
- CRUD de tarefas com título, prioridade (low/medium/high), tempo opcional
- Visualização semanal com 7 colunas
- Drag-and-drop entre dias (reordenação)
- Tarefas de ontem incompletas aparecem no dashboard
- Marca como concluída com XP (apenas para tarefas do dia)

### Componentes
- `TaskCard` — Card draggable com checkbox, grip handle, cor de prioridade
- `TaskForm` — Modal de criação (título, prioridade, tempo)
- `WeekView` — Grid semanal com sortable tasks

### API
- `GET /api/tasks?week=YYYY-Www` — Tasks da semana
- `POST /api/tasks` — Criar task (data do servidor)
- `PUT /api/tasks/[id]` — Atualizar (com XP se completar)
- `DELETE /api/tasks/[id]` — Excluir
- `POST /api/tasks/reorder` — Reordenar/mover entre dias

---

## 12. Módulo: Refeições e Nutrição

### Funcionalidades
- Registro de refeições (café, almoço, jantar, lanche)
- Qualidade: saudável, normal, pesado
- Estimativa de macros por foto via IA (GPT-4o-mini Vision)
- Resumo de macros do dia (calorias, proteína, carbs, gordura)
- Histórico dos últimos 7 dias
- Analytics: streak, média por dia, distribuição por tipo e qualidade
- Quick-add direto do plano alimentar (com macros pré-preenchidos)

### Componentes
- `MealForm` — Modal completo para registrar refeição
- `MealQuickCard` — Card rápido no dashboard
- `MealPhotoEstimateModal` — Upload de foto + estimativa IA
- `MacrosSummaryCard` — Resumo de macros com barras de progresso e metas

### Tracking de Macros com Metas
Quando o usuário tem um plano alimentar com TDEE calculado, o MacrosSummaryCard mostra:
- Calorias consumidas / meta (ex: "1200 / 2100 kcal")
- Barras de progresso para proteína, carbs, gordura
- Indicador de quanto falta (ex: "Faltam 900 kcal e 30g de proteína")
- Barra fica vermelha se ultrapassar a meta

### Unique Constraint
- Uma refeição por tipo por dia (userId + date + type)
- Status 409 retornado se duplicar

---

## 13. Módulo: Plano Alimentar Inteligente (IA)

**Arquivos principais:**
- `src/server/mealPlan/generateMealPlan.ts`
- `src/lib/tdee.ts`
- `src/components/meals/meal-plan-wizard-modal.tsx`
- `src/components/meals/meal-plan-card.tsx`
- `src/components/meals/meal-plan-adjust-modal.tsx`
- `src/hooks/useMealPlan.ts`

### Onboarding (Wizard de 4 etapas)

**Step 1 — Biometria:**
- Idade (10-120)
- Altura em cm (80-250)
- Peso atual em kg (20-300)
- Peso meta em kg (20-300)
- Preview do TDEE em tempo real

**Step 2 — Preferências:**
- Objetivo: emagrecer, manter, ganhar massa, energia, equilibrar
- Refeições por dia: 3, 4 ou 5
- Estilo: simples, rápida, barata, variada (multi-select)
- Restrições: nenhuma, vegetariano, vegano, lactose, gluten, outra (multi-select)
- Observações (texto livre, max 500 chars)

**Step 3 — Resumo:**
- Revisão de todas as informações
- Mostra TDEE calculado e distribuição de macros
- Botão "Gerar Plano" (com loading)

### Cálculo TDEE (src/lib/tdee.ts)

Fórmula Mifflin-St Jeor (masculino, simplificação):
```
BMR = 10 × peso(kg) + 6.25 × altura(cm) - 5 × idade + 5
TDEE = BMR × 1.55 (moderadamente ativo)
```

Ajuste por objetivo:
| Objetivo | Ajuste calórico | Macros (P/C/G) |
|----------|-----------------|----------------|
| Emagrecer | -500 kcal | 40/30/30 |
| Ganhar massa | +300 kcal | 30/45/25 |
| Manter/Energia/Equilibrar | 0 | 30/40/30 |

Se peso-meta informado e objetivo é emagrecer, usa média entre peso atual e peso-meta para o cálculo.

### Geração via OpenAI

- **Modelo:** gpt-4o-mini
- **Formato:** JSON mode (response_format: json_object)
- **max_tokens:** 10000
- **temperature:** 0.7 (geração) / 0.5 (ajuste fino)
- **Retry:** Até 2 tentativas em caso de falha no parsing

**Estrutura do plano gerado (MealPlanJson):**
```typescript
{
  meta: {
    objectiveLabel: string,      // "Emagrecer"
    mealsPerDay: number,          // 3-5
    generatedAtISO: string,       // ISO timestamp
    disclaimer: string,           // Aviso nutricional
    dailyCalories?: number,       // TDEE calculado
    dailyProteinG?: number,
    dailyCarbsG?: number,
    dailyFatG?: number,
  },
  meals: [
    {
      type: "breakfast" | "lunch" | "dinner" | "snack",
      label: "Café da Manhã",
      options: [   // 7 opções por refeição
        {
          title: "Omelete com aveia",
          items: ["2 ovos", "30g de aveia", ...],
          portionNotes: "Porção de ~300g",
          estimatedCalories: 350,
          estimatedProteinG: 25,
          estimatedCarbsG: 30,
          estimatedFatG: 15,
        },
        // ... mais 6 opções
      ]
    },
    // ... mais refeições
  ],
  shoppingList: ["Ovos (2 dúzias)", ...],   // 20-30 itens
  guidelines: ["Beba 2L de água...", ...],    // 5-10 dicas
  substitutions: ["Troque arroz por...", ...], // 5-10 substituições
}
```

### Ajuste Fino

- Modal com textarea (max 500 chars)
- Exemplos: "tira banana que não gosto", "mais proteína no café"
- IA recebe plano existente + texto de ajuste
- Mantém estrutura, recalcula macros
- Limites: 3 ajustes por plano

### Quick-Add (Registro rápido)

Cada opção de refeição tem um botão "+":
1. Clica no "+" → `POST /api/meals`
2. type = tipo da refeição (breakfast, lunch, etc.)
3. quality = "healthy" (padrão)
4. note = título da opção + items
5. Macros pré-preenchidos da opção
6. estimateSource = "meal_plan"
7. Items criados como MealItemEstimate
8. Retorna XP/coins ganhos
9. Toast de confirmação
10. Status 409 se já registrou esse tipo hoje

### Limites de Uso

| Recurso | Limite |
|---------|--------|
| Gerações de plano | 3 |
| Ajustes finos | 3 |

- Contadores salvos no banco (generationCount, adjustmentCount)
- Botões desabilitados quando limite atingido
- API retorna 429 se tentar exceder

---

## 14. Módulo: Finanças

### Funcionalidades
- Registro de receitas e despesas
- 8 categorias padrão com emojis (Alimentação 🍔, Transporte 🚗, Moradia 🏠, Saúde 💊, Lazer 🎮, Educação 📚, Compras 🛒, Outros 📌)
- Resumo mensal (receita, despesa, saldo, gasto de hoje)
- Gráfico de evolução do saldo
- Breakdown por categoria com percentuais
- Seções drag-and-drop reordenáveis

### Componentes
- `TransactionForm` — Modal com tipo (receita/despesa), valor, categoria, nota
- `FinanceDashboardCard` — Card compacto para dashboard
- `FinanceMiniChart` — Gráfico SVG mini para dashboard
- `FinanceQuickCard` — Quick-add no dashboard

### API
- `GET /api/transactions?month=YYYY-MM` — Transações do mês
- `POST /api/transactions` — Criar (com XP)
- `PUT /api/transactions/[id]` — Atualizar
- `DELETE /api/transactions/[id]` — Excluir
- `GET /api/finance/summary?month=YYYY-MM` — Resumo financeiro
- `GET /api/finance/chart-data?period=month` — Dados para gráficos
- `GET /api/categories` — Categorias (auto-cria defaults)

---

## 15. Módulo: Hidratação (Água)

### Funcionalidades
- Meta diária configurável (padrão: 2500ml)
- Quick-add: 250ml, 500ml, 750ml, 1L
- Remoção de 250ml
- Barra de progresso com percentual
- Celebração ao atingir meta (ícone troféu)
- XP por copo + bônus por atingir meta

### Componente
- `WaterCard` — Card completo com barras, botões, insights
- `WaterQuickModal` — Modal rápido no dashboard

### API
- `GET /api/water` — Consumo de hoje (ou zeros)
- `POST /api/water` — Adicionar ml (com XP/coins, bônus se atingir meta)
- `DELETE /api/water?milliliters=X` — Remover ml

---

## 16. Módulo: Pomodoro Timer

### Funcionalidades
- Timer circular SVG com contagem regressiva
- 3 fases: Work (25min), Short Break (5min), Long Break (15min)
- Ciclos automáticos (pausa longa a cada N ciclos)
- Controles: Play, Pause, Reset, Skip
- Contador de pomodoros completados (por dia)
- Persistência completa entre páginas e reloads
- Widget flutuante global (canto inferior direito)
- Configurações ajustáveis (durações, ciclos)
- Sons: 3 beeps de 880Hz (A5) via Web Audio API

### Persistência (localStorage)
- `lifequest-pomodoro-settings` — Durações customizadas
- `lifequest-pomodoro-count` — Pomodoros do dia
- `lifequest-pomodoro-date` — Data dos pomodoros
- `lifequest-pomodoro-timer-state` — Estado completo (fase, status, endTimestamp/pausedRemaining)

### Arquitetura
- `PomodoroProvider` — Context global (src/contexts/pomodoro-context.tsx)
- `usePomodoro()` — Hook para acessar estado e controles
- `PomodoroTimer` — Componente visual principal (página /tools)
- `FloatingPomodoroWidget` — Widget flutuante (todas as páginas exceto públicas e /tools)

### Restauração de estado
- Running: Calcula tempo restante baseado em `endTimestamp` vs `Date.now()`
- Paused: Restaura `pausedRemaining` exato
- Expirado enquanto ausente: Avança para próxima fase + toca beeps
- `beforeunload` event: Salva estado antes de fechar aba

---

## 17. Módulo: Visão Mensal

**Arquivo:** `src/app/month/page.tsx`

### Funcionalidades
- Grid de hábitos × dias do mês
- Cada célula: toggle de conclusão (checkpoint circles)
- Separadores de semana (S1-S5)
- Gráfico SVG de área mostrando tendência de conclusão
- Navegação entre meses (prev/next)
- Linha de resumo semanal
- Integração com HabitManagementModal

---

## 18. Módulo: Analytics

**Arquivo:** `src/app/analytics/page.tsx`

### Funcionalidades
- Percentual geral de conclusão do mês
- Gráfico de barras de tendência diária
- Hábitos "em risco" (abaixo de 80% do ritmo)
- Hábitos "no caminho" (80%+ do ritmo)
- Badges de progresso por hábito

---

## 19. Módulo: Perfil e Configurações

### Perfil (/profile)
- Avatar com ring de progresso SVG
- Nível e título RPG
- Grid de stats (dias ativos, taxa de conclusão, melhor streak, hábitos)
- Seção de conquistas/badges (mockup com 5 desbloqueados, 5 bloqueados)

### Configurações (/settings)
- Horário de check-in (padrão: 06:00)
- Horário de check-out (padrão: 22:00)
- Meta de água (em litros, padrão: 2.5L)
- Exibe stats do usuário (XP, moedas, streak)
- Versão do app

### Componentes
- `UserAvatar` — Avatar circular com ring de XP e badge de nível
- `UserProfileMenu` — Menu com stats e dropdown no header
- `UserProfileDropdown` — Dropdown com opções e logout

---

## 20. API Routes — Referência Completa

### Autenticação
| Método | Rota | Descrição |
|--------|------|-----------|
| GET/POST | `/api/auth/[...nextauth]` | Handler NextAuth |

### Dashboard
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/dashboard` | Dados consolidados (stats, day, habits, completions, tasks) |

### Hábitos
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/habits` | Listar hábitos |
| POST | `/api/habits` | Criar hábito |
| GET | `/api/habits/[id]` | Buscar hábito |
| PUT | `/api/habits/[id]` | Atualizar hábito |
| DELETE | `/api/habits/[id]` | Excluir hábito |
| GET | `/api/habits/[id]/streak` | Streak do hábito |

### Completions
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/completions?date=YYYY-MM-DD` | Completions por data |
| GET | `/api/completions?year=Y&month=M` | Completions por mês |
| POST | `/api/completions/toggle` | Toggle hábito (body: habitId) |

### Day (Check-in/out)
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/day` | Dia atual |
| POST | `/api/day/check-in` | Check-in |
| POST | `/api/day/check-out` | Check-out (com streak + bônus) |
| POST | `/api/day/undo-checkin` | Desfazer check-in |
| POST | `/api/day/undo-checkout` | Desfazer check-out |

### Tarefas
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/tasks?week=YYYY-Www` | Tasks da semana |
| POST | `/api/tasks` | Criar task |
| PUT | `/api/tasks/[id]` | Atualizar task |
| DELETE | `/api/tasks/[id]` | Excluir task |
| POST | `/api/tasks/reorder` | Reordenar tasks |
| GET | `/api/tasks/summary` | Resumo do dia |

### Refeições
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/meals` | Refeições de hoje |
| POST | `/api/meals` | Registrar refeição (com XP) |
| PUT | `/api/meals/[id]` | Atualizar refeição |
| DELETE | `/api/meals/[id]` | Excluir refeição |
| GET | `/api/meals/analytics?period=week` | Analytics de refeições |
| GET | `/api/meals/macros-summary` | Resumo de macros (hoje + 7 dias) |
| GET | `/api/meals/summary` | Resumo simples do dia |
| POST | `/api/meals/estimate-photo` | Estimativa por foto (IA) |

### Plano Alimentar
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/meals/plan` | Buscar plano (com limites e TDEE) |
| DELETE | `/api/meals/plan` | Excluir plano |
| POST | `/api/meals/plan/generate` | Gerar plano via IA |
| POST | `/api/meals/plan/adjust` | Ajustar plano via IA |

### Finanças
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/transactions?month=YYYY-MM` | Transações do mês |
| POST | `/api/transactions` | Criar transação (com XP) |
| PUT | `/api/transactions/[id]` | Atualizar transação |
| DELETE | `/api/transactions/[id]` | Excluir transação |
| GET | `/api/finance/summary?month=YYYY-MM` | Resumo financeiro |
| GET | `/api/finance/chart-data?period=month` | Dados para gráficos |
| GET | `/api/categories` | Categorias (auto-cria defaults) |

### Água
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/water` | Consumo de hoje |
| POST | `/api/water` | Adicionar ml (com XP) |
| DELETE | `/api/water?milliliters=X` | Remover ml |

### Stats e Config
| Método | Rota | Descrição |
|--------|------|-----------|
| GET | `/api/stats` | Stats do usuário |
| GET | `/api/settings` | Configurações |
| PUT | `/api/settings` | Atualizar configurações |
| GET | `/api/server-time` | Data/hora do servidor (público) |

---

## 21. Componentes UI Reutilizáveis

Todos em `src/components/ui/`:

### Button
```typescript
interface ButtonProps extends HTMLButtonAttributes {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}
```
- Rounded-xl, focus ring, active scale animation, disabled state

### Card
- Container com border e shadow (`bg-zinc-950 border border-zinc-800`)
- `CardHeader` — Header com bottom border
- `CardContent` — Content com padding

### Badge
- Small tag/label component

### Input
- Styled input with dark theme

### Progress
- Progress bar component

### Skeleton
- Loading placeholder animation (`bg-zinc-800 animate-pulse`)

### LoadingSpinner
- Circular spinner animation

### Confetti
- 30 partículas caindo com cores aleatórias (red, gold, cyan, pink, purple)
- Auto-cleanup em 2 segundos

### LevelUpModal
- Modal de celebração: troféu com glow, nível, título, confete, som
- Gradient button "Continuar"

### Toast
- Notificação flutuante no topo

### DynamicBackground
- Background animado/dinâmico

### CollapsibleSection
- Seção expandível/recolhível com animação

### MissionCard
- Card de missão/quest

### SortablePageSections
- Componente reutilizável de seções de página reordenáveis via drag-and-drop
- Usa @dnd-kit
- Persiste layout no localStorage
- Usado em: meals/page.tsx, finance/page.tsx

---

## 22. Hooks Customizados

### useServerDate (src/hooks/use-server-date.ts)
```typescript
function useServerDate(): {
  serverDate: string;  // YYYY-MM-DD
  loading: boolean;
  refetch: () => void;
}
```
- Cache de 5 minutos global
- Deduplicação de requisições simultâneas
- Fallback para data local se fetch falhar

### useMealPlan (src/hooks/useMealPlan.ts)
```typescript
function useMealPlan(): {
  loading: boolean;
  generating: boolean;
  adjusting: boolean;
  error: string | null;
  data: MealPlanData;  // hasPlan, plan, onboarding, limits, TDEE
  generatePlan: (payload) => Promise<MealPlanJson | null>;
  adjustPlan: (text) => Promise<MealPlanJson | null>;
  deletePlan: () => Promise<boolean>;
  refetch: () => Promise<void>;
}
```

### useMacrosSummary (src/lib/hooks/use-macros-summary.ts)
```typescript
function useMacrosSummary(): {
  data: MacrosSummary | null;  // todayTotals, byMealType, last7Days
  loading: boolean;
  error: string | null;
  refresh: () => void;
}
```

### useMealPhotoEstimate (src/lib/hooks/use-meal-photo-estimate.ts)
```typescript
function useMealPhotoEstimate(): {
  estimate: (input) => Promise<void>;
  loading: boolean;
  error: string | null;
  result: MealPhotoEstimateResult | null;
  reset: () => void;
}
```

### useRewardSound (src/lib/hooks/use-reward-sound.ts)
- Toca `/sounds/reward.m4a` a 50% de volume

### usePomodoroSound (src/lib/hooks/use-pomodoro-sound.ts)
- Toca 3 beeps de 880Hz (A5) via Web Audio API

### usePomodoro (src/contexts/pomodoro-context.tsx)
```typescript
function usePomodoro(): {
  phase: "work" | "shortBreak" | "longBreak";
  status: "idle" | "running" | "paused";
  timeRemaining: number;
  currentCycle: number;
  completedPomodoros: number;
  settings: PomodoroSettings;
  phaseDuration: number;
  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  skip: () => void;
  updateSettings: (partial) => void;
}
```

---

## 23. Utilitários e Bibliotecas

### cn() — Class Names (src/lib/utils.ts)
Combina `clsx` + `tailwind-merge` para merge inteligente de classes Tailwind.

### formatDate(date) / getTodayString()
Formatação de data para YYYY-MM-DD.

### getDaysInMonth(year, month)
Retorna número de dias no mês.

### getWeekNumber(date)
Calcula semana do mês (1-5).

### getServerDate() / getServerNow() / getServerYesterday()
Funções server-only para data confiável (anti-cheat).

### getCheckInMessage(now, expected) / getCheckOutMessage(now, expected, allCompleted)
Mensagens motivacionais baseadas no timing de check-in/out.

### calculateLevel(totalXp) / getLevelInfo(totalXp) / checkLevelUp(prev, new)
Sistema de níveis RPG com progressão infinita.

### calculateTDEE(weight, height, age, objective, goalWeight?)
Fórmula Mifflin-St Jeor com ajustes por objetivo.

### Zod Schemas (src/lib/validations/auth.ts)
- `loginSchema`: Email + senha
- `registerSchema`: Nome + email + senha (min 8, maiúscula + número) + confirmação

---

## 24. Tipos TypeScript

### Principais (src/types/index.ts)
```typescript
Habit, Day, Completion, HabitWithProgress, DayProgress, MonthProgress,
UserStats, Settings, Toast, Category, Transaction, FinanceSummary,
Meal, MealSummary, WaterIntake, Task, TaskSummary
```

### Meal Plan (src/types/meal-plan.ts)
```typescript
MealPlanObjective, MealPlanMealsPerDay, DietaryStyleOption, RestrictionOption,
MealPlanOnboarding, MealPlanOption, MealPlanMeal, MealPlanMeta,
MealPlanJson, MealPlanData
```

### Meal Estimate (src/types/meal-estimate.ts)
```typescript
PlateSize, MealPhotoEstimateInput, MealPhotoEstimateItem, MealPhotoEstimateResult
```

### NextAuth (src/types/next-auth.d.ts)
- Augmenta `Session.user` e `JWT` com campo `id: string`

---

## 25. Padrões Arquiteturais

### Client vs Server Components
- Páginas usam `"use client"` para interatividade
- Auth checks feitos no middleware e API routes
- Server actions em `src/lib/actions.ts` para operações CRUD
- API routes em `src/app/api/` para endpoints REST

### Segurança
- Server-side date para todas as operações temporais (anti-cheat)
- Unique constraints para prevenir duplicação (meal type+date, habit+date)
- UserId em todas as queries (isolamento de dados)
- Validação de input em API routes
- Hashing de senhas com bcryptjs
- JWT para sessão (sem estado no servidor)

### Estado e Data Fetching
- `useState` + `useEffect` + `fetch` para dados
- Hooks customizados para lógica complexa (useMealPlan, useMacrosSummary)
- Context API para estado global (Pomodoro)
- localStorage para persistência client-side (dashboard layout, pomodoro, sortable sections)

### Layout e Navegação
- Bottom navigation fixa com 6 itens
- Header com stats do usuário
- SortablePageSections para páginas reordenáveis (meals, finance)
- DashboardGrid para dashboard com 3 colunas

### Drag & Drop
- @dnd-kit para todas as operações de drag
- SortablePageSections: componente reutilizável para seções reordenáveis
- DashboardGrid: layout de widgets com 3 colunas
- WeekView: tasks draggable entre dias
- Persistência de layout em localStorage

---

## 26. Variáveis de Ambiente

```env
DATABASE_URL=postgresql://...     # Supabase PostgreSQL connection string
NEXTAUTH_SECRET=...               # Secret para JWT do NextAuth
NEXTAUTH_URL=https://naturaltadala.online
OPENAI_API_KEY=sk-...             # API key do OpenAI (para plano alimentar e estimativa por foto)
```

---

## 27. Dependências

### Produção
| Pacote | Versão | Uso |
|--------|--------|-----|
| next | ^16.1.6 | Framework web |
| react / react-dom | ^19.0.0 | UI library |
| @prisma/client | ^5.22.0 | ORM para PostgreSQL |
| next-auth | ^5.0.0-beta.30 | Autenticação |
| @auth/prisma-adapter | ^2.11.1 | Adapter NextAuth ↔ Prisma |
| openai | ^6.18.0 | SDK OpenAI (IA) |
| @dnd-kit/core | ^6.3.1 | Drag & Drop |
| @dnd-kit/sortable | ^8.0.0 | Sortable helpers |
| @dnd-kit/modifiers | ^9.0.0 | Drag modifiers |
| @dnd-kit/utilities | ^3.2.2 | DnD utilities |
| bcryptjs | ^3.0.3 | Hashing de senhas |
| date-fns | ^4.1.0 | Manipulação de datas |
| lucide-react | ^0.563.0 | Ícones SVG |
| clsx | ^2.1.1 | Concatenação de classes |
| tailwind-merge | ^3.4.0 | Merge inteligente de Tailwind |
| zod | ^4.3.6 | Validação de schemas |

### Desenvolvimento
| Pacote | Versão | Uso |
|--------|--------|-----|
| typescript | ^5.7.0 | Linguagem |
| tailwindcss | ^3.4.16 | Framework CSS |
| prisma | ^5.22.0 | CLI do Prisma |
| postcss | ^8.4.49 | CSS processing |
| autoprefixer | ^10.4.20 | Prefixos CSS |
| tsx | ^4.19.0 | Execução de TypeScript |
| @types/react | ^19.0.0 | Types do React |
| @types/node | ^22.10.0 | Types do Node.js |
| @types/bcryptjs | ^2.4.6 | Types do bcryptjs |

### Scripts npm
```json
{
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "next lint",
  "db:generate": "prisma generate",
  "db:push": "prisma db push",
  "db:seed": "npx tsx prisma/seed.ts",
  "db:studio": "prisma studio",
  "db:reset": "prisma db push --force-reset && npm run db:seed",
  "setup": "npm run db:generate && npm run db:push && npm run db:seed"
}
```

### next.config.ts
```typescript
{
  reactStrictMode: true,
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
}
```

### tsconfig.json
- Target: ES2017
- Module: ESNext
- Path alias: `@/*` → `./src/*`
- Strict mode ativado
- Incremental compilation
