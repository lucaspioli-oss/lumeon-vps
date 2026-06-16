// Seed ADITIVO e IDEMPOTENTE de uma conta demo para gravar os Stories/Destaques.
// NÃO deleta nada (ao contrário do prisma/seed.ts oficial). Seguro p/ produção.
// Rodar: node --env-file=/home/ubuntu/lumeon/.env scripts/stories-demo-seed.mjs
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const DEMO_USER_ID = 'demo-stories-user';
const EMAIL = 'demo-stories@lumeon.app';
// bcrypt de "Demo123!" (mesmo hash do seed oficial) — não usamos senha (mintamos JWT), mas o campo é obrigatório
const PWHASH = '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.O2V7TvPj6UO.Iq';

const pad = (n) => String(n).padStart(2, '0');
function ymd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function daysAgo(n) { const d = new Date(); d.setDate(d.getDate() - n); return d; }

// position 0 = "Treinar" fica NÃO concluído hoje (é o que vamos marcar no tutorial)
const HABITS = [
  { name: 'Treinar',         icon: '🏋️', monthlyGoal: 20, position: 0, doneToday: false, streakDays: 8,  time: '06:00' },
  { name: 'Beber água',      icon: '💧', monthlyGoal: 30, position: 1, doneToday: true,  streakDays: 15 },
  { name: 'Ler 20 minutos',  icon: '📚', monthlyGoal: 30, position: 2, doneToday: true,  streakDays: 6 },
  { name: 'Meditar',         icon: '🧘', monthlyGoal: 20, position: 3, doneToday: false, streakDays: 4 },
  { name: 'Comer bem',       icon: '🥗', monthlyGoal: 25, position: 4, doneToday: true,  streakDays: 11 },
  { name: 'Vitamina D',      icon: '💊', monthlyGoal: 30, position: 5, doneToday: false, streakDays: 9,  category: 'medicine', time: '08:00' },
];

// Tarefas do dia (uma pendente p/ o tutorial, uma já feita)
const TASKS = [
  { id: 'demo-task-1', title: 'Reunião com cliente', priority: 'high',   time: '15:00', completed: false, position: 0 },
  { id: 'demo-task-2', title: 'Responder e-mails',   priority: 'medium', time: null,    completed: true,  position: 1 },
];

// Lembretes (prazos com data + valor opcional)
const REMINDERS = [
  { id: 'demo-rem-1', title: 'Pagar internet',    amount: 120, dueOffset: 0 },
  { id: 'demo-rem-2', title: 'Entregar trabalho', amount: null, dueOffset: -2 },
];

// Eventos da agenda (offset em dias a partir de hoje; "Reunião com cliente" = o criado "via WhatsApp" no vídeo)
const EVENTS = [
  { id: 'demo-evt-1', title: 'Reunião de equipe',   off: 0, startTime: '10:00', endTime: '11:00', color: '#3B82F6', category: 'trabalho' },
  { id: 'demo-evt-2', title: 'Academia',            off: 0, startTime: '18:00', endTime: '19:00', color: '#10B981', category: 'saude' },
  { id: 'demo-evt-6', title: 'Daily standup',       off: 0, startTime: '09:00', endTime: '09:15', color: '#F59E0B', category: 'trabalho', googleEventId: 'demo-google-1' },
  { id: 'demo-evt-3', title: 'Reunião com cliente', off: 1, startTime: '15:00', endTime: '16:00', color: '#8B5CF6', category: 'trabalho' },
  { id: 'demo-evt-4', title: 'Consulta dentista',   off: 1, startTime: '09:00', endTime: '10:00', color: '#06B6D4', category: 'saude' },
  { id: 'demo-evt-5', title: 'Aniversário da Júlia', off: 2, allDay: true, startTime: '00:00', endTime: '23:59', color: '#EC4899', category: 'pessoal' },
];

async function main() {
  await prisma.user.upsert({
    where: { id: DEMO_USER_ID },
    update: {
      planStatus: 'trialing', trialEnd: daysAgo(-7), planExpiresAt: daysAgo(-7),
      onboardingCompleted: true, name: 'Lumeon', username: 'lumeon_demo',
    },
    create: {
      id: DEMO_USER_ID, email: EMAIL, password: PWHASH, name: 'Lumeon', username: 'lumeon_demo',
      planStatus: 'trialing', trialEnd: daysAgo(-7), planExpiresAt: daysAgo(-7),
      onboardingCompleted: true,
      selectedFeatures: JSON.stringify(['habitos', 'agenda', 'financas', 'nutricao', 'treino', 'produtividade']),
    },
  });
  console.log('✅ user');

  await prisma.settings.upsert({
    where: { userId: DEMO_USER_ID },
    update: { onboardingCompleted: true, tutorialCompleted: true, colorMode: 'dark', palette: 'violet', waterGoalMl: 2500, macroGoals: { calories: 2200, protein: 150, carbs: 250, fat: 65 } },
    create: { userId: DEMO_USER_ID, onboardingCompleted: true, tutorialCompleted: true, colorMode: 'dark', palette: 'violet', waterGoalMl: 2500, macroGoals: { calories: 2200, protein: 150, carbs: 250, fat: 65 } },
  });
  console.log('✅ settings');

  await prisma.userStats.upsert({
    where: { userId: DEMO_USER_ID },
    update: { totalXp: 4820, totalCoins: 340, globalStreak: 15, level: 12, title: 'Constante', bestStreak: 22 },
    create: { userId: DEMO_USER_ID, totalXp: 4820, totalCoins: 340, globalStreak: 15, level: 12, title: 'Constante', bestStreak: 22 },
  });
  console.log('✅ stats');

  for (const h of HABITS) {
    let habit = await prisma.habit.findFirst({ where: { userId: DEMO_USER_ID, name: h.name } });
    if (!habit) {
      habit = await prisma.habit.create({
        data: { userId: DEMO_USER_ID, name: h.name, icon: h.icon, monthlyGoal: h.monthlyGoal, position: h.position, dailyFrequency: 1, category: h.category || 'general', time: h.time || null },
      });
    } else {
      await prisma.habit.update({ where: { id: habit.id }, data: { icon: h.icon, monthlyGoal: h.monthlyGoal, position: h.position, category: h.category || 'general', time: h.time || null } });
    }
    const start = h.doneToday ? 0 : 1; // inclui hoje (i=0) só se doneToday
    for (let i = start; i < start + h.streakDays; i++) {
      const date = ymd(daysAgo(i));
      await prisma.completion.upsert({
        where: { habitId_date: { habitId: habit.id, date } },
        update: {},
        create: { habitId: habit.id, userId: DEMO_USER_ID, date, count: 1 },
      });
    }
    console.log(`✅ habit ${h.name} (${h.streakDays}d, doneToday=${h.doneToday})`);
  }

  // Tarefas
  const today = ymd(new Date());
  for (const t of TASKS) {
    await prisma.task.upsert({
      where: { id: t.id },
      update: { title: t.title, date: today, priority: t.priority, time: t.time, completed: t.completed, position: t.position },
      create: { id: t.id, userId: DEMO_USER_ID, title: t.title, date: today, type: 'normal', priority: t.priority, time: t.time, completed: t.completed, position: t.position },
    });
    console.log(`✅ task ${t.title}`);
  }

  // Lembretes
  for (const r of REMINDERS) {
    const due = ymd(daysAgo(-r.dueOffset));
    await prisma.reminder.upsert({
      where: { id: r.id },
      update: { title: r.title, amount: r.amount, dueDate: due, resolved: false },
      create: { id: r.id, userId: DEMO_USER_ID, title: r.title, amount: r.amount, dueDate: due, resolved: false },
    });
    console.log(`✅ reminder ${r.title}`);
  }

  // ===== FINANCEIRO =====
  const ym = ymd(new Date()).slice(0, 7); // YYYY-MM corrente
  const todayDay = new Date().getDate();
  const finDate = (day) => `${ym}-${pad(Math.min(day, todayDay))}`;

  const FIN_CATS = [
    { key: 'ali', name: 'Alimentação', emoji: '🛒', color: '#F59E0B' },
    { key: 'trans', name: 'Transporte', emoji: '🚗', color: '#3B82F6' },
    { key: 'mor', name: 'Moradia', emoji: '🏠', color: '#8B5CF6' },
    { key: 'laz', name: 'Lazer', emoji: '🎮', color: '#EC4899' },
    { key: 'cafe', name: 'Café', emoji: '☕', color: '#F97316' },
    { key: 'sau', name: 'Saúde', emoji: '💊', color: '#10B981' },
    { key: 'sal', name: 'Salário', emoji: '💰', color: '#22C55E' },
  ];
  const catId = {};
  for (const c of FIN_CATS) {
    const cat = await prisma.category.upsert({
      where: { userId_name: { userId: DEMO_USER_ID, name: c.name } },
      update: { emoji: c.emoji, color: c.color },
      create: { userId: DEMO_USER_ID, name: c.name, emoji: c.emoji, color: c.color },
    });
    catId[c.key] = cat.id;
  }
  console.log('✅ categorias financeiras');

  // Transações do mês — calibradas p/ orçamentos: Alimentação 420/1000 (42%🟢), Lazer 390/500 (78%🟡), Transporte 315/300 (105%🔴)
  const FIN_TXS = [
    { id: 'demo-tx-01', type: 'income', amount: 5000, day: 1, cat: 'sal', note: 'Salário' },
    { id: 'demo-tx-02', type: 'expense', amount: 2000, day: 1, cat: 'mor', note: 'Aluguel' },
    { id: 'demo-tx-03', type: 'expense', amount: 250, day: 1, cat: 'ali', note: 'Mercado' },
    { id: 'demo-tx-04', type: 'expense', amount: 45.5, day: 1, cat: 'trans', note: 'Uber' },
    { id: 'demo-tx-05', type: 'expense', amount: 250, day: 1, cat: 'laz', note: 'Show' },
    { id: 'demo-tx-06', type: 'expense', amount: 89.9, day: 2, cat: 'ali', note: 'Restaurante' },
    { id: 'demo-tx-07', type: 'expense', amount: 180, day: 2, cat: 'trans', note: 'Gasolina' },
    { id: 'demo-tx-08', type: 'expense', amount: 75, day: 2, cat: 'laz', note: 'Jogo novo' },
    { id: 'demo-tx-09', type: 'expense', amount: 18, day: 2, cat: 'cafe', note: 'Café' },
    { id: 'demo-tx-10', type: 'expense', amount: 80.1, day: 3, cat: 'ali', note: 'Mercado' },
    { id: 'demo-tx-11', type: 'expense', amount: 65, day: 3, cat: 'laz', note: 'Cinema' },
    { id: 'demo-tx-12', type: 'expense', amount: 62.3, day: 3, cat: 'sau', note: 'Farmácia' },
    { id: 'demo-tx-13', type: 'expense', amount: 89.5, day: 4, cat: 'trans', note: 'Uber' },
    { id: 'demo-tx-14', type: 'expense', amount: 25, day: 4, cat: 'cafe', note: 'Café da tarde' },
  ];
  const totalIn = FIN_TXS.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const totalOut = FIN_TXS.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

  const acc = await prisma.bankAccount.upsert({
    where: { id: 'demo-acc-1' },
    update: { balance: 3200 + totalIn - totalOut },
    create: { id: 'demo-acc-1', userId: DEMO_USER_ID, name: 'Conta Principal', type: 'checking', emoji: '🏦', color: '#8B5CF6', isDefault: true, initialBalance: 3200, balance: 3200 + totalIn - totalOut },
  });
  console.log('✅ conta bancária (saldo', (3200 + totalIn - totalOut).toFixed(2) + ')');

  for (const t of FIN_TXS) {
    await prisma.transaction.upsert({
      where: { id: t.id },
      // sourceRef não-nulo: a query de orçamento (budgets.ts) usa NOT:{sourceRef:'balance-adjustment'} que exclui NULL (bug de prod)
      update: { amount: t.amount, date: finDate(t.day), note: t.note, categoryId: catId[t.cat], sourceRef: 'demo-seed' },
      create: { id: t.id, userId: DEMO_USER_ID, type: t.type, amount: t.amount, date: finDate(t.day), note: t.note, categoryId: catId[t.cat], bankAccountId: acc.id, source: 'manual', sourceRef: 'demo-seed' },
    });
  }
  console.log(`✅ ${FIN_TXS.length} transações do mês (${ym})`);

  const FIN_BUDGETS = [
    { id: 'demo-bud-1', cat: 'ali', amount: 1000, emoji: '🛒', color: '#F59E0B' },
    { id: 'demo-bud-2', cat: 'laz', amount: 500, emoji: '🎮', color: '#EC4899' },
    { id: 'demo-bud-3', cat: 'trans', amount: 300, emoji: '🚗', color: '#3B82F6' },
  ];
  for (const b of FIN_BUDGETS) {
    await prisma.budget.upsert({
      where: { id: b.id },
      update: { amount: b.amount, startMonth: ym, active: true },
      create: { id: b.id, userId: DEMO_USER_ID, categoryId: catId[b.cat], amount: b.amount, period: 'monthly', startMonth: ym, emoji: b.emoji, color: b.color, active: true },
    });
  }
  console.log('✅ 3 orçamentos (42% / 78% / 105%)');

  const FIN_GOALS = [
    { id: 'demo-goal-1', title: 'Reserva de emergência', emoji: '💰', type: 'emergency_fund', target: 10000, current: 3200, color: '#10B981', targetDate: `${ym.slice(0, 4)}-12-20` },
    { id: 'demo-goal-2', title: 'Viagem no fim do ano', emoji: '✈️', type: 'purchase', target: 7000, current: 4060, color: '#06B6D4', targetDate: `${ym.slice(0, 4)}-12-15` },
  ];
  for (const g of FIN_GOALS) {
    await prisma.financialGoal.upsert({
      where: { id: g.id },
      update: { targetAmount: g.target, currentAmount: g.current, status: 'active' },
      create: { id: g.id, userId: DEMO_USER_ID, title: g.title, emoji: g.emoji, type: g.type, targetAmount: g.target, currentAmount: g.current, startDate: ymd(daysAgo(120)), targetDate: g.targetDate, color: g.color, status: 'active' },
    });
  }
  console.log('✅ 2 metas financeiras (32% / 58%)');

  // ===== REFEIÇÕES + ÁGUA =====
  const MEALS = [
    { id: 'demo-meal-1', type: 'breakfast', quality: 'healthy', time: '07:30', note: 'Ovos mexidos, pão integral e café', kcal: 350, p: 18, c: 32, f: 14,
      items: [{ name: 'Ovos mexidos', portion: '2 unidades', kcal: 180, p: 12, c: 1, f: 13 }, { name: 'Pão integral', portion: '1 fatia', kcal: 110, p: 4, c: 20, f: 1 }, { name: 'Café com leite', portion: '1 xícara', kcal: 60, p: 2, c: 11, f: 0 }] },
    { id: 'demo-meal-2', type: 'lunch', quality: 'healthy', time: '12:30', note: 'Frango grelhado, arroz integral e brócolis', kcal: 620, p: 52, c: 60, f: 16,
      items: [{ name: 'Peito de frango grelhado', portion: '150g', kcal: 320, p: 45, c: 0, f: 8 }, { name: 'Arroz integral', portion: '1 xícara', kcal: 220, p: 5, c: 45, f: 2 }, { name: 'Brócolis', portion: '1 xícara', kcal: 80, p: 2, c: 15, f: 6 }] },
    { id: 'demo-meal-3', type: 'snack', quality: 'ok', time: '16:00', note: 'Iogurte com granola', kcal: 240, p: 12, c: 30, f: 8,
      items: [{ name: 'Iogurte natural', portion: '1 pote', kcal: 130, p: 10, c: 12, f: 4 }, { name: 'Granola', portion: '30g', kcal: 110, p: 2, c: 18, f: 4 }] },
  ];
  const today2 = ymd(new Date());
  for (const m of MEALS) {
    await prisma.meal.upsert({
      where: { id: m.id },
      update: { date: today2, type: m.type, quality: m.quality, time: m.time, note: m.note, caloriesKcal: m.kcal, proteinG: m.p, carbsG: m.c, fatG: m.f, estimateSource: 'text' },
      create: { id: m.id, userId: DEMO_USER_ID, date: today2, type: m.type, quality: m.quality, time: m.time, note: m.note, caloriesKcal: m.kcal, proteinG: m.p, carbsG: m.c, fatG: m.f, estimateSource: 'text' },
    });
    await prisma.mealItemEstimate.deleteMany({ where: { mealId: m.id } });
    await prisma.mealItemEstimate.createMany({ data: m.items.map((it) => ({ mealId: m.id, name: it.name, portion: it.portion, caloriesKcal: it.kcal, proteinG: it.p, carbsG: it.c, fatG: it.f })) });
    console.log(`✅ meal ${m.type} (${m.kcal} kcal)`);
  }
  await prisma.waterIntake.upsert({
    where: { userId_date: { userId: DEMO_USER_ID, date: today2 } },
    update: { milliliters: 1500, goalReached: false },
    create: { userId: DEMO_USER_ID, date: today2, milliliters: 1500, goalReached: false },
  });
  console.log('✅ água 1500/2500ml');

  // ===== TREINO =====
  const exByName = async (name) => (await prisma.exercise.findFirst({ where: { name }, select: { id: true } }))?.id;
  const TEMPLATES = [
    { id: 'demo-wt-A', name: 'Peito e Tríceps', label: 'A', color: '#8B5CF6', pos: 0, ex: [['Supino Reto com Barra', 4, '8-10', 90], ['Supino Inclinado com Halteres', 4, '10', 75], ['Crucifixo com Halteres', 3, '12', 60], ['Tríceps Pulley', 3, '12-15', 60]] },
    { id: 'demo-wt-B', name: 'Costas e Bíceps', label: 'B', color: '#3B82F6', pos: 1, ex: [['Puxada Frontal', 4, '10', 90], ['Remada Curvada com Barra', 4, '8-10', 90], ['Rosca Direta com Barra', 3, '12', 60]] },
    { id: 'demo-wt-C', name: 'Pernas', label: 'C', color: '#22C55E', pos: 2, ex: [['Agachamento Livre', 4, '8-10', 120], ['Leg Press 45', 4, '12', 90], ['Cadeira Extensora', 3, '15', 60]] },
  ];
  for (const t of TEMPLATES) {
    await prisma.workoutTemplate.upsert({ where: { id: t.id }, update: { name: t.name, label: t.label, color: t.color, position: t.pos, isActive: true }, create: { id: t.id, userId: DEMO_USER_ID, name: t.name, label: t.label, color: t.color, position: t.pos, isActive: true } });
    await prisma.workoutExercise.deleteMany({ where: { templateId: t.id } });
    let pos = 0;
    for (const [name, sets, reps, rest] of t.ex) {
      const exId = await exByName(name);
      if (!exId) { console.log('  ⚠️ ex não achado:', name); continue; }
      await prisma.workoutExercise.create({ data: { templateId: t.id, exerciseId: exId, position: pos++, targetSets: sets, targetReps: reps, targetRestSec: rest } });
    }
    console.log(`✅ ficha ${t.label} ${t.name}`);
  }
  const mkSession = async (id, tplId, tplName, off, sets, hour) => {
    const d = ymd(daysAgo(off));
    const started = daysAgo(off); started.setHours(hour, 0, 0, 0);
    const finished = new Date(started); finished.setMinutes(48);
    await prisma.workoutSession.upsert({ where: { id }, update: { date: d, status: 'completed', finishedAt: finished, durationSec: 2880, templateName: tplName, templateId: tplId }, create: { id, userId: DEMO_USER_ID, templateId: tplId, templateName: tplName, date: d, startedAt: started, finishedAt: finished, durationSec: 2880, status: 'completed' } });
    await prisma.workoutSet.deleteMany({ where: { sessionId: id } });
    await prisma.workoutSet.createMany({ data: sets.map((s) => ({ sessionId: id, ...s })) });
  };
  // Peito A — Supino em progressão (35→42.5 = PR)
  const SUP = [{ off: 12, kg: 35 }, { off: 9, kg: 37.5 }, { off: 5, kg: 40 }, { off: 2, kg: 42.5 }];
  let si = 0;
  for (const s of SUP) {
    const sets = [];
    for (let n = 1; n <= 4; n++) sets.push({ exerciseName: 'Supino Reto com Barra', setNumber: n, reps: n < 3 ? 10 : 8, weightKg: s.kg });
    for (let n = 1; n <= 3; n++) sets.push({ exerciseName: 'Crucifixo com Halteres', setNumber: n, reps: 12, weightKg: 14 });
    for (let n = 1; n <= 3; n++) sets.push({ exerciseName: 'Tríceps Pulley', setNumber: n, reps: 14, weightKg: 25 });
    await mkSession(`demo-ws-A${si++}`, 'demo-wt-A', 'Peito e Tríceps', s.off, sets, 18);
  }
  const OTHER = [
    { id: 'demo-ws-B0', tpl: 'demo-wt-B', name: 'Costas e Bíceps', off: 11, ex: [['Puxada Frontal', 40], ['Remada Curvada com Barra', 45], ['Rosca Direta com Barra', 20]] },
    { id: 'demo-ws-B1', tpl: 'demo-wt-B', name: 'Costas e Bíceps', off: 4, ex: [['Puxada Frontal', 42], ['Remada Curvada com Barra', 47], ['Rosca Direta com Barra', 22]] },
    { id: 'demo-ws-C0', tpl: 'demo-wt-C', name: 'Pernas', off: 10, ex: [['Agachamento Livre', 60], ['Leg Press 45', 150], ['Cadeira Extensora', 40]] },
    { id: 'demo-ws-C1', tpl: 'demo-wt-C', name: 'Pernas', off: 3, ex: [['Agachamento Livre', 65], ['Leg Press 45', 160], ['Cadeira Extensora', 45]] },
  ];
  for (const o of OTHER) {
    const sets = [];
    for (const [en, kg] of o.ex) for (let n = 1; n <= 3; n++) sets.push({ exerciseName: en, setNumber: n, reps: 10, weightKg: kg });
    await mkSession(o.id, o.tpl, o.name, o.off, sets, 19);
  }
  const cstart = daysAgo(6); cstart.setHours(7, 0, 0, 0); const cend = new Date(cstart); cend.setMinutes(32);
  await prisma.cardioSession.upsert({ where: { id: 'demo-cardio-1' }, update: {}, create: { id: 'demo-cardio-1', userId: DEMO_USER_ID, source: 'manual', activityType: 'run', date: ymd(daysAgo(6)), startedAt: cstart, finishedAt: cend, durationSec: 1920, distanceMeters: 5200, avgPaceSec: 369, caloriesBurned: 420, title: 'Corrida matinal', status: 'completed' } });
  console.log('✅ treino: 3 fichas + 8 sessões (PR Supino 42,5kg) + cardio');

  // Eventos
  for (const e of EVENTS) {
    const d = ymd(daysAgo(-e.off));
    const data = {
      title: e.title, startDate: d, endDate: d, startTime: e.startTime, endTime: e.endTime,
      allDay: !!e.allDay, color: e.color, category: e.category, googleEventId: e.googleEventId || null,
    };
    await prisma.event.upsert({ where: { id: e.id }, update: data, create: { id: e.id, userId: DEMO_USER_ID, ...data } });
    console.log(`✅ event ${e.title} (${d} ${e.startTime})`);
  }

  console.log('\n🎉 Conta demo pronta:', EMAIL, '| id:', DEMO_USER_ID);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
