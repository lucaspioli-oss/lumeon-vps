import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const SEED_HABITS = [
  { name: "Morning Exercise", icon: "🏃", monthlyGoal: 25 },
  { name: "Read 30 minutes", icon: "📚", monthlyGoal: 30 },
  { name: "Drink 8 glasses of water", icon: "💧", monthlyGoal: 30 },
  { name: "Meditate", icon: "🧘", monthlyGoal: 20 },
  { name: "Healthy breakfast", icon: "🥗", monthlyGoal: 25 },
  { name: "Sleep before midnight", icon: "😴", monthlyGoal: 28 },
  { name: "Journal", icon: "✍️", monthlyGoal: 15 },
  { name: "Practice gratitude", icon: "🙏", monthlyGoal: 30 },
];

async function main() {
  console.log("🌱 Seeding database...");

  // Clear existing data
  await prisma.completion.deleteMany();
  await prisma.habit.deleteMany();
  await prisma.day.deleteMany();
  await prisma.userStats.deleteMany();
  await prisma.settings.deleteMany();
  await prisma.user.deleteMany();

  // Create demo user
  const demoUser = await prisma.user.create({
    data: {
      id: "demo-user",
      email: "demo@lifequest.app",
      password: "$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.O2V7TvPj6UO.Iq", // password: Demo123!
      name: "Demo User",
    },
  });
  console.log("✅ Created demo user");

  // Create habits for demo user
  for (const habit of SEED_HABITS) {
    await prisma.habit.create({ 
      data: { 
        ...habit,
        userId: demoUser.id,
      } 
    });
  }
  console.log("✅ Created " + SEED_HABITS.length + " habits for demo user");

  // Create initial stats for demo user
  await prisma.userStats.create({
    data: {
      userId: demoUser.id,
      totalXp: 0,
      totalCoins: 0,
      globalStreak: 0,
    },
  });
  console.log("✅ Created user stats");

  // Create default settings for demo user
  await prisma.settings.create({
    data: {
      userId: demoUser.id,
      checkInTime: "06:00",
      checkOutTime: "22:00",
    },
  });
  console.log("✅ Created default settings");

  console.log("🎉 Seeding complete!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
