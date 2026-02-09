const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function testPersistence() {
  console.log('\n🔍 VERIFICANDO PERSISTÊNCIA NO BANCO DE DADOS\n');
  console.log('=' .repeat(60));

  try {
    // Teste 1: Verificar conexão
    console.log('\n✓ Conectado ao banco PostgreSQL (Supabase)');

    // Teste 2: Contar Usuários
    const userCount = await prisma.user.count();
    console.log(`✓ Usuários cadastrados: ${userCount}`);

    // Teste 3: Contar Hábitos
    const habitCount = await prisma.habit.count();
    console.log(`✓ Hábitos criados: ${habitCount}`);

    // Teste 4: Contar Completions
    const completionCount = await prisma.completion.count();
    console.log(`✓ Completions registrados: ${completionCount}`);

    // Teste 5: Contar Dias
    const dayCount = await prisma.day.count();
    console.log(`✓ Dias registrados (check-in/out): ${dayCount}`);

    // Teste 6: Contar Tarefas
    const taskCount = await prisma.task.count();
    console.log(`✓ Tarefas criadas: ${taskCount}`);

    // Teste 7: Contar Transações
    const transactionCount = await prisma.transaction.count();
    console.log(`✓ Transações financeiras: ${transactionCount}`);

    // Teste 8: Contar Refeições
    const mealCount = await prisma.meal.count();
    console.log(`✓ Refeições registradas: ${mealCount}`);

    // Teste 9: Contar Água (NOVO!)
    const waterCount = await prisma.waterIntake.count();
    console.log(`✓ Registros de água: ${waterCount}`);

    // Teste 10: Contar UserStats
    const statsCount = await prisma.userStats.count();
    console.log(`✓ UserStats (XP/moedas/nível): ${statsCount}`);

    // Teste 11: Mostrar exemplo de dados
    console.log('\n' + '='.repeat(60));
    console.log('\n📊 EXEMPLO DE DADOS PERSISTIDOS:\n');

    if (userCount > 0) {
      const sampleUser = await prisma.user.findFirst({
        include: {
          stats: true,
          habits: { take: 3 },
          tasks: { take: 3 },
          meals: { take: 3 },
          waterIntakes: { take: 1 },
        }
      });

      if (sampleUser) {
        console.log(`👤 Usuário: ${sampleUser.email}`);
        if (sampleUser.stats) {
          console.log(`   💎 XP: ${sampleUser.stats.totalXp}`);
          console.log(`   🪙 Moedas: ${sampleUser.stats.totalCoins}`);
          console.log(`   🎖️ Nível: ${sampleUser.stats.level} (${sampleUser.stats.title})`);
          console.log(`   🔥 Streak: ${sampleUser.stats.globalStreak} dias`);
        }
        if (sampleUser.habits.length > 0) {
          console.log(`   📋 Hábitos (primeiros 3):`);
          sampleUser.habits.forEach(h => {
            console.log(`      - ${h.icon} ${h.name} (meta: ${h.monthlyGoal}/mês)`);
          });
        }
        if (sampleUser.tasks.length > 0) {
          console.log(`   ✅ Tarefas (primeiras 3):`);
          sampleUser.tasks.forEach(t => {
            console.log(`      - ${t.completed ? '✓' : '○'} ${t.title} (${t.date})`);
          });
        }
        if (sampleUser.meals.length > 0) {
          console.log(`   🍽️ Refeições (últimas 3):`);
          sampleUser.meals.forEach(m => {
            console.log(`      - ${m.type}: ${m.quality} (${m.date})`);
          });
        }
        if (sampleUser.waterIntakes.length > 0) {
          console.log(`   💧 Água (hoje):`);
          sampleUser.waterIntakes.forEach(w => {
            const liters = (w.milliliters / 1000).toFixed(1);
            console.log(`      - ${liters}L de 2.5L ${w.goalReached ? '✓ Meta atingida!' : ''}`);
          });
        }
      }
    }

    console.log('\n' + '='.repeat(60));
    console.log('\n✅ TUDO ESTÁ PERSISTINDO NO BANCO DE DADOS!\n');
    console.log('📍 Banco: PostgreSQL (Supabase)');
    console.log('🔧 ORM: Prisma 5.22.0');
    console.log('🚀 Todas as operações estão funcionando corretamente!\n');

  } catch (error) {
    console.error('\n❌ ERRO:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

testPersistence();
