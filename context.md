# Lumeon — Project Context

> Comprehensive technical reference for the Lumeon codebase.
> Last updated: February 12, 2026.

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

**Lumeon** is a gamified life management platform that combines habit tracking, task management, financial control (manual + Open Finance via Pluggy), meal planning with AI, water intake tracking, reminders, and productivity timers into a unified experience with XP, coins, levels, and streaks.

- **Name**: lumeon
- **Version**: 1.0.0
- **Description**: "Gamifique sua vida, evolua todos os dias"
- **License**: MIT
- **Language**: Portuguese (pt-BR) UI, English code
- **Domain**: lumeonapp.com
- **Port**: 3000

### Core Modules

| Module | Description |
|--------|-------------|
| **Habits** | Daily habits with monthly goals, daily frequency, categories (general/medicine), streaks |
| **Day System** | Check-in/check-out flow with daily status (pending/active/completed) |
| **Tasks** | Priority-based task management with drag-and-drop reordering |
| **Finance (Manual)** | Income/expense tracking with categories, charts, summaries |
| **Finance (Open Finance)** | Bank connections via Pluggy SDK — automatic transactions, credit cards, loans |
| **AI Financial Analysis** | GPT-powered spending insights with caching |
| **Meals** | Meal logging with AI estimation (photo, text, barcode) |
| **Meal Plans** | AI-generated dietary plans with TDEE calculation |
| **Water** | Daily water intake tracking with configurable goals |
| **Reminders** | Financial reminders with due dates, amounts, resolution tracking |
| **Timers** | Pomodoro timer + work stopwatch with server persistence |
| **Gamification** | XP, coins, 10+ levels, streaks, level-up celebrations |
| **Dashboard** | Customizable widget grid with drag-and-drop layout |
| **Admin** | Admin panel with user stats (email-based access) |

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
| OpenAI | 6.18.0 | Meal estimation (photo/text/barcode), meal plan generation, financial analysis, transaction classification |

### Open Finance
| Technology | Version | Purpose |
|------------|---------|---------|
| pluggy-sdk | 0.83.0 | Pluggy API client (bank connections) |
| react-pluggy-connect | 2.12.0 | Pluggy Connect widget for React |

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
| html5-qrcode | 2.3.8 | Barcode scanning for meal estimation |

---

## 3. Directory Structure

```
lumeon/
├── prisma/
│   ├── schema.prisma              # Database schema (20 models + 1 enum)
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
│   │   ├── today-client.tsx       # Main today page (largest file)
│   │   ├── loading.tsx            # Root loading state
│   │   ├── globals.css            # Global styles, CSS vars, animations
│   │   │
│   │   ├── actions/
│   │   │   └── auth.ts            # Server action: user registration
│   │   │
│   │   ├── api/                   # 55 API route handlers
│   │   │   ├── auth/[...nextauth]/route.ts
│   │   │   ├── dashboard/         # Aggregated dashboard data
│   │   │   ├── habits/            # CRUD + streak
│   │   │   ├── completions/       # Toggle + list
│   │   │   ├── day/               # Check-in/out + undo
│   │   │   ├── tasks/             # CRUD + reorder + summary
│   │   │   ├── meals/             # CRUD + AI estimation (photo/text/barcode) + plans + analytics
│   │   │   ├── water/             # Track intake
│   │   │   ├── transactions/      # CRUD
│   │   │   ├── categories/        # Financial categories
│   │   │   ├── finance/           # Summary + chart data + AI analysis + credit cards
│   │   │   ├── pluggy/            # Open Finance (11 routes)
│   │   │   ├── reminders/         # CRUD
│   │   │   ├── timer/             # Pomodoro + work timer
│   │   │   ├── stats/             # User stats
│   │   │   ├── settings/          # User settings
│   │   │   ├── admin/             # Admin stats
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
│   │   ├── settings/page.tsx      # User preferences
│   │   └── admin/page.tsx         # Admin panel
│   │
│   ├── components/                # 79 component files
│   │   ├── auth/                  # Login/register forms (2)
│   │   ├── dashboard/             # Widget grid, insight cards (6)
│   │   ├── habits/                # Habit cards, forms, management (5)
│   │   ├── tasks/                 # Task cards, forms, week view (5)
│   │   ├── meals/                 # Meal forms, AI estimation, water, macros (12)
│   │   ├── finance/               # Transactions, charts, Pluggy, Open Finance (19)
│   │   ├── reminders/             # Reminder cards, forms, modals (3)
│   │   ├── layout/                # Header, bottom navigation, app shell (3)
│   │   ├── profile/               # Avatar, profile menu/dropdown (3)
│   │   ├── tools/                 # Pomodoro, work timer, floating widget (3)
│   │   ├── ui/                    # Reusable: button, card, input, badge, etc. (20)
│   │   ├── providers/             # Client-side context wrappers (1)
│   │   └── landing/               # Welcome page components
│   │
│   ├── contexts/                  # React Context providers
│   │   ├── pomodoro-context.tsx   # Pomodoro timer state
│   │   ├── work-timer-context.tsx # Work timer state
│   │   └── tab-context.tsx        # Tab navigation state
│   │
│   ├── hooks/                     # Custom React hooks
│   │   ├── use-server-date.ts     # Server date with cache
│   │   ├── useMealPlan.ts         # Meal plan CRUD operations
│   │   └── use-count-up.ts        # Animated count-up numbers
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
│   │   ├── actions.ts             # Shared server actions
│   │   ├── admin.ts               # Admin email whitelist helper
│   │   ├── last-seen.ts           # User last-seen tracking
│   │   ├── ai-classify.ts         # AI transaction classification
│   │   ├── ai-financial-analysis.ts # AI financial analysis with caching
│   │   ├── ai-usage.ts            # AI token/cost tracking
│   │   ├── pluggy.ts              # Pluggy SDK client
│   │   ├── pluggy-sync.ts         # Pluggy data sync logic
│   │   ├── pluggy-categories.ts   # Pluggy category mapping
│   │   ├── pluggy-filter.ts       # Pluggy transaction filters
│   │   ├── category-groups.ts     # Financial category grouping
│   │   ├── hooks/                 # Library-level hooks
│   │   │   ├── use-macros-summary.ts
│   │   │   ├── use-meal-photo-estimate.ts
│   │   │   ├── use-meal-text-estimate.ts
│   │   │   ├── use-meal-barcode-estimate.ts
│   │   │   ├── use-pomodoro-sound.ts
│   │   │   └── use-reward-sound.ts
│   │   └── validations/
│   │       └── auth.ts            # Zod schemas (login, register)
│   │
│   ├── server/                    # Server-only logic
│   │   ├── meals/
│   │   │   ├── estimateFromPhoto.ts    # OpenAI Vision API
│   │   │   ├── estimateFromText.ts     # OpenAI text completion
│   │   │   ├── estimateFromBarcode.ts  # Barcode → AI estimation
│   │   │   └── normalizeEstimateResult.ts
│   │   └── mealPlan/
│   │       └── generateMealPlan.ts     # AI meal plan generation
│   │
│   └── types/                     # TypeScript definitions
│       ├── index.ts               # Core types (Habit, Day, Task, Pluggy, Reminder, etc.)
│       ├── next-auth.d.ts         # NextAuth type augmentation
│       ├── meal-estimate.ts       # Meal estimation types
│       └── meal-plan.ts           # Meal plan types
│
├── middleware.ts                   # Route auth, redirects, admin protection
├── package.json
├── tsconfig.json                   # Path alias: @/* → ./src/*
├── tailwind.config.ts              # Cyberpunk Controlled violet theme
├── next.config.ts                  # Strict mode, ignore build errors
├── postcss.config.mjs
└── .env                            # DATABASE_URL, NEXTAUTH_*, OPENAI_*, PLUGGY_*
```

---

## 4. Environment & Configuration

### Environment Variables (.env)
```
DATABASE_URL=postgresql://...       # Supabase PostgreSQL connection
NEXTAUTH_SECRET=...                 # JWT signing key
NEXTAUTH_URL=https://lumeonapp.com
OPENAI_API_KEY=...                  # For meal estimation, plan generation, financial analysis
PLUGGY_CLIENT_ID=...                # Pluggy Open Finance
PLUGGY_CLIENT_SECRET=...            # Pluggy Open Finance
ADMIN_EMAILS=...                    # Comma-separated admin emails (optional)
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
**Models**: 20 total + 1 enum

### Core Models

#### User
```prisma
model User {
  id          String   @id @default(cuid())
  name        String?
  email       String   @unique
  password    String                        # bcryptjs hashed
  lastSeenAt  DateTime?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  # Relations: habits, completions, days, stats, settings, transactions,
  #            categories, meals, tasks, waterIntakes, mealPlan, reminders,
  #            workTimerState, pomodoroState, pluggyItems, merchantCategories,
  #            aiUsageLogs, aiFinancialAnalysis
}
```

#### Habit
```prisma
model Habit {
  id             String @id @default(cuid())
  name           String
  icon           String @default("🎯")       # Emoji icon
  monthlyGoal    Int    @default(30)          # Target days per month
  dailyFrequency Int    @default(1)           # Times per day (1 = binary)
  category       String @default("general")   # "general" | "medicine"
  time           String?                      # HH:MM preferred time
  userId         String
  completions    Completion[]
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
  count   Int    @default(1)                 # Times completed this day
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
  id                  String  @id @default(cuid())
  checkInTime         String  @default("06:00")
  checkOutTime        String  @default("22:00")
  waterGoalMl         Int     @default(2500)
  dashboardLayout     Json?                      # Widget layout (V3)
  mealPlanDismissed   Boolean @default(false)
  macrosDismissed     Boolean @default(false)
  macroGoals          Json?                      # { calories, protein, carbs, fat }
  openFinanceEnabled  Boolean @default(false)
  userId              String  @unique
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
  id                String @id @default(cuid())
  type              String                   # "income" | "expense"
  amount            Float
  date              String                   # YYYY-MM-DD
  note              String?
  userId            String
  categoryId        String
  pluggyTransaction PluggyTransaction?       # Link to Open Finance
  @@index([userId, date])
  @@index([userId, categoryId])
}
```

### Open Finance Models (Pluggy)

#### PluggyItem
```prisma
model PluggyItem {
  id              String @id @default(cuid())
  pluggyItemId    String @unique
  connectorName   String?
  connectorId     Int?
  status          String @default("CONNECTING") # CONNECTING | CONNECTED | UPDATING | ERROR | DISCONNECTED
  lastSyncAt      DateTime?
  errorMessage    String?
  userId          String
  accounts        PluggyAccount[]
  loans           PluggyLoan[]
  @@index([userId])
}
```

#### PluggyAccount
```prisma
model PluggyAccount {
  id                   String  @id @default(cuid())
  pluggyAccountId      String  @unique
  type                 String                  # BANK | CREDIT
  subtype              String?                 # SAVINGS_ACCOUNT | CHECKING_ACCOUNT | CREDIT_CARD
  name                 String
  balance              Float   @default(0)
  currencyCode         String  @default("BRL")
  creditLimit          Float?
  availableCreditLimit Float?
  minimumPayment       Float?
  balanceDueDate       String?                 # YYYY-MM-DD
  balanceCloseDate     String?                 # YYYY-MM-DD
  billDueDay           Int?                    # 1-31 (manual)
  billClosingDay       Int?                    # 1-31 (manual)
  pluggyItemId         String
  transactions         PluggyTransaction[]
}
```

#### PluggyTransaction
```prisma
model PluggyTransaction {
  id                  String @id @default(cuid())
  pluggyTransactionId String @unique
  description         String
  descriptionRaw      String?
  amount              Float
  date                String                   # YYYY-MM-DD
  type                String                   # DEBIT | CREDIT
  status              String @default("POSTED") # PENDING | POSTED
  category            String?
  paymentMethod       String?
  aiCategory          String?                  # AI-classified sub-category
  aiEmoji             String?                  # AI-assigned emoji
  aiMerchant          String?                  # AI-detected merchant name
  pluggyAccountId     String
  transactionId       String? @unique          # Link to manual Transaction
}
```

#### PluggyLoan
```prisma
model PluggyLoan {
  id                    String @id @default(cuid())
  pluggyLoanId          String @unique
  productName           String
  type                  String?
  contractAmount        Float?
  outstandingBalance    Float?
  monthlyPayment        Float?
  CET                   Float?                 # Custo Efetivo Total (annual %)
  totalInstallments     Int?
  paidInstallments      Int?
  dueInstallments       Int?
  pluggyItemId          String
}
```

#### MerchantCategory
```prisma
model MerchantCategory {
  id            String @id @default(cuid())
  merchantKey   String                         # Normalized pattern (e.g., "CLAUDE.AI")
  merchantName  String                         # Readable name
  aiCategory    String                         # Sub-category
  aiEmoji       String
  macroGroup    String                         # Macro group ID
  userId        String
  @@unique([userId, merchantKey])
}
```

#### PluggyWebhookLog
```prisma
model PluggyWebhookLog {
  id        String @id @default(cuid())
  eventId   String
  event     String
  itemId    String?
  payload   Json
  status    String @default("received")        # received | processed | error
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
  objective       String
  mealsPerDay     Int
  heightCm        Int?
  weightKg        Float?
  age             Int?
  goalWeightKg    Float?
  deadlineWeeks   Int?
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

### Task & Reminder Models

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

#### Reminder
```prisma
model Reminder {
  id         String    @id @default(cuid())
  title      String
  note       String?
  amount     Float?
  dueDate    String?
  resolved   Boolean   @default(false)
  resolvedAt DateTime?
  deletedAt  DateTime?                       # Soft delete
  userId     String
  @@index([userId])
  @@index([userId, resolved])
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

### AI Tracking

#### AiUsageLog
```prisma
enum AiUsageType {
  meal_plan_generate | meal_plan_adjust | meal_estimate_text |
  meal_estimate_photo | transaction_classify | financial_analysis
}

model AiUsageLog {
  id           String      @id @default(cuid())
  userId       String
  type         AiUsageType
  inputTokens  Int         @default(0)
  outputTokens Int         @default(0)
  costCents    Float       @default(0)
  metadata     Json?
}
```

#### AiFinancialAnalysis
```prisma
model AiFinancialAnalysis {
  id           String   @id @default(cuid())
  userId       String   @unique
  analysisJson Json
  dataHash     String
  expiresAt    DateTime                      # Cache expiration
}
```

---

## 6. Authentication & Middleware

### NextAuth Configuration (`src/lib/auth.ts`)
- **Strategy**: JWT (not database sessions)
- **Provider**: Credentials (email + password)
- **Password**: bcryptjs hash comparison (12 salt rounds)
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
- **Public routes**: `/welcome`, `/login`, `/cadastro`, `/api/auth/*`, `/api/pluggy/webhook`
- **Logged-in users** on `/login` or `/cadastro` → redirect to `/`
- **Unauthenticated users** on protected routes → redirect to `/welcome`
- **Admin protection**: `/admin` and `/api/admin/*` → only ADMIN_EMAILS
- **Matcher**: Excludes `_next/static`, `_next/image`, `favicon.ico`, static files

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
| Resolve a reminder | 3 | 0 |

### Level Functions (`src/lib/levels.ts`)
- `calculateLevel(totalXp)` → `{ level, title }`
- `getLevelInfo(totalXp)` → detailed progress info with percentage
- `checkLevelUp(previousXp, newXp)` → detects level change
- `formatXp(xp)` → human-readable (e.g., "1.5k")

### Level-Up Celebration
- `LevelUpModal` component with confetti animation (50 particles)
- Reward sound (`/sounds/reward.m4a`)
- Trophy icon with gradient background

---

## 8. API Routes Reference

All routes require authentication unless marked (public). All use server-side dates via `getServerDate()`.

### Habits (6 routes)

| Method | Route | Purpose | Response |
|--------|-------|---------|----------|
| GET | `/api/habits` | List all habits | `Habit[]` |
| POST | `/api/habits` | Create habit | `Habit` |
| GET | `/api/habits/[id]` | Get single habit | `Habit` |
| PUT | `/api/habits/[id]` | Update habit | `Habit` |
| DELETE | `/api/habits/[id]` | Delete habit | `{ success: true }` |
| GET | `/api/habits/[id]/streak` | Get habit streak | `{ streak: number }` |

### Completions (2 routes)

| Method | Route | Purpose | Response |
|--------|-------|---------|----------|
| GET | `/api/completions` | Get completions | `Completion[]` (query: ?date or ?year&month) |
| POST | `/api/completions/toggle` | Toggle completion | `{ completed, xp, coins, leveledUp }` |

### Day Management (5 routes)

| Method | Route | Purpose | Response |
|--------|-------|---------|----------|
| GET | `/api/day` | Get today's day | `Day \| null` |
| POST | `/api/day/check-in` | Start day | `Day + timeMessage` |
| POST | `/api/day/check-out` | End day | `Day + streak + bonus info` |
| POST | `/api/day/undo-checkin` | Cancel check-in | `Day` |
| POST | `/api/day/undo-checkout` | Cancel check-out | `Day` |

### Tasks (5 routes)

| Method | Route | Purpose | Response |
|--------|-------|---------|----------|
| GET | `/api/tasks` | List tasks | `Task[]` (query: ?week or default today) |
| POST | `/api/tasks` | Create task | `Task` |
| PUT | `/api/tasks/[id]` | Update task | `{ task, xp, coins }` |
| DELETE | `/api/tasks/[id]` | Delete task | `{ success: true }` |
| POST | `/api/tasks/reorder` | Reorder task | `{ success: true }` |
| GET | `/api/tasks/summary` | Today's stats | `{ totalToday, completedToday, pendingToday }` |

### Meals (11 routes)

| Method | Route | Purpose | Response |
|--------|-------|---------|----------|
| GET | `/api/meals` | List today's meals | `Meal[]` (with items) |
| POST | `/api/meals` | Log meal | `{ meal, xp, coins }` |
| PUT | `/api/meals/[id]` | Update meal | `Meal` |
| DELETE | `/api/meals/[id]` | Delete meal | `{ success: true }` |
| GET | `/api/meals/summary` | Meal counts today | `{ mealsToday, healthyCount, okCount, heavyCount }` |
| GET | `/api/meals/macros-summary` | Macro totals | `{ todayTotals, byMealTypeToday, last7Days }` |
| POST | `/api/meals/estimate-text` | AI text estimation | Items with macros |
| POST | `/api/meals/estimate-photo` | AI photo estimation | Items with macros |
| POST | `/api/meals/estimate-barcode` | Barcode → AI estimation | Items with macros |
| GET | `/api/meals/analytics` | Meal analytics | `{ chartData, typeBreakdown, qualityBreakdown, streak }` |

### Meal Plans (3 routes)

| Method | Route | Purpose | Limits |
|--------|-------|---------|--------|
| GET | `/api/meals/plan` | Get user's plan | — |
| DELETE | `/api/meals/plan` | Delete plan | — |
| POST | `/api/meals/plan/generate` | Generate new plan | Max 3 generations |
| POST | `/api/meals/plan/adjust` | Adjust existing plan | Max 3 adjustments |

### Water (1 route, 3 methods)

| Method | Route | Purpose | Response |
|--------|-------|---------|----------|
| GET | `/api/water` | Get today's water | `{ milliliters, goalReached, date }` |
| POST | `/api/water` | Add water | `{ waterIntake, xp, coins, stats, leveledUp? }` |
| DELETE | `/api/water` | Remove water | `{ milliliters, goalReached }` |

### Finance — Manual (10 routes)

| Method | Route | Purpose | Response |
|--------|-------|---------|----------|
| GET | `/api/categories` | Get categories | `Category[]` |
| GET | `/api/transactions` | List transactions | `Transaction[]` (query: ?date or ?month) |
| POST | `/api/transactions` | Create transaction | `{ transaction, xp, coins }` |
| PUT | `/api/transactions/[id]` | Update transaction | `Transaction` |
| DELETE | `/api/transactions/[id]` | Delete transaction | `{ success: true }` |
| GET | `/api/finance/summary` | Financial summary | `{ totalIncome, totalExpense, periodBalance, currentBalance, todayExpense, bankBalance }` |
| GET | `/api/finance/chart-data` | Chart data | `{ chartData, categoryBreakdown }` (query: ?period) |
| GET | `/api/finance/category-transactions` | Transactions by category | `Transaction[]` |
| GET | `/api/finance/type-transactions` | Transactions by type | `Transaction[]` |
| POST | `/api/finance/ai-analysis` | AI financial analysis | Cached analysis JSON |
| GET | `/api/finance/credit-cards` | Credit card summaries | Credit card data |

### Finance — Open Finance / Pluggy (11 routes)

| Method | Route | Purpose |
|--------|-------|---------|
| GET | `/api/pluggy/connect-token` | Get Pluggy Connect widget token |
| POST | `/api/pluggy/webhook` | Receive Pluggy webhooks **(public)** |
| GET | `/api/pluggy/items` | List bank connections |
| GET | `/api/pluggy/items/[itemId]` | Get single connection |
| DELETE | `/api/pluggy/items/[itemId]` | Remove connection |
| POST | `/api/pluggy/items/[itemId]/sync` | Force sync connection |
| GET | `/api/pluggy/transactions` | List bank transactions |
| GET | `/api/pluggy/accounts` | List bank accounts |
| GET | `/api/pluggy/loans` | List loans |
| POST | `/api/pluggy/classify` | AI-classify transactions |
| GET | `/api/pluggy/finance-summary` | Open Finance summary |

### Reminders (2 routes)

| Method | Route | Purpose |
|--------|-------|---------|
| GET | `/api/reminders` | List reminders |
| POST | `/api/reminders` | Create reminder |
| PUT | `/api/reminders/[id]` | Update/resolve reminder |
| DELETE | `/api/reminders/[id]` | Soft delete reminder |

### Timers (2 routes)

| Method | Route | Purpose |
|--------|-------|---------|
| GET | `/api/timer/pomodoro` | Get pomodoro state |
| PUT | `/api/timer/pomodoro` | Update pomodoro state |
| GET | `/api/timer/work` | Get work timer state |
| PUT | `/api/timer/work` | Update work timer state |

### User, Stats & Admin (5 routes)

| Method | Route | Purpose | Auth |
|--------|-------|---------|------|
| GET | `/api/stats` | User stats | Yes |
| GET | `/api/settings` | User settings | Yes |
| PUT | `/api/settings` | Update settings | Yes |
| GET | `/api/dashboard` | Aggregated dashboard data | Yes |
| GET | `/api/admin/stats` | Admin statistics | Admin only |
| GET | `/api/server-time` | Server time | **Public** |

---

## 9. Pages & Routing

| Path | File | Auth | Description |
|------|------|------|-------------|
| `/` | `app/page.tsx` + `today-client.tsx` | Yes | Main dashboard: habits, tasks, finance, meals, water, reminders |
| `/welcome` | `app/welcome/page.tsx` | No | Landing page with features overview |
| `/login` | `app/login/page.tsx` | No | Login form (email + password) |
| `/cadastro` | `app/cadastro/page.tsx` | No | Registration form with password validation |
| `/month` | `app/month/page.tsx` | Yes | Monthly habit calendar with SVG area chart |
| `/finance` | `app/finance/page.tsx` | Yes | Finance dashboard with charts + Open Finance |
| `/meals` | `app/meals/page.tsx` | Yes | Meal tracking, AI estimation, water |
| `/analytics` | `app/analytics/page.tsx` | Yes | Statistics and insights |
| `/tools` | `app/tools/page.tsx` | Yes | Pomodoro timer + work stopwatch |
| `/profile` | `app/profile/page.tsx` | Yes | User profile with stats and avatar |
| `/settings` | `app/settings/page.tsx` | Yes | Check-in/out times, water goal, macro goals, Open Finance toggle |
| `/admin` | `app/admin/page.tsx` | Admin | Admin panel with user/system stats |

### Root Layout (`app/layout.tsx`)
Wraps all pages with:
- `DynamicBackground` (animated gradient blobs)
- `ClientProviders` (Pomodoro + WorkTimer contexts)
- `BottomNav` (fixed bottom navigation)
- HTML has `class="dark"` always (dark mode only)
- Font: Inter via `next/font/google`

### Bottom Navigation Items
- Home (`/`) — Home icon
- Month (`/month`) — Calendar icon
- Finances (`/finance`) — DollarSign icon
- Meals (`/meals`) — UtensilsCrossed icon
- Analytics (`/analytics`) — BarChart3 icon
- Tools (`/tools`) — Wrench icon

---

## 10. Components Reference

### Auth Components (`components/auth/`) — 2 files

#### LoginForm
- Email + password inputs with show/hide toggle
- "Registered" success message from signup redirect
- Uses `signIn` from NextAuth

#### RegisterForm
- Name, email, password, confirm password
- Real-time password strength indicators (min 8 chars, 1 uppercase, 1 number)

### Dashboard Components (`components/dashboard/`) — 6 files

#### DashboardGrid
- Multi-container drag-and-drop layout (3 columns on desktop)
- `@dnd-kit/core` with custom collision detection
- Auto-saves layout to `localStorage` and server
- Edit mode with drag handles, close buttons, add widgets modal

#### StatsInsightCard
- Level, title, total XP, total coins with gradient background

#### HabitsInsightCard
- Completed/total, progress bar, current/best streak

#### AddWidgetsModal
- Column selector, hidden widgets list, add button

#### SortableWidgetCard
- `@dnd-kit/sortable` integration with edit mode

### Habit Components (`components/habits/`) — 5 files

#### HabitCard
- Icon emoji, name, progress count
- Flame badge for active streaks
- Large circular toggle button (w-14 h-14)
- Undo strip when completed
- Glow on active: `shadow-[0_0_12px_var(--glow-primary)]`

#### HabitList — Maps HabitCard components
#### HabitForm — Bottom sheet (mobile) / centered modal (desktop), 12 emoji options
#### HabitManagementModal — Full CRUD, inline editing, deletion confirmation
#### WeeklyPulseBanner — Weekly habit pulse summary

#### MedicineChecklistCard (`components/meals/`)
- Medicine-category habit checklist with time display

### Task Components (`components/tasks/`) — 5 files

#### TaskCard
- Left border color-coded by priority (low=green, medium=yellow, high=red)
- Drag handle, checkbox, title, time
- Completed: opacity-60 + strikethrough

#### TaskCardHabitStyle — Alternative task card with habit-style layout
#### TaskForm — Title, priority selector, time input, bottom sheet animation
#### TaskQuickCard — Today's completed/total count with progress bar
#### WeekView — 7-day responsive grid (1 col mobile → 7 cols desktop)

### Meal Components (`components/meals/`) — 12 files

#### MealForm — Meal type selector, quality, macros input
#### MealPhotoEstimateModal — Camera/image upload + AI estimation via OpenAI Vision
#### MealBarcodeEstimateModal — Barcode scanner (html5-qrcode) + AI estimation
#### MealPlanCard — Displays AI-generated weekly meal plan
#### MealPlanWizardModal — Multi-step wizard for plan generation
#### MealPlanAdjustModal — Text-based plan modification
#### MacrosSummaryCard — Macro breakdown with progress bars
#### MacrosQuickCard — Compact macro overview for dashboard
#### MealQuickCard — Meals today (X/4) with quality categories
#### TodayMealsList — Timeline view of today's meals
#### WaterCard — Daily intake tracker with goal visualization
#### WaterQuickModal — Quick water intake options (250ml, 500ml, 750ml, 1L)

### Finance Components (`components/finance/`) — 19 files

#### FinanceDashboardCard — Balance, mini chart, income/expense indicators
#### FinanceQuickCard — Month balance, income/expense boxes
#### FinanceMiniChart — SVG mini area chart (7 days)
#### TransactionForm — Type, amount, category, note
#### TransactionList — Transaction history
#### TransactionManagementModal — Full transaction management
#### BalanceLineChart — Multi-period balance chart
#### CategoryDonutChart — Category breakdown donut
#### IncomeExpenseBarChart — Income vs expense bars
#### CategoryTransactionsModal — Drill-down by category
#### IncomeExpenseDetailModal — Drill-down by type
#### AiAnalysisModal — AI financial analysis display
#### BankConnectionCard — Pluggy bank connection card
#### PluggyConnectModal — Pluggy Connect widget wrapper
#### PluggyTransactionsList — Open Finance transactions
#### PluggyFinanceSummaryCard — Open Finance summary
#### CreditCardSummaryCard — Credit card details (limit, balance, due dates)
#### LoanSummaryCard — Loan details (CET, installments, balance)
#### OpenFinanceSection — Open Finance tab container

### Reminder Components (`components/reminders/`) — 3 files

#### ReminderCard — Title, amount, due date, resolve button
#### ReminderForm — Title, note, amount, due date inputs
#### ReminderDetailModal — Full reminder details

### Layout Components (`components/layout/`) — 3 files

#### Header
- **Desktop**: Logo "Lumeon" left, UserProfileMenu right
- **Mobile (2 rows)**: Level badge, streak, XP, coins, settings + title, XP progress bar

#### BottomNav — 6 navigation items, sticky bottom (z-40)
#### AppShell — Layout wrapper with responsive padding

### Profile Components (`components/profile/`) — 3 files

#### UserAvatar
- Initials from name, SVG progress ring
- Ring color by level (green < 5, blue < 10, purple < 20, yellow 20+)

#### UserProfileDropdown — Avatar, name, title, level, links
#### UserProfileMenu — Desktop profile trigger

### Tools Components (`components/tools/`) — 3 files

#### PomodoroTimer
- SVG circular progress ring (280x280)
- Phase colors: work=red, shortBreak=green, longBreak=blue
- Cycle dots, controls (Reset, Play/Pause, Skip), settings panel

#### WorkTimer — Stopwatch style (HH:MM:SS), start/pause/reset
#### FloatingPomodoroWidget — Fixed bottom-right, pulsing status dot, click → `/tools`

### UI Components (`components/ui/`) — 20 files

| Component | Key Features |
|-----------|-------------|
| **Button** | Variants: primary, secondary, ghost, danger. Sizes: sm, md, lg |
| **Card** | CardHeader + CardContent, rounded-2xl, border, shadow |
| **Badge** | Variants: default, success, warning, danger, info |
| **Input** | Optional label, error message, focus ring |
| **Progress** | Smooth 500ms transition, glow at 80%, enhanced at 100% |
| **Skeleton** | animate-pulse with surface-skeleton background |
| **LoadingSpinner** | Star icon + pulsing ring + bouncing dots |
| **LevelUpModal** | 50 confetti particles, trophy icon, reward sound |
| **Toast** | Auto-dismiss 3s, bonus detection, gradient on bonus |
| **Confetti** | 30 particles, random colors, CSS animation |
| **DynamicBackground** | 3 animated gradient blobs, vignette, SVG noise |
| **CollapsibleSection** | ChevronDown rotation, grid-based collapse |
| **SortablePageSections** | localStorage persistence, drag-and-drop |
| **SortablePageGrid** | Grid-based sortable layout variant |
| **MissionCard** | Status badge, progress bar, streak, glow when active |
| **CheckInPromptModal** | Morning check-in prompt |
| **TabLoading** | Tab-specific loading skeleton |

---

## 11. Custom Hooks

### useServerDate (`src/hooks/use-server-date.ts`)
- Fetches from `/api/server-time`, 5-minute cache
- Deduplicates concurrent requests
- Returns: `{ serverDate, loading, refetch }`

### useMealPlan (`src/hooks/useMealPlan.ts`)
- States: `loading`, `generating`, `adjusting`, `error`, `data`
- Methods: `generatePlan()`, `adjustPlan()`, `deletePlan()`, `refetch()`

### useCountUp (`src/hooks/use-count-up.ts`)
- Animated number counting for stats display

### useMacrosSummary (`src/lib/hooks/use-macros-summary.ts`)
- GET `/api/meals/macros-summary`
- Returns: today's totals, by-meal-type, last 7 days

### useMealPhotoEstimate (`src/lib/hooks/use-meal-photo-estimate.ts`)
- Input: `{ imageBase64, description?, plateSize }`
- POST to `/api/meals/estimate-photo`

### useMealTextEstimate (`src/lib/hooks/use-meal-text-estimate.ts`)
- Input: text description
- POST to `/api/meals/estimate-text`

### useMealBarcodeEstimate (`src/lib/hooks/use-meal-barcode-estimate.ts`)
- Input: barcode string
- POST to `/api/meals/estimate-barcode`

### usePomodoroSound (`src/lib/hooks/use-pomodoro-sound.ts`)
- Web Audio API: 3 sequential beeps (880Hz, A5 note)

### useRewardSound (`src/lib/hooks/use-reward-sound.ts`)
- Loads `/sounds/reward.m4a` lazily, volume 50%

---

## 12. Context Providers & State Management

### PomodoroContext (`src/contexts/pomodoro-context.tsx`)

**State:**
```typescript
{
  phase: "work" | "shortBreak" | "longBreak",
  status: "idle" | "running" | "paused",
  timeRemaining: number,
  currentCycle: number,
  completedPomodoros: number,
  settings: { workDuration, shortBreakDuration, longBreakDuration, cyclesBeforeLongBreak },
  phaseDuration: number
}
```

**Methods:** `start()`, `pause()`, `resume()`, `reset()`, `skip()`, `updateSettings()`

**Persistence:** localStorage + server sync (`PUT /api/timer/pomodoro`)

### WorkTimerContext (`src/contexts/work-timer-context.tsx`)

**State:** `{ elapsed: number, running: boolean, startedAt: number | null }`

**Methods:** `start()`, `pause()`, `reset()`

**Persistence:** localStorage + server sync (`PUT /api/timer/work`)

### TabContext (`src/contexts/tab-context.tsx`)
- Tab navigation state management for multi-tab pages (e.g., finance)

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

### TDEE Calculator (`src/lib/tdee.ts`)
```typescript
calculateTDEE(weightKg, heightCm, age, objective, goalWeightKg?) → {
  dailyCalories, dailyProteinG, dailyCarbsG, dailyFatG
}
```
- Algorithm: Mifflin-St Jeor formula, activity multiplier 1.55
- Objectives: "emagrecer" (-500), "ganhar_massa" (+300), "manter"/"energia"/"equilibrar"
- Minimum: 1200 kcal

### AI Utilities
- `ai-classify.ts` — AI transaction classification for Pluggy transactions
- `ai-financial-analysis.ts` — GPT-powered financial analysis with hash-based caching
- `ai-usage.ts` — Token counting and cost tracking for all AI calls

### Pluggy Utilities
- `pluggy.ts` — Pluggy SDK client initialization
- `pluggy-sync.ts` — Data sync logic (accounts, transactions, loans)
- `pluggy-categories.ts` — Category mapping for bank transactions
- `pluggy-filter.ts` — Transaction filtering utilities

### Other Utilities
- `time-messages.ts` — Motivational Portuguese messages based on check-in/out timing
- `get-user.ts` — Session user retrieval
- `db.ts` — Prisma singleton
- `admin.ts` — Admin email whitelist check
- `last-seen.ts` — User last-seen tracking
- `category-groups.ts` — Financial category grouping logic
- `actions.ts` — Shared server actions

---

## 14. Server-Side Logic

### Meal Photo Estimation (`src/server/meals/estimateFromPhoto.ts`)
- Uses OpenAI Vision API
- Input: base64 image + optional description + plate size
- Returns: items with estimated macros

### Meal Text Estimation (`src/server/meals/estimateFromText.ts`)
- Uses OpenAI text completion
- Input: plain text meal description
- Returns: same structure as photo estimation

### Meal Barcode Estimation (`src/server/meals/estimateFromBarcode.ts`)
- Barcode → product lookup → AI estimation
- Returns: items with estimated macros

### Meal Plan Generation (`src/server/mealPlan/generateMealPlan.ts`)
- Uses OpenAI to generate dietary plans
- Input: onboarding data (objective, meals/day, height, weight, age, restrictions)
- Calculates TDEE for calorie targets
- Output: structured JSON meal plan

### Estimate Normalization (`src/server/meals/normalizeEstimateResult.ts`)
- Normalizes OpenAI response format for consistent item structure

---

## 15. Design System

### Theme: Cyberpunk Controlled — "Luz que organiza o caos"

**Dark mode only** — HTML always has `class="dark"`

### Color Palette (Tailwind)

| Token | Value | Usage |
|-------|-------|-------|
| primary-50 | #f5f3ff | Lightest tint |
| primary-100 | #ede9fe | Light backgrounds |
| primary-200 | #ddd6fe | Light accents |
| primary-300 | #c4b5fd | Hover states |
| primary-400 | #a78bfa | Active elements |
| **primary-500** | **#8B5CF6** | **Main brand color (Violet Pulse)** |
| primary-600 | #7c3aed | Button backgrounds |
| primary-700 | #6d28d9 | Hover states (dark) |
| primary-800 | #5b21b6 | Dark accents |
| primary-900 | #4c1d95 | Very dark |
| primary-950 | #2e1065 | Darkest |

### Surface Colors

| Token | Value | Usage |
|-------|-------|-------|
| surface-base | #0B0F1A | Page background |
| surface-card | #0F172A | Card backgrounds |
| surface-elevated | #111827 | Elevated surfaces |
| surface-skeleton | #1E293B | Loading skeletons |

### Neon Colors

| Token | Value |
|-------|-------|
| neon-blue | #00E5FF |
| neon-violet | #8B5CF6 |
| neon-magenta | #FF2E9F |
| neon-pink | #FF4FD8 |

### CSS Custom Properties

```css
:root {
  --background: #0B0F1A;
  --foreground: #EDEDED;
  --glow-primary: rgba(139, 92, 246, 0.15);        /* Subtle violet glow */
  --glow-primary-intense: rgba(139, 92, 246, 0.25);  /* Medium glow */
  --glow-primary-max: rgba(139, 92, 246, 0.35);      /* Strong glow (max 35%) */
  --neon-glow: rgba(0, 229, 255, 0.5);               /* Cyan neon effect */
  --neon-glow-soft: rgba(0, 229, 255, 0.15);          /* Soft cyan neon */
}
```

### Text Colors

| Element | Color |
|---------|-------|
| Primary text | #EDEDED |
| Secondary text | #8A8F98 |

### Glow Utilities (globals.css)

```css
.glow-sm  /* 6px + 12px glow */
.glow-md  /* 10px + 20px glow */
.glow-lg  /* 16px + 32px glow */
.glow-pulse          /* 2s infinite pulsing */
.glow-pulse-subtle   /* 3s gentle pulsing */
.neon-breathe        /* 3s drop-shadow breathing */
```

**Glow rule**: Max 35% opacity, controlled blur — futuristic elegant, NOT gamer.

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

Uses `data-widget-size` attribute (via ResizeObserver) to dynamically resize:
- **xs** (<150px): Ultra compact
- **sm** (150-220px): Compact
- **md** (220-350px): Light reductions

### Responsive Design
- **Mobile-first**: Default styles for mobile
- **Breakpoint**: `lg` (1024px) for desktop
- **Modals**: Bottom sheet (mobile) / centered (desktop)
- **Navigation**: Bottom nav (always), header (desktop)
- **Dashboard**: Single column (mobile) / 3-column grid (desktop)

### Modal Pattern
```
Backdrop: fixed inset-0 bg-black/50 backdrop-blur-sm
Mobile: flex items-end (bottom sheet)
Desktop: flex items-center (centered)
Click outside: closes modal (stopPropagation on content)
```

### Font
- **Inter** via `next/font/google` (variable `--font-inter`)
- Fallback: system-ui, sans-serif

---

## 16. Type Definitions

### Core Types (`src/types/index.ts`)

```typescript
interface Habit {
  id: string; name: string; icon: string;
  monthlyGoal: number; dailyFrequency: number;
  category: string; time?: string | null;
  createdAt: Date; updatedAt: Date;
}

interface HabitWithProgress extends Habit {
  completedThisMonth: number; streak: number;
  completedToday: boolean; completionCountToday: number;
}

interface Day {
  id: string; date: string;
  checkInAt: Date | null; checkOutAt: Date | null;
  status: "pending" | "active" | "completed";
}

interface Completion {
  id: string; habitId: string; date: string;
  count: number; createdAt: Date;
}

interface UserStats {
  id: string; totalXp: number; totalCoins: number;
  globalStreak: number; level: number; title: string;
}

interface Settings {
  id: string; checkInTime: string; checkOutTime: string;
  waterGoalMl: number; mealPlanDismissed: boolean;
  macrosDismissed: boolean;
}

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
  totalIncome: number; totalExpense: number;
  periodBalance: number; currentBalance: number;
  todayExpense: number; bankBalance: number;
}

interface CategoryBreakdown {
  name: string; emoji: string; amount: number;
  color: string; percentage: number;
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

### Open Finance Types (`src/types/index.ts`)

```typescript
type PluggyItemStatus = "CONNECTING" | "CONNECTED" | "UPDATING" | "ERROR" | "DISCONNECTED";

interface PluggyItem {
  id: string; pluggyItemId: string;
  connectorName: string | null; connectorId: number | null;
  status: PluggyItemStatus; lastSyncAt: string | null;
  accounts: PluggyAccount[];
}

interface PluggyAccount {
  id: string; pluggyAccountId: string;
  type: "BANK" | "CREDIT"; subtype: string | null;
  name: string; balance: number; creditLimit: number | null;
}

interface PluggyTransaction {
  id: string; description: string; amount: number;
  date: string; type: "DEBIT" | "CREDIT";
  status: "PENDING" | "POSTED";
  aiCategory: string | null; aiEmoji: string | null; aiMerchant: string | null;
  pluggyAccount: { id: string; name: string; type: string; pluggyItem: { connectorName: string | null } };
}

interface PluggyAccountsSummary {
  accounts: PluggyAccount[];
  summary: { totalBalance: number; totalCreditUsed: number };
}
```

### Reminder Types (`src/types/index.ts`)

```typescript
interface Reminder {
  id: string; title: string;
  note?: string | null; amount?: number | null;
  dueDate?: string | null; resolved: boolean;
  resolvedAt?: Date | null; deletedAt?: Date | null;
  createdAt: Date;
}
```

### Meal Estimation Types (`src/types/meal-estimate.ts`)
```typescript
type PlateSize = "small" | "medium" | "large";
interface MealPhotoEstimateInput { imageBase64: string; description?: string; plateSize: PlateSize; }
interface MealPhotoEstimateResult { items: MealItemEstimate[]; /* totals */ }
```

### Meal Plan Types (`src/types/meal-plan.ts`)
```typescript
interface MealPlanOnboarding {
  objective, mealsPerDay, heightCm, weightKg, age,
  goalWeightKg, deadlineWeeks, dietaryStyle, restrictions, notes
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
  REMINDER_RESOLVE:       { xp: 3,  coins: 0 },
}
```

### Water Tracking
```typescript
WATER_GOAL_ML = 2500
WATER_GOAL_LITERS = 2.5
WATER_QUICK_ADD = [250, 500, 750, 1000]  // ml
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
  { name: "Alimentação", emoji: "🍔", color: "orange", group: "alimentacao" },
  { name: "Transporte",  emoji: "🚗", color: "blue",   group: "transporte" },
  { name: "Moradia",     emoji: "🏠", color: "amber",  group: "moradia" },
  { name: "Saúde",       emoji: "💊", color: "green",  group: "saude" },
  { name: "Lazer",       emoji: "🎮", color: "purple", group: "lazer" },
  { name: "Educação",    emoji: "📚", color: "cyan",   group: "educacao" },
  { name: "Compras",     emoji: "🛒", color: "pink",   group: "compras" },
  { name: "Outros",      emoji: "📦", color: "zinc",   group: "outros" },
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
  cd /home/ubuntu/lumeon && nohup npm start > /dev/null 2>&1 &'
```

### Infrastructure
- **Server port**: 3000
- **Domain**: lumeonapp.com
- **Nginx**: Reverse proxy at `/etc/nginx/sites-enabled/lumeonapp.com`
- **Node.js**: v22.19.0 (via nvm at `/root/.nvm/`)
- **Database**: PostgreSQL on Supabase

### Important Notes
- NEVER start on port 3020 (that's the Desenrola project)
- Always verify which process is on which port: `sudo pwdx <PID>`
- Always verify nginx config matches the correct port

---

## 19. Architectural Patterns

### Server-Side Date Enforcement
All API routes use `getServerDate()` instead of client-provided dates. Prevents clock manipulation for gamification cheating.

### Aggregated Dashboard Endpoint
`GET /api/dashboard` combines ~15 separate queries into 1 parallel request using `Promise.all()`, reducing network overhead.

### Upsert Pattern
Used for UserStats, Settings, timer states to handle race conditions and first-creation scenarios.

### Authorization Pattern
Every API route:
1. Verifies session via `auth()`
2. Extracts `session.user.id`
3. Filters all DB queries by `userId`

### Toggle Pattern (Completions)
Single toggle endpoint:
- Exists → delete + remove XP/coins
- Doesn't exist → create + award XP/coins + check level-up

### Persistence Dual-Layer (Timers)
1. `localStorage` for instant client-side state
2. Server `PUT` endpoint for cross-device persistence
3. On load: try server first → fallback to localStorage

### Widget Responsive System
Dashboard widgets use `data-widget-size` attribute (measured via ResizeObserver) to dynamically adjust all internal spacing via CSS attribute selectors.

### Component Modal Pattern
- Mobile: bottom sheet (`items-end`, slide-in-from-bottom)
- Desktop: centered (`items-center`, zoom-in)
- Backdrop: `bg-black/50 backdrop-blur-sm`
- Click-outside-to-close via `stopPropagation`

### AI Usage Tracking
All AI calls (meal estimation, plan generation, financial analysis, transaction classification) are logged in `AiUsageLog` with token counts and costs.

### Open Finance Architecture
- **Pluggy SDK** for bank connections
- **Webhook-driven** sync for real-time updates
- **AI classification** with merchant learning (MerchantCategory cache)
- **Dual finance view**: Manual transactions + bank transactions unified in summary

### Data Flow: Habit Completion
```
Client: POST /completions/toggle { habitId }
  → Route: Verify auth, get server date
  → DB: Check existing completion (unique: habitId + date)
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
- Admin: Email whitelist for admin routes
- Webhook: Pluggy webhook verification
- Validation: Zod schemas for registration

---

## 20. Key Files Quick Reference

| Purpose | File Path |
|---------|-----------|
| Root layout | `src/app/layout.tsx` |
| Main today page | `src/app/today-client.tsx` |
| Dashboard grid | `src/components/dashboard/dashboard-grid.tsx` |
| Admin panel | `src/app/admin/page.tsx` |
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
| Tab context | `src/contexts/tab-context.tsx` |
| Client providers | `src/components/providers/client-providers.tsx` |
| AI photo estimate | `src/server/meals/estimateFromPhoto.ts` |
| AI text estimate | `src/server/meals/estimateFromText.ts` |
| AI barcode estimate | `src/server/meals/estimateFromBarcode.ts` |
| AI meal plan | `src/server/mealPlan/generateMealPlan.ts` |
| AI classify | `src/lib/ai-classify.ts` |
| AI financial analysis | `src/lib/ai-financial-analysis.ts` |
| AI usage tracking | `src/lib/ai-usage.ts` |
| Pluggy client | `src/lib/pluggy.ts` |
| Pluggy sync | `src/lib/pluggy-sync.ts` |
| Admin helper | `src/lib/admin.ts` |
| Auth validation | `src/lib/validations/auth.ts` |
| Registration action | `src/app/actions/auth.ts` |
| Prisma client | `src/lib/db.ts` |

---

## Project Statistics

| Metric | Value |
|--------|-------|
| Total source files | 208 TS/TSX |
| Component files | 79 |
| API route files | 55 |
| Pages | 12 |
| Database models | 20 + 1 enum |
| Custom hooks | 9 |
| Context providers | 3 |
| Lib utility files | 20 |
| Server-side files | 5 |
| Type definition files | 4 |

---

*This document provides a complete technical reference for the Lumeon codebase. All file paths are relative to `/home/ubuntu/lumeon/` unless otherwise noted.*
