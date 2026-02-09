# LifeQuest Planner

A gamified habit tracking app built with Next.js, Prisma, and PostgreSQL (Supabase). Track your daily habits, earn XP and coins, and build streaks!

## Features

- **Today View**: Main interaction screen with check-in/check-out and habit tracking
- **Month View**: Grid view of habits vs days (like Excel)
- **Analytics**: Progress charts, habits at risk, and on-track habits
- **Habits Management**: Create, edit, and delete habits
- **Gamification**: XP, coins, and streak tracking
- **Dark Mode**: Toggle between light and dark themes

## Tech Stack

- **Framework**: Next.js 15 (App Router)
- **Language**: TypeScript
- **Styling**: TailwindCSS
- **Database**: PostgreSQL with Prisma ORM (hosted on Supabase)
- **Icons**: Lucide React
- **Date Handling**: date-fns

## Project Structure

```
/lifequest-planner
├── prisma/
│   ├── schema.prisma    # Database schema
│   └── seed.ts          # Seed data script
├── src/
│   ├── app/
│   │   ├── api/         # API routes
│   │   ├── analytics/   # Analytics page
│   │   ├── habits/      # Habits management page
│   │   ├── month/       # Month grid view
│   │   ├── settings/    # Settings page
│   │   └── page.tsx     # Today (home) page
│   ├── components/
│   │   ├── habits/      # Habit-related components
│   │   ├── layout/      # Layout components (nav, header)
│   │   └── ui/          # Base UI components
│   ├── lib/
│   │   ├── actions.ts   # Server actions
│   │   ├── constants.ts # App constants
│   │   ├── db.ts        # Prisma client
│   │   └── utils.ts     # Utility functions
│   └── types/           # TypeScript types
├── .env                 # Environment variables
└── package.json
```

## Quick Start

### 1. Install dependencies

```bash
cd lifequest-planner
npm install
```

### 2. Set up the database

Make sure you have a `.env` file with your Supabase PostgreSQL connection string (see Environment Variables below).

```bash
npm run setup
```

This will:
- Generate Prisma client
- Push the schema to PostgreSQL (Supabase)
- Seed the database with 8 example habits

### 3. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to see the app.

## Environment Variables

Create a `.env` file in the project root:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE"
```

**Example with Supabase:**
```env
DATABASE_URL="postgresql://postgres.your-project:your-password@aws-0-us-east-1.pooler.supabase.com:5432/postgres"
```

You can find your Supabase connection string in:
1. Go to your Supabase project
2. Settings → Database
3. Copy the "Connection string" under "Connection pooling"

## Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Build for production |
| `npm run start` | Start production server |
| `npm run setup` | Initialize database with seed data |
| `npm run db:generate` | Generate Prisma client |
| `npm run db:push` | Push schema to database |
| `npm run db:seed` | Run seed script |
| `npm run db:reset` | Reset database and re-seed |
| `npm run db:studio` | Open Prisma Studio |

## Gamification Rules

### XP & Coins
- Complete a habit: **+5 XP, +1 Coin**
- Complete ALL habits for the day: **+10 XP, +2 Coins** (bonus at check-out)

### Streaks
- **Global Streak**: Consecutive days with check-out
- **Habit Streak**: Consecutive days a specific habit was completed
- Missed day resets the streak

## Data Model

```prisma
model Habit {
  id          String       @id
  name        String
  icon        String       @default("🎯")
  monthlyGoal Int          @default(30)
  completions Completion[]
}

model Day {
  date       String    @unique
  checkInAt  DateTime?
  checkOutAt DateTime?
  status     String    // pending, active, completed
}

model Completion {
  habitId String
  date    String
}

model UserStats {
  totalXp      Int
  totalCoins   Int
  globalStreak Int
}

model Settings {
  checkInTime  String
  checkOutTime String
}
```

## Seed Habits

The seed script creates 8 example habits:

1. 🏃 Morning Exercise (25/month)
2. 📚 Read 30 minutes (30/month)
3. 💧 Drink 8 glasses of water (30/month)
4. 🧘 Meditate (20/month)
5. 🥗 Healthy breakfast (25/month)
6. 😴 Sleep before midnight (28/month)
7. ✍️ Journal (15/month)
8. 🙏 Practice gratitude (30/month)

## Database Management

### Using Prisma Studio
To visually manage your database:
```bash
npm run db:studio
```
This will open Prisma Studio at http://localhost:5555

### Resetting the Database
To clear all data and re-seed:
```bash
npm run db:reset
```

## License

MIT
