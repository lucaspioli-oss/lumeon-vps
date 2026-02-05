const { PrismaClient } = require('@prisma/client');

async function testConnection() {
  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: process.env.DATABASE_URL
      }
    }
  });

  try {
    console.log('🔍 Testando conexão com Supabase...\n');

    // Test connection
    await prisma.$connect();
    console.log('✅ Conexão estabelecida com sucesso!\n');

    // Check tables
    console.log('📊 Verificando tabelas...\n');

    const habits = await prisma.habit.findMany();
    console.log(`- Habit: ${habits.length} registros`);

    const days = await prisma.day.findMany();
    console.log(`- Day: ${days.length} registros`);

    const completions = await prisma.completion.findMany();
    console.log(`- Completion: ${completions.length} registros`);

    const stats = await prisma.userStats.findUnique({ where: { id: 'main' } });
    console.log(`- UserStats: ${stats ? 'configurado' : 'não encontrado'}`);

    const settings = await prisma.settings.findUnique({ where: { id: 'main' } });
    console.log(`- Settings: ${settings ? 'configurado' : 'não encontrado'}`);

    console.log('\n✨ Banco de dados configurado corretamente!');

  } catch (error) {
    console.error('❌ Erro:', error.message);
    if (error.code === 'P2021') {
      console.log('\n⚠️  As tabelas não existem no banco. Execute: npm run db:push');
    }
  } finally {
    await prisma.$disconnect();
  }
}

testConnection();
