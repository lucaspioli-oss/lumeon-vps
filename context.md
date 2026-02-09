# LifeQuest Planner — Project Context

> Comprehensive technical reference for the LifeQuest Planner codebase.
> Last updated: February 2026.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Tech Stack](#2-tech-stack)
3. [Directory Structure](#3-directory-structure)
4. [Environment & Configuration](#4-environment--configuration)
5. [Database Schema (Prisma)](#5-database-schema-prisma)
6. [Authentication & Middleware](#6-authentication--middleware)
7. [Gamification System](#7-gamification-system)
8. [API Routes Reference](#8-api-routes-reference)
9. [Pages & Routing](#9-pages--routing)
10. [Components Reference](#10-components-reference)
11. [Custom Hooks](#11-custom-hooks)
12. [Context Providers & State Management](#12-context-providers--state-management)
13. [Utility Functions](#13-utility-functions)
14. [Server-Side Logic](#14-server-side-logic)
15. [Design System](#15-design-system)
16. [Type Definitions](#16-type-definitions)
17. [Constants & Configuration Values](#17-constants--configuration-values)
18. [Build & Deployment](#18-build--deployment)
19. [Architectural Patterns](#19-architectural-patterns)
20. [Key Files Quick Reference](#20-key-files-quick-reference)

---

## 1. Project Overview

**LifeQuest Planner** is a gamified life management platform that combines habit tracking, task management, financial control, meal planning, water intake tracking, and productivity timers into a unified experience with XP, coins, levels, and streaks.

- **Name**: lifequest-planner
- **Version**: 1.0.0
- **Description**: "Gamified habit tracking for a better life"
- **License**: MIT
- **Language**: Portuguese (pt-BR) UI, English code
- **Domain**: naturaltadala.online
- **Port**: 3000

### Core Modules

| Module | Description |
|--------|-------------|
| **Habits** | Daily habits with monthly goals, streaks, completion tracking |
| **Day System** | Check-in/check-out flow with daily status (pending/active/completed) |
| **Tasks** | Priority-based task management with drag-and-drop reordering |
| **Finance** | Income/expense tracking with categories, charts, summaries |
| **Meals** | Meal logging with AI-powered macro estimation (photo & text) |
| **Meal Plans** | AI-generated dietary plans with TDEE calculation |
| **Water** | Daily water intake tracking with configurable goals |
| **Timers** | Pomodoro timer + work stopwatch with server persistence |
| **Gamification** | XP, coins, 10+ levels, streaks, level-up celebrations |
| **Dashboard** | Customizable widget grid with drag-and-drop layout |

---

## 2. Tech Stack

### Core Framework
| Technology | Version | Purpose |
|------------|---------|---------|
| Next.js | 16.1.6 | Full-stack React framework (App Router) |
| React | 19.0.0 | UI library |
| TypeScript | 5.7.0 | Type safety |

### Database & ORM
| Technology | Version | Purpose |
|------------|---------|---------|
| PostgreSQL | — | Primary database (hosted on Supabase) |
| Prisma | 5.22.0 | ORM and schema management |

### Authentication
| Technology | Version | Purpose |
|------------|---------|---------|
| NextAuth | 5.0.0-beta.30 | JWT-based authentication |
| @auth/prisma-adapter | 2.11.1 | Prisma adapter for NextAuth |
| bcryptjs | 3.0.3 | Password hashing (12 salt rounds) |

### Styling & UI
| Technology | Version | Purpose |
|------------|---------|---------|
| Tailwind CSS | 3.4.16 | Utility-first CSS |
| clsx | 2.1.1 | Conditional class names |
| tailwind-merge | 3.4.0 | Tailwind conflict resolution |
| lucide-react | 0.563.0 | Icon library |

### AI Integration
| Technology | Version | Purpose |
|------------|---------|---------|
| OpenAI | 6.18.0 | Meal photo/text estimation, meal plan generation |

### Drag & Drop
| Technology | Version | Purpose |
|------------|---------|---------|
| @dnd-kit/core | 6.3.1 | Core drag-and-drop |
| @dnd-kit/sortable | 8.0.0 | Sortable lists |
| @dnd-kit/modifiers | 9.0.0 | Drag modifiers |
| @dnd-kit/utilities | 3.2.2 | DnD utilities |

### Utilities
| Technology | Version | Purpose |
|------------|---------|---------|
| date-fns | 4.1.0 | Date manipulation (pt-BR locale) |
| zod | 4.3.6 | Schema validation |

---

## 3. Directory Structure

```
lifequest-planner/
├── prisma/
│   ├── schema.prisma              # Database schema (14 models)
│   ├── seed.ts                    # Database seeding (demo user)
│   └── migrations/                # Auto-generated migrations
│
├── public/
│   └── sounds/
│       └── reward.m4a             # Reward notification sound
│
├── src/
│   ├── app/                       # Next.js App Router
│   │   ├── layout.tsx             # Root layout (providers, background, nav)
│   │   ├── page.tsx               # Home page (auth redirect wrapper)
│   │   ├── today-client.tsx       # Main today page (898 lines)
│   │   ├── loading.tsx            # Root loading state
│   │   ├── globals.css            # Global styles, CSS vars, animations
│   │   │
│   │   ├── actions/
│   │   │   └── auth.ts            # Server action: user registration
│   │   │
│   │   ├── api/                   # 38+ API route handlers
│   │   │   ├── auth/[...nextauth]/route.ts
│   │   │   ├── habits/            # CRUD + streak
│   │   │   ├── completions/       # Toggle + list
│   │   │   ├── day/               # Check-in/out + undo
│   │   │   ├── tasks/             # CRUD + reorder + summary
│   │   │   ├── meals/             # CRUD + AI estimation + plans + analytics
│   │   │   ├── water/             # Track intake
│   │   │   ├── transactions/      # CRUD
│   │   │   ├── categories/        # Financial categories
│   │   │   ├── finance/           # Summary + chart data
│   │   │   ├── stats/             # User stats
│   │   │   ├── settings/          # User settings
│   │   │   ├── dashboard/         # Aggregated dashboard data
│   │   │   ├── timer/             # Pomodoro + work timer
│   │   │   └── server-time/       # Server time (public)
│   │   │
│   │   ├── welcome/page.tsx       # Landing page
│   │   ├── login/page.tsx         # Login form
│   │   ├── cadastro/page.tsx      # Registration form
│   │   ├── month/page.tsx         # Monthly habit calendar
│   │   ├── finance/page.tsx       # Finance dashboard
│   │   ├── meals/page.tsx         # Meal tracking
│   │   ├── analytics/page.tsx     # Statistics & insights
│   │   ├── tools/page.tsx         # Pomodoro & work timer
│   │   ├── profile/page.tsx       # User profile
│   │   └── settings/page.tsx      # User preferences
│   │
│   ├── components/                # 62 component files
│   │   ├── auth/                  # Login/register forms
│   │   ├── dashboard/             # Widget grid, insight cards
│   │   ├── habits/                # Habit cards, forms, management
│   │   ├── tasks/                 # Task cards, forms, week view
│   │   ├── meals/                 # Meal forms, AI estimation, water, macros
│   │   ├── finance/               # Transaction forms, charts, dashboards
│   │   ├── layout/                # Header, bottom navigation
│   │   ├── profile/               # Avatar, profile menu/dropdown
│   │   ├── tools/                 # Pomodoro, work timer, floating widget
│   │   ├── ui/                    # Reusable: button, card, input, badge, etc.
│   │   ├── providers/             # Client-side context wrappers
│   │   └── landing/               # Welcome page components
│   │
│   ├── contexts/                  # React Context providers
│   │   ├── pomodoro-context.tsx   # Pomodoro timer state
│   │   └── work-timer-context.tsx # Work timer state
│   │
│   ├── hooks/                     # Custom React hooks
│   │   ├── use-server-date.ts     # Server date with cache
│   │   └── useMealPlan.ts         # Meal plan CRUD operations
│   │
│   ├── lib/                       # Core utilities
│   │   ├── auth.ts                # NextAuth configuration
│   │   ├── db.ts                  # Prisma client singleton
│   │   ├── constants.ts           # Rewards, levels, categories, meals
│   │   ├── levels.ts              # Level calculation, XP formatting
│   │   ├── utils.ts               # cn(), formatDate, getDaysInMonth
│   │   ├── get-user.ts            # Session user retrieval
│   │   ├── server-date.ts         # Server-side date utilities
│   │   ├── tdee.ts                # TDEE & macros calculator
│   │   ├── time-messages.ts       # Motivational check-in/out messages
│   │   ├── hooks/                 # Library-level hooks
│   │   │   ├── use-macros-summary.ts
│   │   │   ├── use-meal-photo-estimate.ts
│   │   │   ├── use-meal-text-estimate.ts
│   │   │   ├── use-pomodoro-sound.ts
│   │   │   └── use-reward-sound.ts
│   │   └── validations/
│   │       └── auth.ts            # Zod schemas (login, register)
│   │
│   ├── server/                    # Server-only logic
│   │   ├── meals/
│   │   │   ├── estimateFromPhoto.ts    # OpenAI Vision API
│   │   │   ├── estimateFromText.ts     # OpenAI text completion
│   │   │   └── normalizeEstimateResult.ts
│   │   └── mealPlan/
│   │       └── generateMealPlan.ts     # AI meal plan generation
│   │
│   └── types/                     # TypeScript definitions
│       ├── index.ts               # Core types (Habit, Day, Task, etc.)
│       ├── next-auth.d.ts         # NextAuth type augmentation
│       ├── meal-estimate.ts       # Meal estimation types
│       └── meal-plan.ts           # Meal plan types
│
├── middleware.ts                   # Route auth & redirects
├── package.json
├── tsconfig.json                   # Path alias: @/* → ./src/*
├── tailwind.config.ts              # Cyberpunk Neon Red theme
├── next.config.ts                  # Strict mode, ignore build errors
├── postcss.config.mjs
└── .env                            # DATABASE_URL, NEXTAUTH_*, OPENAI_API_KEY
```

---

## 4. Environment & Configuration

### Environment Variables (.env)
```
DATABASE_URL=postgresql://...       # Supabase PostgreSQL connection
NEXTAUTH_SECRET=...                 # JWT signing key
NEXTAUTH_URL=https://naturaltadala.online
OPENAI_API_KEY=...                  # For meal estimation & plan generation
```

### next.config.ts
- `reactStrictMode: true`
- `typescript.ignoreBuildErrors: true`
- `eslint.ignoreDuringBuilds: true`

### tsconfig.json
- Target: ES2017
- Strict mode enabled
- Module resolution: bundler
- Path alias: `@/*` maps to `./src/*`

### package.json Scripts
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

---

## 5. Database Schema (Prisma)

**Provider**: PostgreSQL (Supabase)
**File**: `prisma/schema.prisma`
**Models**: 14 total

### Core Models

#### User
```prisma
model User {
  id          String   @id @default(cuid())
  name        String?
  email       String   @unique
  password    String                        # bcryptjs hashed
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  # Relations: habits, completions, days, stats, settings, transactions,
  #            categories, meals, tasks, waterIntakes, mealPlan,
  #            workTimerState, pomodoroState
}
```

#### Habit
```prisma
model Habit {
  id          String   @id @default(cuid())
  name        String
  icon        String   @default("🎯")       # Emoji icon
  monthlyGoal Int      @default(30)          # Target days per month
  userId      String
  completions Completion[]
  @@index([userId])
}
```

#### Day
```prisma
model Day {
  id         String    @id @default(cuid())
  date       String                          # YYYY-MM-DD format
  checkInAt  DateTime?
  checkOutAt DateTime?
  status     String    @default("pending")   # pending | active | completed
  userId     String
  @@unique([userId, date])
}
```

#### Completion
```prisma
model Completion {
  id      String @id @default(cuid())
  habitId String
  date    String                             # YYYY-MM-DD format
  userId  String
  @@unique([habitId, date])
}
```

#### UserStats
```prisma
model UserStats {
  id           String @id @default(cuid())
  totalXp      Int    @default(0)
  totalCoins   Int    @default(0)
  globalStreak Int    @default(0)
  level        Int    @default(1)
  title        String @default("Iniciante")
  userId       String @unique
}
```

#### Settings
```prisma
model Settings {
  id              String @id @default(cuid())
  checkInTime     String @default("06:00")
  checkOutTime    String @default("22:00")
  waterGoalMl     Int    @default(2500)
  dashboardLayout Json?                      # Widget layout (V3)
  userId          String @unique
}
```

### Finance Models

#### Category
```prisma
model Category {
  id        String  @id @default(cuid())
  name      String
  emoji     String
  color     String                           # Tailwind color name
  isDefault Boolean @default(false)
  userId    String?                          # null = system default
  transactions Transaction[]
  @@unique([userId, name])
}
```

#### Transaction
```prisma
model Transaction {
  id         String @id @default(cuid())
  type       String                          # "income" | "expense"
  amount     Float
  date       String                          # YYYY-MM-DD
  note       String?
  userId     String
  categoryId String
  @@index([userId, date])
  @@index([userId, categoryId])
}
```

### Meal Models

#### Meal
```prisma
model Meal {
  id             String  @id @default(cuid())
  date           String                      # YYYY-MM-DD
  type           String                      # breakfast | lunch | dinner | snack
  quality        String                      # healthy | ok | heavy
  time           String?                     # HH:MM
  note           String?
  caloriesKcal   Int?
  proteinG       Float?
  carbsG         Float?
  fatG           Float?
  estimateSource String?                     # "photo" | "manual"
  estimateJson   Json?
  userId         String
  items          MealItemEstimate[]
  @@unique([userId, date, type])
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
  @@index([mealId])
}
```

#### WaterIntake
```prisma
model WaterIntake {
  id          String  @id @default(cuid())
  date        String                         # YYYY-MM-DD
  milliliters Int     @default(0)
  goalReached Boolean @default(false)
  userId      String
  @@unique([userId, date])
}
```

#### MealPlan
```prisma
model MealPlan {
  id              String @id @default(cuid())
  userId          String @unique
  objective       String                     # Weight loss, muscle gain, etc.
  mealsPerDay     Int
  heightCm        Int?
  weightKg        Float?
  age             Int?
  goalWeightKg    Float?
  dailyCalories   Int?
  dailyProteinG   Float?
  dailyCarbsG     Float?
  dailyFatG       Float?
  dietaryStyle    String?                    # JSON: ["simples","rapida",...]
  restrictions    String?                    # JSON: ["vegetariano","vegano",...]
  notes           String?
  locale          String  @default("pt-BR")
  planJson        Json                       # Full generated plan
  generationCount Int     @default(1)        # Max 3 generations
  adjustmentCount Int     @default(0)        # Max 3 adjustments
}
```

### Task Model

#### Task
```prisma
model Task {
  id          String    @id @default(cuid())
  title       String
  date        String                         # YYYY-MM-DD
  type        String    @default("normal")   # normal | draggable | recurring
  priority    String    @default("medium")   # low | medium | high
  completed   Boolean   @default(false)
  completedAt DateTime?
  position    Int?                           # Order within day
  time        String?                        # HH:MM
  userId      String
  @@index([userId, date])
  @@index([userId, completed])
}
```

### Timer Models

#### WorkTimerState
```prisma
model WorkTimerState {
  id        String  @id @default(cuid())
  elapsed   Int     @default(0)              # Seconds
  running   Boolean @default(false)
  startedAt BigInt?                          # Millisecond timestamp
  userId    String  @unique
}
```

#### PomodoroState
```prisma
model PomodoroState {
  id                    String  @id @default(cuid())
  phase                 String  @default("work")   # work | shortBreak | longBreak
  status                String  @default("idle")   # idle | running | paused
  currentCycle          Int     @default(1)
  endTimestamp          BigInt?
  pausedRemaining       Int?
  completedToday        Int     @default(0)
  completedDate         String?
  workDuration          Int     @default(25)        # Minutes
  shortBreakDuration    Int     @default(5)
  longBreakDuration     Int     @default(15)
  cyclesBeforeLongBreak Int     @default(4)
  userId                String  @unique
}
```

---

## 6. Authentication & Middleware

### NextAuth Configuration (`src/lib/auth.ts`)
- **Strategy**: JWT (not database sessions)
- **Provider**: Credentials (email + password)
- **Password**: bcryptjs hash comparison
- **Callbacks**: JWT callback adds `userId`, Session callback exposes it
- **Login page**: `/login`

### Auth Flow
1. User submits email + password
2. Credentials provider finds user by email in DB
3. `bcrypt.compare()` validates password against stored hash
4. JWT token created with `userId` attached
5. Session includes `user.id` from token

### Registration (`src/app/actions/auth.ts`)
- Server action with Zod validation
- Checks for existing email
- Hashes password with bcryptjs
- Creates user + initial UserStats record

### Validation Schemas (`src/lib/validations/auth.ts`)
```typescript
loginSchema: { email: z.string().email(), password: z.string().min(1) }
registerSchema: {
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8).regex(/[A-Z]/).regex(/[0-9]/),
  confirmPassword: z.string()  // Must match password
}
```

### Middleware (`middleware.ts`)
- **Public routes**: `/welcome`, `/login`, `/cadastro`, `/api/auth/*`
- **Logged-in users** on `/login` or `/cadastro` → redirect to `/`
- **Unauthenticated users** on protected routes → redirect to `/welcome`
- **Matcher**: Excludes `_next/static`, `_next/image`, `favicon.ico`, static files

### Demo User (seeded)
- Email: `demo@lifequest.app`
- Password: `Demo123!`

---

## 7. Gamification System

### Level Progression

| Level | Title | XP Required |
|-------|-------|-------------|
| 1 | Iniciante | 0 |
| 2 | Aprendiz | 50 |
| 3 | Praticante | 150 |
| 4 | Dedicado | 300 |
| 5 | Consistente | 500 |
| 6 | Disciplinado | 800 |
| 7 | Guerreiro | 1,200 |
| 8 | Veterano | 1,700 |
| 9 | Mestre | 2,450 |
| 10 | Lenda | 3,450 |
| 11+ | Lenda I, II, III... | +500 XP each |

Levels above 10 use roman numeral suffixes (Lenda II, Lenda III, etc.).

### Reward Values

| Action | XP | Coins |
|--------|-----|-------|
| Complete a habit | 5 | 1 |
| All habits bonus (daily) | 10 | 2 |
| Streak bonus (per day) | 2 | 0 |
| Register a transaction | 2 | 0 |
| Log a meal | 2 | 0 |
| All meals bonus (daily) | 5 | 1 |
| Complete a task | 3 | 0 |
| Drink water (per glass) | 1 | 0 |
| Reach water goal (daily) | 5 | 1 |

### Level Functions (`src/lib/levels.ts`)
- `calculateLevel(totalXp)` → `{ level, title }`
- `getLevelInfo(totalXp)` → detailed progress info with percentage
- `checkLevelUp(previousXp, newXp)` → detects level change
- `formatXp(xp)` → human-readable (e.g., "1.5k")

### Level-Up Celebration
- `LevelUpModal` component with confetti animation (50 particles)
- Reward sound (`/sounds/reward.m4a`)
- Trophy icon with gradient background
- Custom confetti colors: #E02B2B, #FF2E2E, #FFD700, #00D4FF, #FF6B9D, #9333EA

---

## 8. API Routes Reference

All routes require authentication unless marked (public). All use server-side dates via `getServerDate()`.

### Habits

| Method | Route | Purpose | Response |
|--------|-------|---------|----------|
| GET | `/api/habits` | List all habits | `Habit[]` |
| POST | `/api/habits` | Create habit | `Habit` |
| GET | `/api/habits/[id]` | Get single habit | `Habit` |
| PUT | `/api/habits/[id]` | Update habit | `Habit` |
| DELETE | `/api/habits/[id]` | Delete habit | `{ success: true }` |
| GET | `/api/habits/[id]/streak` | Get habit streak | `{ streak: number }` |

### Completions

| Method | Route | Purpose | Response |
|--------|-------|---------|----------|
| GET | `/api/completions` | Get completions | `Completion[]` (query: ?date or ?year&month) |
| POST | `/api/completions/toggle` | Toggle completion | `{ completed, xp, coins, leveledUp }` |

Toggle flow: If completion exists → delete + remove XP/coins. If not → create + award XP/coins + check level-up.

### Day Management

| Method | Route | Purpose | Response |
|--------|-------|---------|----------|
| GET | `/api/day` | Get today's day | `Day \| null` |
| POST | `/api/day/check-in` | Start day | `Day + timeMessage` |
| POST | `/api/day/check-out` | End day | `Day + streak + bonus info` |
| POST | `/api/day/undo-checkin` | Cancel check-in | `Day` (fails if habits already marked) |
| POST | `/api/day/undo-checkout` | Cancel check-out | `Day` (removes bonus XP/coins if earned) |

### Tasks

| Method | Route | Purpose | Response |
|--------|-------|---------|----------|
| GET | `/api/tasks` | List tasks | `Task[]` (query: ?week or default today) |
| POST | `/api/tasks` | Create task | `Task` |
| PUT | `/api/tasks/[id]` | Update task | `{ task, xp, coins }` |
| DELETE | `/api/tasks/[id]` | Delete task | `{ success: true }` |
| POST | `/api/tasks/reorder` | Reorder task | `{ success: true }` |
| GET | `/api/tasks/summary` | Today's stats | `{ totalToday, completedToday, pendingToday }` |

### Meals

| Method | Route | Purpose | Response |
|--------|-------|---------|----------|
| GET | `/api/meals` | List today's meals | `Meal[]` (with items) |
| POST | `/api/meals` | Log meal | `{ meal, xp, coins }` |
| PUT | `/api/meals/[id]` | Update meal | `Meal` |
| DELETE | `/api/meals/[id]` | Delete meal | `{ success: true }` |
| GET | `/api/meals/summary` | Meal counts today | `{ mealsToday, healthyCount, okCount, heavyCount }` |
| GET | `/api/meals/macros-summary` | Macro totals | `{ todayTotals, byMealTypeToday, last7Days }` |
| POST | `/api/meals/estimate-text` | AI text estimation | OpenAI result with items/macros |
| POST | `/api/meals/estimate-photo` | AI photo estimation | OpenAI result with items/macros |
| GET | `/api/meals/analytics` | Meal analytics | `{ chartData, typeBreakdown, qualityBreakdown, streak }` |

### Meal Plans (AI-Generated)

| Method | Route | Purpose | Limits |
|--------|-------|---------|--------|
| GET | `/api/meals/plan` | Get user's plan | — |
| DELETE | `/api/meals/plan` | Delete plan | — |
| POST | `/api/meals/plan/generate` | Generate new plan | Max 3 generations |
| POST | `/api/meals/plan/adjust` | Adjust existing plan | Max 3 adjustments |

### Water

| Method | Route | Purpose | Response |
|--------|-------|---------|----------|
| GET | `/api/water` | Get today's water | `{ milliliters, goalReached, date }` |
| POST | `/api/water` | Add water | `{ waterIntake, xp, coins, stats, leveledUp? }` |
| DELETE | `/api/water` | Remove water | `{ milliliters, goalReached }` |

### Finance

| Method | Route | Purpose | Response |
|--------|-------|---------|----------|
| GET | `/api/categories` | Get categories | `Category[]` (creates defaults if none) |
| GET | `/api/transactions` | List transactions | `Transaction[]` (query: ?date or ?month) |
| POST | `/api/transactions` | Create transaction | `{ transaction, xp, coins }` |
| PUT | `/api/transactions/[id]` | Update transaction | `Transaction` |
| DELETE | `/api/transactions/[id]` | Delete transaction | `{ success: true }` |
| GET | `/api/finance/summary` | Financial summary | `{ totalIncome, totalExpense, balance, todayExpense }` |
| GET | `/api/finance/chart-data` | Chart data | `{ chartData, categoryBreakdown }` (query: ?period) |

### User & Stats

| Method | Route | Purpose | Auth |
|--------|-------|---------|------|
| GET | `/api/stats` | User stats | Yes |
| GET | `/api/settings` | User settings | Yes |
| PUT | `/api/settings` | Update settings | Yes |
| GET | `/api/dashboard` | Aggregated dashboard data | Yes |
| GET | `/api/server-time` | Server time | **Public** |

### Timers

| Method | Route | Purpose |
|--------|-------|---------|
| GET | `/api/timer/pomodoro` | Get pomodoro state |
| PUT | `/api/timer/pomodoro` | Update pomodoro state |
| GET | `/api/timer/work` | Get work timer state |
| PUT | `/api/timer/work` | Update work timer state |

---

## 9. Pages & Routing

| Path | File | Auth | Description |
|------|------|------|-------------|
| `/` | `app/page.tsx` + `today-client.tsx` | Yes | Main dashboard: habits, tasks, finance, meals, water |
| `/welcome` | `app/welcome/page.tsx` | No | Landing page with features overview |
| `/login` | `app/login/page.tsx` | No | Login form (email + password) |
| `/cadastro` | `app/cadastro/page.tsx` | No | Registration form with password validation |
| `/month` | `app/month/page.tsx` | Yes | Monthly habit calendar with SVG area chart |
| `/finance` | `app/finance/page.tsx` | Yes | Finance dashboard with charts |
| `/meals` | `app/meals/page.tsx` | Yes | Meal tracking, AI estimation, water |
| `/analytics` | `app/analytics/page.tsx` | Yes | Statistics and insights |
| `/tools` | `app/tools/page.tsx` | Yes | Pomodoro timer + work stopwatch |
| `/profile` | `app/profile/page.tsx` | Yes | User profile with stats and avatar |
| `/settings` | `app/settings/page.tsx` | Yes | Check-in/out times, water goal, dashboard layout |

### Root Layout (`app/layout.tsx`)
Wraps all pages with:
- `DynamicBackground` (animated gradient blobs)
- `ClientProviders` (Pomodoro + WorkTimer contexts)
- `BottomNav` (fixed bottom navigation)
- HTML has `class="dark"` always (dark mode only)

### Bottom Navigation Items
- Home (`/`) — Home icon
- Month (`/month`) — Calendar icon
- Finances (`/finance`) — DollarSign icon
- Meals (`/meals`) — UtensilsCrossed icon
- Analytics (`/analytics`) — BarChart3 icon
- Tools (`/tools`) — Wrench icon

---

## 10. Components Reference

### Auth Components (`components/auth/`)

#### LoginForm
- Email + password inputs
- Show/hide password toggle (Eye icon)
- "Registered" success message from signup redirect
- Uses `signIn` from NextAuth
- Link to `/cadastro`

#### RegisterForm
- Name, email, password, confirm password
- Real-time password strength indicators:
  - Min 8 characters
  - 1 uppercase letter
  - 1 number
- Show/hide password toggle

### Dashboard Components (`components/dashboard/`)

#### DashboardGrid (534 lines)
- Multi-container drag-and-drop layout (3 columns on desktop)
- Uses `@dnd-kit/core` with custom collision detection
- Auto-saves layout to `localStorage` and server (`Settings.dashboardLayout`)
- Edit mode with drag handles, close buttons, add widgets modal
- Widget size tiers via `data-widget-size` attribute (xs/sm/md)

#### StatsInsightCard
- Displays: level, title, total XP, total coins
- Gradient background: primary-500/10 → purple-500/10

#### HabitsInsightCard
- Displays: completed/total, progress bar, current/best streak
- Gradient progress bar: from-primary-500 to-rose-400

#### AddWidgetsModal
- Column selector (left/center/right)
- Shows hidden widgets with metadata
- Plus button to add each widget

#### SortableWidgetCard
- `@dnd-kit/sortable` integration
- Edit mode: outline highlight, drag handle, close button

### Habit Components (`components/habits/`)

#### HabitCard
- Icon emoji (3xl), name + progress count
- Flame badge for active streaks
- Large circular toggle button (w-14 h-14)
- Progress bar (h-2)
- Undo strip when completed
- Glow on active: `shadow-[0_0_12px_var(--glow-primary)]`

#### HabitList
- Maps HabitCard components
- Empty state: "Nenhum hábito ainda"

#### HabitForm
- Bottom sheet (mobile) / centered modal (desktop)
- 12 emoji options: 🎯 💪 📚 🏃 🧘 💧 🥗 😴 ✍️ 🎨 🎵 💰
- Fields: name, icon, monthly goal (1-31)

#### HabitManagementModal
- Full modal with all habits listed
- Add, edit, delete operations inline
- Emoji picker with ring highlight
- Confirmation for deletion

### Task Components (`components/tasks/`)

#### TaskCard
- Left border color-coded by priority (low=green, medium=yellow, high=red)
- Drag handle (GripVertical), checkbox, title, time
- Completed: opacity-60 + strikethrough
- Delete button on hover

#### TaskForm
- Title input, priority selector (color buttons), time input
- Bottom sheet animation

#### TaskQuickCard
- Today's completed/total count
- Progress bar
- Compact grid showing counts

#### WeekView
- 7-day responsive grid (1 col mobile → 7 cols desktop)
- Today indicator: `ring-2 ring-primary-500`
- Task cards per day with add button

### Meal Components (`components/meals/`)

#### MealQuickCard
- Meals today (X/4)
- Three quality categories (🟢 Healthy, 🟡 OK, 🔴 Heavy)

#### MealForm
- Meal type selector, quality selector
- Macros input (calories, protein, carbs, fat)
- Optional notes

#### MealPhotoEstimateModal
- Camera/image upload
- Plate size selector (small/medium/large)
- AI-powered macro estimation via OpenAI Vision

#### MealPlanCard
- Displays AI-generated weekly meal plan

#### MealPlanWizardModal
- Multi-step wizard for plan generation
- Goal, dietary preferences, restrictions

#### MealPlanAdjustModal
- Text-based plan modification

#### MacrosSummaryCard
- Macro breakdown (protein, carbs, fat)
- Progress bars, calorie display

#### WaterCard
- Daily intake tracker with goal visualization
- Plus/minus buttons

#### WaterQuickModal
- Quick water intake options (250ml, 500ml, 750ml, 1L)

#### TodayMealsList
- Timeline view of today's meals

### Finance Components (`components/finance/`)

#### FinanceDashboardCard
- Balance (color-coded: green/red)
- Mini chart (last 7 days)
- Income (TrendingUp green) / Expense (TrendingDown red)
- Daily expense insight

#### FinanceQuickCard
- Month balance, income/expense boxes
- Light theme support

#### FinanceMiniChart
- SVG mini area chart (7 days)

#### TransactionForm
- Type selector (income/expense)
- Amount input, category selector, note

### Layout Components (`components/layout/`)

#### Header
- **Desktop**: Logo "LifeQuest" left, UserProfileMenu right
- **Mobile (2 rows)**:
  - Row 1: Level badge (Shield), streak (Flame), XP (Sparkles), coins, settings
  - Row 2: Title, XP progress bar

#### BottomNav
- 6 navigation items
- Active state: primary color + background
- Sticky bottom (z-40)
- Hidden on public routes

### Profile Components (`components/profile/`)

#### UserAvatar
- Initials from name
- SVG progress ring
- Ring color by level (green < 5, blue < 10, purple < 20, yellow 20+)
- Level badge (bottom-right)
- Sizes: sm, md, lg, xl

#### UserProfileDropdown
- Avatar, name, title
- Level + streak badges
- XP progress bar
- Links: Profile, Settings, Logout

#### UserProfileMenu
- Desktop profile trigger from header

### Tools Components (`components/tools/`)

#### PomodoroTimer
- SVG circular progress ring (280x280, 120px radius)
- Phase colors: work=#E02B2B, shortBreak=#10B981, longBreak=#3B82F6
- Cycle dots (filled/empty)
- Controls: Reset, Play/Pause, Skip
- Settings panel: work/break durations, cycle count

#### WorkTimer
- Stopwatch style (HH:MM:SS)
- Start/pause/reset controls

#### FloatingPomodoroWidget
- Fixed bottom-right position
- Shows both timers if active
- Pulsing status dot (color-coded)
- Click navigates to `/tools`
- Hidden on `/tools` page and public routes

### UI Components (`components/ui/`)

#### Button
- Variants: primary, secondary, ghost, danger
- Sizes: sm, md, lg
- Active scale: 0.98
- Focus ring with theme color

#### Card
- `Card`: rounded-2xl, border, shadow
- `CardHeader`: px-4 py-3, border-b
- `CardContent`: p-4

#### Badge
- Variants: default, success, warning, danger, info
- Rounded-full, px-2 py-0.5

#### Input
- Optional label, error message
- Min height 40px, focus ring primary
- Error state: red border + ring

#### Progress
- Smooth 500ms transition
- Glow at 80%: `--glow-primary`
- Enhanced glow at 100%: `--glow-primary-intense`

#### Skeleton
- `animate-pulse` with zinc-800 background

#### LoadingSpinner
- Star icon with `animate-spin-slow` (3s)
- Pulsing ring + 3 bouncing dots

#### LevelUpModal
- 50 confetti particles
- Trophy icon with gradient
- Reward sound
- Sparkle animations

#### Toast
- Auto-dismiss: 3 seconds
- Bonus detection (XP >= 10 or coins >= 2)
- Gradient background for bonuses
- Confetti explosion on bonus

#### Confetti
- 30 particles, random colors
- Random size: 4-12px
- CSS animation: 1.5s with 720deg rotation
- Auto-cleanup: 2 seconds

#### DynamicBackground
- 3 animated gradient blobs (red gradients, 20-30s cycles)
- Vignette overlay (radial gradient)
- SVG noise texture (fractal noise)
- Respects `prefers-reduced-motion`

#### CollapsibleSection
- ChevronDown rotation on toggle
- Grid-based collapse animation
- Smooth 200ms transition

#### SortablePageSections
- localStorage persistence
- Edit mode: drag handles, close buttons, outline
- Add/remove sections modal
- Reset to default layout
- `@dnd-kit/sortable` integration

#### MissionCard
- Status: pending, active, completed
- Progress bar, habit count
- Global streak badge (Flame icon)
- Context-specific buttons
- Glow when active

---

## 11. Custom Hooks

### useServerDate (`src/hooks/use-server-date.ts`)
Prevents client-side date manipulation.
- Fetches from `/api/server-time`
- 5-minute cache (module-level)
- Deduplicates concurrent requests
- Returns: `{ serverDate, loading, refetch }`
- Standalone `fetchServerDate()` for non-hook usage

### useMealPlan (`src/hooks/useMealPlan.ts`)
Manages AI meal plan lifecycle.
- States: `loading`, `generating`, `adjusting`, `error`, `data`
- Methods: `generatePlan()`, `adjustPlan()`, `deletePlan()`, `refetch()`
- Tracks generation/adjustment counts and limits

### useMacrosSummary (`src/lib/hooks/use-macros-summary.ts`)
- GET `/api/meals/macros-summary`
- Returns: today's totals, by-meal-type, last 7 days
- Properties: caloriesKcal, proteinG, carbsG, fatG

### useMealPhotoEstimate (`src/lib/hooks/use-meal-photo-estimate.ts`)
- Input: `{ imageBase64, description?, plateSize }`
- POST to `/api/meals/estimate-photo`
- Returns estimated items with macros

### useMealTextEstimate (`src/lib/hooks/use-meal-text-estimate.ts`)
- Input: text description
- POST to `/api/meals/estimate-text`
- Returns estimated items with macros

### usePomodoroSound (`src/lib/hooks/use-pomodoro-sound.ts`)
- Web Audio API: 3 sequential beeps (880Hz, A5 note)
- Duration: 0.2s per beep, 0.3s spacing
- Exponential gain ramp (0.3 → 0.01)

### useRewardSound (`src/lib/hooks/use-reward-sound.ts`)
- Loads `/sounds/reward.m4a` lazily
- Volume: 50%
- Plays on demand (habit completion, level-up)

---

## 12. Context Providers & State Management

### PomodoroContext (`src/contexts/pomodoro-context.tsx`)

**State:**
```typescript
{
  phase: "work" | "shortBreak" | "longBreak",
  status: "idle" | "running" | "paused",
  timeRemaining: number,           // seconds
  currentCycle: number,
  completedPomodoros: number,
  settings: {
    workDuration: number,          // minutes (default 25)
    shortBreakDuration: number,    // minutes (default 5)
    longBreakDuration: number,     // minutes (default 15)
    cyclesBeforeLongBreak: number  // default 4
  },
  phaseDuration: number
}
```

**Methods:** `start()`, `pause()`, `resume()`, `reset()`, `skip()`, `updateSettings()`

**Persistence:**
- localStorage keys: `lifequest-pomodoro-settings`, `lifequest-pomodoro-count`, `lifequest-pomodoro-date`, `lifequest-pomodoro-timer-state`
- Server sync: `PUT /api/timer/pomodoro`
- Running timers restored on reload with elapsed time calculation
- Plays beeps on phase completion

### WorkTimerContext (`src/contexts/work-timer-context.tsx`)

**State:**
```typescript
{
  elapsed: number,     // seconds
  running: boolean,
  startedAt: number | null
}
```

**Methods:** `start()`, `pause()`, `reset()`

**Persistence:**
- localStorage key: `lifequest-work-timer-state`
- Server sync: `PUT /api/timer/work`
- Auto-resumes on reload

### Provider Composition (`src/components/providers/client-providers.tsx`)
```
PomodoroProvider → WorkTimerProvider → {children} + <FloatingPomodoroWidget />
```

---

## 13. Utility Functions

### cn() (`src/lib/utils.ts`)
```typescript
cn(...inputs: ClassValue[]) → string
```
Combines `clsx` + `tailwind-merge` for className merging.

### Date Utilities (`src/lib/utils.ts`)
```typescript
formatDate(date: Date) → string          // YYYY-MM-DD
getTodayString() → string                // YYYY-MM-DD (today)
getDaysInMonth(year, month) → number     // Days in given month
getWeekNumber(date: Date) → number       // Week position in month
```

### Server Date (`src/lib/server-date.ts`)
```typescript
getServerDate() → string      // YYYY-MM-DD (server time)
getServerNow() → Date         // Date object (server time)
getServerYesterday() → string // YYYY-MM-DD (yesterday, server time)
```
Used in all API routes to prevent client-side date manipulation.

### TDEE Calculator (`src/lib/tdee.ts`)
```typescript
calculateTDEE(weightKg, heightCm, age, objective, goalWeightKg?) → {
  dailyCalories: number,
  dailyProteinG: number,
  dailyCarbsG: number,
  dailyFatG: number
}
```
- Algorithm: Mifflin-St Jeor formula
- Activity multiplier: 1.55 (moderately active)
- Objectives: "emagrecer" (-500 deficit), "ganhar_massa" (+300 surplus), "manter"/"energia"/"equilibrar" (maintenance)
- Minimum: 1200 kcal

### Time Messages (`src/lib/time-messages.ts`)
Returns motivational Portuguese messages based on check-in/check-out timing:
- **Check-in early** (>60 min): "Madrugador!" praise
- **Check-in on-time** (≤15 min): Discipline praise
- **Check-in late** (15-120 min): Forgiveness messages
- **Check-in very late** (>120 min): Sleeping jokes
- Similar patterns for check-out

### User Session (`src/lib/get-user.ts`)
Retrieves authenticated user from NextAuth session.

### Database Client (`src/lib/db.ts`)
Prisma singleton (prevents connection exhaustion in dev).

---

## 14. Server-Side Logic

### Meal Photo Estimation (`src/server/meals/estimateFromPhoto.ts`)
- Uses OpenAI Vision API
- Input: base64 image + optional description + plate size
- Returns: items with estimated macros (calories, protein, carbs, fat)

### Meal Text Estimation (`src/server/meals/estimateFromText.ts`)
- Uses OpenAI text completion
- Input: plain text meal description
- Returns: same structure as photo estimation

### Meal Plan Generation (`src/server/mealPlan/generateMealPlan.ts`)
- Uses OpenAI to generate dietary plans
- Input: onboarding data (objective, meals/day, height, weight, age, restrictions)
- Calculates TDEE for calorie targets
- Output: structured JSON meal plan

### Estimate Normalization (`src/server/meals/normalizeEstimateResult.ts`)
- Normalizes OpenAI response format
- Ensures consistent item structure

---

## 15. Design System

### Theme: Cyberpunk Neon Red

**Dark mode only** — HTML always has `class="dark"`

### Color Palette (Tailwind)

| Token | Value | Usage |
|-------|-------|-------|
| primary-50 | #fef1f1 | Lightest tint |
| primary-100 | #fee0e0 | Light backgrounds |
| primary-200 | #ffc7c7 | Light accents |
| primary-300 | #ff9e9e | Hover states |
| primary-400 | #ff5252 | Active elements |
| **primary-500** | **#E02B2B** | **Main brand color** |
| primary-600 | #c41e1e | Button backgrounds |
| primary-700 | #a51a1a | Hover states (dark) |
| primary-800 | #881919 | Dark accents |
| primary-900 | #6e1616 | Very dark |
| primary-950 | #3c0808 | Darkest |

### CSS Custom Properties

```css
:root {
  --background: #0E0F12;              /* Page background */
  --foreground: #EDEDED;              /* Primary text */
  --glow-primary: rgba(224, 43, 43, 0.15);        /* Subtle glow */
  --glow-primary-intense: rgba(224, 43, 43, 0.3);  /* Medium glow */
  --glow-primary-max: rgba(224, 43, 43, 0.5);      /* Strong glow */
  --neon-red: rgba(255, 46, 46, 0.6);              /* Neon effect */
  --neon-red-soft: rgba(255, 46, 46, 0.2);         /* Soft neon */
}
```

### Key Colors

| Element | Color |
|---------|-------|
| Background | #0E0F12 |
| Card background | #111217 |
| Skeleton | #16171C |
| Primary text | #EDEDED |
| Secondary text | #8A8F98 |
| Accent | #FF2E2E |

### Glow Utilities (globals.css)

```css
.glow-sm  /* 6px + 12px glow */
.glow-md  /* 10px + 20px glow */
.glow-lg  /* 16px + 32px glow */
.glow-pulse          /* 2s infinite pulsing */
.glow-pulse-subtle   /* 3s gentle pulsing */
.neon-breathe        /* 3s drop-shadow breathing */
```

### Animations (globals.css)

| Animation | Duration | Purpose |
|-----------|----------|---------|
| `slide-in-from-top-2` | 300ms | Dropdown menus |
| `fade-in` | 300ms | General fade-in |
| `glow-pulse` | 2s infinite | Active state glow |
| `glow-pulse-subtle` | 3s infinite | Subtle glow |
| `neon-breathe` | 3s infinite | Neon drop-shadow |
| `slide-in-from-right` | 300ms | Pomodoro widget |
| `confetti` | 1.5s | Celebration particles |
| `spin-slow` | 3s | Loading spinner |

### Widget Responsive Sizing

Uses `data-widget-size` attribute to dynamically resize components:
- **xs** (<150px): Ultra compact — heavily reduced padding, spacing, fonts
- **sm** (150-220px): Compact — moderate reductions
- **md** (220-350px): Light reductions

Affects padding, margins, gaps, typography, icon sizes, border radius, buttons.

### Responsive Design
- **Mobile-first**: Default styles for mobile
- **Breakpoint**: `lg` (1024px) for desktop
- **Modals**: Bottom sheet (mobile) / centered (desktop)
- **Navigation**: Bottom nav (always), header (desktop)
- **Dashboard**: Single column (mobile) / 3-column grid (desktop)

### Modal Patterns
```
Backdrop: fixed inset-0 bg-black/50 backdrop-blur-sm
Mobile: flex items-end (bottom sheet)
Desktop: flex items-center (centered)
Click outside: closes modal (stopPropagation on content)
Mobile animation: slide-in-from-bottom
Desktop animation: zoom-in-95
```

### Touch Targets
- Minimum 48px height for mobile buttons
- Large circular buttons: w-14 h-14 for habit toggle
- Min-width 60px for bottom nav items

---

## 16. Type Definitions

### Core Types (`src/types/index.ts`)

```typescript
interface Habit {
  id: string; name: string; icon: string;
  monthlyGoal: number; createdAt: Date; updatedAt: Date;
}

interface HabitWithProgress extends Habit {
  completedThisMonth: number;
  streak: number;
  completedToday: boolean;
}

interface Day {
  id: string; date: string;
  checkInAt: Date | null; checkOutAt: Date | null;
  status: "pending" | "active" | "completed";
}

interface Completion {
  id: string; habitId: string; date: string; createdAt: Date;
}

interface UserStats {
  id: string; totalXp: number; totalCoins: number;
  globalStreak: number; level: number; title: string;
}

interface Settings {
  id: string; checkInTime: string;
  checkOutTime: string; waterGoalMl: number;
}

interface DayProgress { total: number; completed: number; percentage: number; }
interface MonthProgress { totalPossible: number; totalCompleted: number; percentage: number; }

interface Toast {
  id: string; message: string;
  type: "success" | "error" | "info" | "levelup";
  xp?: number; coins?: number; level?: number; title?: string;
}

interface Category {
  id: string; name: string; emoji: string; color: string; isDefault: boolean;
}

interface Transaction {
  id: string; type: "income" | "expense"; amount: number;
  date: string; note?: string; categoryId: string; category?: Category;
}

interface FinanceSummary {
  totalIncome: number; totalExpense: number; balance: number; todayExpense: number;
}

type MealType = "breakfast" | "lunch" | "dinner" | "snack";
type MealQuality = "healthy" | "ok" | "heavy";

interface Meal {
  id: string; date: string; type: MealType; quality: MealQuality;
  time?: string; note?: string; createdAt: Date;
}

interface MealSummary {
  mealsToday: number; healthyCount: number; okCount: number; heavyCount: number;
}

interface WaterIntake {
  id: string; date: string; milliliters: number; goalReached: boolean;
}

type TaskType = "normal" | "draggable" | "recurring";
type TaskPriority = "low" | "medium" | "high";

interface Task {
  id: string; title: string; date: string; type: TaskType;
  priority: TaskPriority; completed: boolean; completedAt?: Date;
  position?: number; time?: string;
}

interface TaskSummary {
  totalToday: number; completedToday: number; pendingToday: number;
}
```

### Meal Estimation Types (`src/types/meal-estimate.ts`)
```typescript
type PlateSize = "small" | "medium" | "large";

interface MealPhotoEstimateInput {
  imageBase64: string;
  description?: string;
  plateSize: PlateSize;
}

interface MealPhotoEstimateResult {
  items: MealItemEstimate[];
  // ... totals
}
```

### Meal Plan Types (`src/types/meal-plan.ts`)
```typescript
type MealPlanObjective = string;    // emagrecer, ganhar_massa, etc.
type MealPlanMealsPerDay = number;
type DietaryStyleOption = string;   // simples, rapida, barata, variada
type RestrictionOption = string;    // nenhuma, vegetariano, vegano, etc.

interface MealPlanOnboarding {
  objective, mealsPerDay, heightCm, weightKg, age,
  goalWeightKg, dietaryStyle, restrictions, notes
}

interface MealPlanJson { /* AI-generated structured plan */ }
interface MealPlanData { /* Full plan with TDEE data */ }
```

### NextAuth Types (`src/types/next-auth.d.ts`)
Augments NextAuth Session and JWT types to include `user.id`.

---

## 17. Constants & Configuration Values

### Reward System (`src/lib/constants.ts`)
```typescript
REWARDS = {
  HABIT_COMPLETE:         { xp: 5,  coins: 1 },
  ALL_HABITS_BONUS:       { xp: 10, coins: 2 },
  STREAK_BONUS_PER_DAY:   { xp: 2,  coins: 0 },
  TRANSACTION_REGISTER:   { xp: 2,  coins: 0 },
  MEAL_REGISTER:          { xp: 2,  coins: 0 },
  ALL_MEALS_BONUS:        { xp: 5,  coins: 1 },
  TASK_COMPLETE:          { xp: 3,  coins: 0 },
  WATER_GLASS:            { xp: 1,  coins: 0 },
  WATER_GOAL_REACHED:     { xp: 5,  coins: 1 },
}
```

### Water Tracking
```typescript
WATER_GOAL_ML = 2500         // Daily goal in ml
WATER_GOAL_LITERS = 2.5
WATER_QUICK_ADD = [250, 500, 750, 1000]  // Quick add options (ml)
```

### Levels
```typescript
LEVELS = [
  { level: 1, xpRequired: 0,    title: "Iniciante" },
  { level: 2, xpRequired: 50,   title: "Aprendiz" },
  { level: 3, xpRequired: 150,  title: "Praticante" },
  { level: 4, xpRequired: 300,  title: "Dedicado" },
  { level: 5, xpRequired: 500,  title: "Consistente" },
  { level: 6, xpRequired: 800,  title: "Disciplinado" },
  { level: 7, xpRequired: 1200, title: "Guerreiro" },
  { level: 8, xpRequired: 1700, title: "Veterano" },
  { level: 9, xpRequired: 2450, title: "Mestre" },
  { level: 10, xpRequired: 3450, title: "Lenda" },
]
XP_PER_LEVEL_AFTER_10 = 500
```

### Default Financial Categories
```typescript
DEFAULT_CATEGORIES = [
  { name: "Alimentação", emoji: "🍔", color: "orange" },
  { name: "Transporte",  emoji: "🚗", color: "blue" },
  { name: "Moradia",     emoji: "🏠", color: "amber" },
  { name: "Saúde",       emoji: "💊", color: "green" },
  { name: "Lazer",       emoji: "🎮", color: "purple" },
  { name: "Educação",    emoji: "📚", color: "cyan" },
  { name: "Compras",     emoji: "🛒", color: "pink" },
  { name: "Outros",      emoji: "📦", color: "zinc" },
]
```

### Meal Types & Qualities
```typescript
MEAL_TYPES = [
  { type: "breakfast", label: "Café da Manhã", emoji: "☕" },
  { type: "lunch",     label: "Almoço",        emoji: "🍽️" },
  { type: "dinner",    label: "Jantar",         emoji: "🌙" },
  { type: "snack",     label: "Lanche",         emoji: "🍎" },
]

MEAL_QUALITIES = [
  { quality: "healthy", label: "Saudável", emoji: "🟢", color: "green" },
  { quality: "ok",      label: "OK",       emoji: "🟡", color: "yellow" },
  { quality: "heavy",   label: "Pesado",   emoji: "🔴", color: "red" },
]
```

### Task Priorities
```typescript
TASK_PRIORITIES = [
  { priority: "low",    label: "Baixa", color: "green" },
  { priority: "medium", label: "Média", color: "yellow" },
  { priority: "high",   label: "Alta",  color: "red" },
]
```

### Settings Defaults
```typescript
DEFAULT_SETTINGS = {
  checkInTime: "06:00",
  checkOutTime: "22:00",
}
```

### Locale
```typescript
MONTHS = ["Janeiro", "Fevereiro", ..., "Dezembro"]
DAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]
```

---

## 18. Build & Deployment

### Build
```bash
sudo PATH=/root/.nvm/versions/node/v22.19.0/bin:$PATH \
  /root/.nvm/versions/node/v22.19.0/bin/node \
  /root/.nvm/versions/node/v22.19.0/bin/npm run build
```

### Start (Production)
```bash
sudo bash -c 'export PATH=/root/.nvm/versions/node/v22.19.0/bin:$PATH && \
  cd /home/ubuntu/lifequest-planner && nohup npm start > /dev/null 2>&1 &'
```

### Infrastructure
- **Server port**: 3000
- **Domain**: naturaltadala.online
- **Nginx**: Reverse proxy at `/etc/nginx/sites-enabled/naturaltadala.online`
- **Node.js**: v22.19.0 (via nvm at `/root/.nvm/`)
- **Database**: PostgreSQL on Supabase

### Important Notes
- NEVER start on port 3020 (that's the Desenrola project)
- Always verify which process is on which port: `sudo pwdx <PID>`
- Always verify nginx config matches the correct port

---

## 19. Architectural Patterns

### Server-Side Date Enforcement
All API routes use `getServerDate()` instead of client-provided dates. This prevents users from manipulating their local clock to cheat the gamification system.

### Aggregated Dashboard Endpoint
`GET /api/dashboard` combines ~10 separate queries into 1 parallel request using `Promise.all()`, reducing network overhead for the main page.

### Upsert Pattern
Used for UserStats, Settings, timer states to handle race conditions and first-creation scenarios.

### Authorization Pattern
Every API route:
1. Verifies session via `auth()`
2. Extracts `session.user.id`
3. Filters all DB queries by `userId`

### Toggle Pattern (Completions)
Instead of separate "complete" and "uncomplete" endpoints, a single toggle:
- Exists → delete + remove XP/coins
- Doesn't exist → create + award XP/coins + check level-up

### Persistence Dual-Layer (Timers)
Both Pomodoro and Work Timer use:
1. `localStorage` for instant client-side state
2. Server `PUT` endpoint for cross-device persistence
3. On load: try server first → fallback to localStorage

### Widget Responsive System
Dashboard widgets use `data-widget-size` attribute (measured via ResizeObserver) to dynamically adjust all internal spacing, typography, and sizing through CSS attribute selectors.

### Component Modal Pattern
- Mobile: bottom sheet (`items-end`, slide-in-from-bottom)
- Desktop: centered (`items-center`, zoom-in)
- Backdrop: `bg-black/50 backdrop-blur-sm`
- Click-outside-to-close via `stopPropagation`

### Data Flow: Habit Completion
```
Client: POST /completions/toggle { habitId }
  → Route: Verify auth, get server date
  → DB: Check existing completion (unique: habitId + date + userId)
  → If exists: Delete + remove XP/coins from UserStats
  → If not: Create + award XP/coins + check level-up
  → Update UserStats (upsert)
  → Return: { completed, xp, coins, leveledUp, newLevel?, newTitle? }
```

### Key Security Measures
- Passwords: bcryptjs (12 salt rounds)
- Sessions: JWT with NEXTAUTH_SECRET
- Server dates: Prevents clock manipulation
- Authorization: Every route checks userId ownership
- Middleware: Redirects unauthenticated users
- Validation: Zod schemas for registration

---

## 20. Key Files Quick Reference

| Purpose | File Path |
|---------|-----------|
| Root layout | `src/app/layout.tsx` |
| Main today page | `src/app/today-client.tsx` (898 lines) |
| Dashboard grid | `src/components/dashboard/dashboard-grid.tsx` (534 lines) |
| Auth config | `src/lib/auth.ts` |
| Prisma schema | `prisma/schema.prisma` |
| Middleware | `middleware.ts` |
| Constants | `src/lib/constants.ts` |
| Levels | `src/lib/levels.ts` |
| Utilities | `src/lib/utils.ts` |
| Server date | `src/lib/server-date.ts` |
| TDEE calc | `src/lib/tdee.ts` |
| Core types | `src/types/index.ts` |
| Tailwind config | `tailwind.config.ts` |
| Global CSS | `src/app/globals.css` |
| Pomodoro context | `src/contexts/pomodoro-context.tsx` |
| Work timer context | `src/contexts/work-timer-context.tsx` |
| Client providers | `src/components/providers/client-providers.tsx` |
| AI photo estimate | `src/server/meals/estimateFromPhoto.ts` |
| AI text estimate | `src/server/meals/estimateFromText.ts` |
| AI meal plan | `src/server/mealPlan/generateMealPlan.ts` |
| Auth validation | `src/lib/validations/auth.ts` |
| Registration action | `src/app/actions/auth.ts` |
| Prisma client | `src/lib/db.ts` |
| Widget types | `src/components/dashboard/widget-types.ts` |

---

## Project Statistics

| Metric | Value |
|--------|-------|
| Total source files | ~145 TS/TSX |
| Component files | 62 |
| API route files | 38+ |
| Pages | 12 |
| Database models | 14 |
| Custom hooks | 7 |
| Context providers | 2 |
| Largest component | today-client.tsx (898 lines) |
| Second largest | dashboard-grid.tsx (534 lines) |

---

*This document provides a complete technical reference for the LifeQuest Planner codebase. All file paths are relative to `/home/ubuntu/lifequest-planner/` unless otherwise noted.*
