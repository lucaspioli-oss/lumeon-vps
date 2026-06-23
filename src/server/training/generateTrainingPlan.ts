import { openai } from "@/lib/openai";
import type OpenAI from "openai";
import { prisma } from "@/lib/db";
import { localeDirective, type Locale } from "@/lib/locale";
import type { TrainingOnboardingData, TrainingPlanJson } from "@/types/training";
import {
  TRAINING_GOAL_LABELS,
  TRAINING_LEVEL_LABELS,
  TRAINING_EQUIPMENT_LABELS,
  TRAINING_TYPE_LABELS,
  TRAINING_SPORT_LABELS,
  TRAINING_EQUIPMENT_ITEM_LABELS,
  MUSCLE_GROUP_LABELS,
} from "@/types/training";



function buildPrompt(input: TrainingOnboardingData, exerciseNames: string[]): string {
  const lines: string[] = [];

  lines.push(`TIPO DE TREINO: ${TRAINING_TYPE_LABELS[input.trainingType] || input.trainingType}`);
  lines.push(`OBJETIVO: ${TRAINING_GOAL_LABELS[input.goal]}`);
  lines.push(`NÍVEL: ${TRAINING_LEVEL_LABELS[input.level]}`);
  lines.push(`FREQUÊNCIA: ${input.frequency} dias por semana`);
  lines.push(`EQUIPAMENTO: ${TRAINING_EQUIPMENT_LABELS[input.equipment]}`);
  lines.push(`TEMPO POR SESSÃO: ${input.availableTime} minutos`);

  if (input.sport) {
    const sportLabel = input.sport === "outro" && input.sportCustom
      ? input.sportCustom
      : TRAINING_SPORT_LABELS[input.sport] || input.sport;
    lines.push(`ESPORTE: ${sportLabel}`);
    if (input.sportFocus) {
      const focuses = input.sportFocus.split(",");
      if (focuses.length === 1) {
        lines.push(`FOCO ESPORTIVO: ${focuses[0]}`);
      } else {
        lines.push(`FOCOS ESPORTIVOS (em ordem de prioridade):`);
        focuses.forEach((f, i) => lines.push(`  ${i + 1}. ${f}`));
      }
    }
  }

  if (input.equipmentItems && input.equipmentItems.length > 0) {
    const labels = input.equipmentItems.map(i => TRAINING_EQUIPMENT_ITEM_LABELS[i] || i);
    lines.push(`EQUIPAMENTOS DISPONÍVEIS: ${labels.join(", ")}`);
  }

  if (input.trainingHistory) {
    const histLabels: Record<string, string> = {
      nunca: "Nunca treinou",
      menos_6m: "Menos de 6 meses",
      "6m_2a": "6 meses a 2 anos",
      mais_2a: "Mais de 2 anos",
    };
    lines.push(`HISTÓRICO: ${histLabels[input.trainingHistory] || input.trainingHistory}`);
  }

  if (input.gender) lines.push(`SEXO: ${input.gender}`);
  if (input.age) lines.push(`IDADE: ${input.age} anos`);
  if (input.weightKg) lines.push(`PESO: ${input.weightKg} kg`);
  if (input.heightCm) lines.push(`ALTURA: ${input.heightCm} cm`);

  if (input.focusMuscles && input.focusMuscles.length > 0) {
    const labels = input.focusMuscles.map(m => MUSCLE_GROUP_LABELS[m] || m);
    lines.push(`FOCO MUSCULAR: ${labels.join(", ")}`);
  }

  if (input.limitations) {
    lines.push(`CONTEXTO/LIMITAÇÕES: ${input.limitations}`);
  }

  lines.push("");
  lines.push(`EXERCÍCIOS DISPONÍVEIS NO CATÁLOGO (use EXATAMENTE estes nomes):`);
  lines.push(exerciseNames.join(", "));

  return lines.join("\n");
}

const SYSTEM_PROMPT = `Você é um personal trainer especialista em prescrição de treinos. Gere um plano de treino personalizado em JSON.

REGRAS POR TIPO DE TREINO:

MUSCULAÇÃO:
- O número de templates (fichas) DEVE corresponder à frequência:
  * 2x/sem: 2 templates (Full Body A e B, alternando grupos)
  * 3x/sem: 3 templates (PPL ou Full Body ABC com variação de exercícios)
  * 4x/sem: 4 templates (Upper A / Lower A / Upper B / Lower B) ou (Peito+Tríceps / Costas+Bíceps / Pernas+Ombros / Full ou Fraco)
  * 5x/sem: 5 templates (PPL + Upper + Lower) ou (ABCDE por grupo)
  * 6x/sem: 6 templates (PPL x2 com variação — semana A e B)
- Periodização por nível:
  * INICIANTE: linear, full body ou upper/lower, 10-14 séries/grupo/semana, exercícios básicos compostos
  * INTERMEDIÁRIO: ondulada, PPL ou upper/lower com variação, 14-18 séries/grupo/semana, mix de compostos e isoladores
  * AVANÇADO: em bloco ou DUP, splits especializados, 16-22 séries/grupo/semana, técnicas avançadas (drop-set, rest-pause nas tips)
- NUNCA gere menos templates que a frequência. Se freq=4, EXATAMENTE 4 templates diferentes.
- Cada template deve ter foco diferente — NÃO repita os mesmos exercícios entre templates
- Descanso: Força 2-3min, Hipertrofia 60-90s, Resistência 30-45s

FUNCIONAL:
- Templates por frequência: 2x=2, 3x=3, 4x=4, etc.
- Varie o estilo entre templates: um dia circuito AMRAP, outro EMOM, outro for-time
- Priorize movimentos compostos (burpees, thrusters, box jumps, kettlebell swings)
- Descanso curto entre exercícios (15-30s), maior entre rounds (60-90s)
- Inclua mobilidade e aquecimento dinâmico
- INICIANTE: exercícios mais simples, menos rounds. AVANÇADO: movimentos complexos, mais volume

CALISTENIA:
- Templates por frequência (igual): 2x=2, 3x=3, 4x=4
- Agrupe por padrão: Push (empurrar) / Pull (puxar) / Legs+Core
- Use progressões adaptadas ao nível:
  * INICIANTE: flexão inclinada, australian pull-up, agachamento assistido, prancha
  * INTERMEDIÁRIO: flexão diamante, barra fixa, pistol squat negativo, L-sit no chão
  * AVANÇADO: muscle-up, front lever, planche lean, handstand push-up, dragon flag
- Inclua trabalho isométrico (holds) E dinâmico no mesmo treino
- Skills avançadas como meta progressiva

ESPORTE (complementar ao esporte principal):
- Templates por frequência (igual musculação): 2x=2, 3x=3, 4x=4, etc.
- Varie entre templates: ex. um dia força, outro explosão, outro condicionamento
- Inclua SEMPRE exercícios de prevenção de lesão (mobilidade, rotação externa, fortalecimento articular)
- INICIANTE: foque em base de força geral. AVANÇADO: exercícios esporte-específicos e pliometria avançada
Adapte o treino com base no ESPORTE e no FOCO ESPORTIVO informados:

BOXE:
- potencia_soco: Priorize rotação de core, explosão de quadril, ombros, tríceps. Inclua medicine ball throws, landmine press, Russian twists pesados
- footwork: Foque em panturrilha, agilidade lateral, pliometria de pernas (box jumps, lateral bounds), core anti-rotação
- resistencia_rounds: Circuitos metabólicos, HIIT, supersets com descanso curto, foco em ombros e core (resistência muscular)
- geral: Misture força de membros superiores, core rotacional, pliometria e condicionamento

MUAY THAI:
- chutes_potencia: Priorize glúteos, quadríceps, abdutores, core rotacional. Inclua agachamento unilateral, hip thrusts, rotação com cabo
- clinch_forca: Foque em costas, bíceps, neck, core isométrico. Inclua remadas, farmer walks, exercícios de grip
- resistencia_rounds: Similar ao boxe mas com mais foco em pernas (chutes cansam). Circuitos HIIT com agachamentos
- geral: Força de pernas + core rotacional + resistência de ombros + condicionamento

JIU-JITSU:
- grip_forca: Priorize antebraços, costas, bíceps. Inclua dead hangs, farmer walks, remadas com pegada grossa, exercícios de grip
- explosao_guard: Foque em quadril (hip escapes), glúteos, explosão (kettlebell swings, box jumps), core forte
- resistencia_rolar: Circuitos de resistência muscular, foco em pushing/pulling endurance, core isométrico (planks longos)
- geral: Grip + explosão de quadril + core + resistência muscular geral

MMA:
- striking_power: Combine regras de boxe (rotação, core, ombros) com pernas explosivas para chutes
- wrestling_forca: Foque em força de puxar (costas, bíceps), pressão (peito, ombros), neck, core, pernas fortes
- cardio_mma: Circuitos metabólicos intensos alternando membros superiores e inferiores, simulando rounds de 5 min
- geral: Programa completo: força, explosão, wrestling, condicionamento

FUTEBOL:
- aceleracao: Priorize sprints, pliometria (box jumps, bounds), glúteos, quadríceps, panturrilha. Inclua exercícios unilaterais
- forca_pernas: Agachamento, leg press, stiff, Bulgarian split squat. Volume alto em pernas, manutenção de tronco
- resistencia_campo: Circuitos de resistência muscular + cardio, foco em pernas e core, descanso curto
- geral: Explosão de pernas + core estável + resistência + prevenção (isquiotibiais, tornozelo)

BASQUETE:
- salto_explosao: Pliometria avançada (depth jumps, box jumps altos), agachamento, power clean. Foco em quadríceps, glúteos, panturrilha
- agilidade_lateral: Exercícios laterais, abdutores/adutores, core anti-rotação, agilidade de pés
- resistencia_quadra: Circuitos intervalados, resistência de pernas, core, ombros
- geral: Impulsão vertical + agilidade + core + resistência

NATAÇÃO:
- forca_bracos: Priorize dorsal, ombros, tríceps. Inclua pulldowns, remadas, extensão de tríceps, rotação interna/externa
- core_rotacao: Foque em core rotacional e anti-rotação, oblíquos, estabilização de ombro
- resistencia_agua: Resistência muscular de membros superiores, circuitos com descanso curto, foco em dorsal e ombros
- geral: Dorsal + ombros + core rotacional + flexibilidade

TÊNIS:
- potencia_raquete: Foque em core rotacional, ombro dominante, antebraço, tríceps. Inclua medicine ball throws, rotação com cabo
- agilidade_quadra: Pliometria lateral, panturrilha, quadríceps, exercícios de mudança de direção
- resistencia_sets: Resistência de ombros e pernas, circuitos moderados, foco em recuperação entre sets
- geral: Core rotacional + pernas ágeis + ombro resistente + condicionamento

Se o FOCO ESPORTIVO não for informado ou for "geral", use a abordagem "geral" do esporte correspondente.
Se houver MÚLTIPLOS FOCOS, o primeiro é a prioridade principal (mais volume/ênfase), os seguintes recebem atenção secundária. Combine as regras dos focos selecionados, priorizando o primeiro.

TREINO EM CASA:
- Templates por frequência: 2x=2, 3x=3, 4x=4, etc.
- Use SOMENTE exercícios possíveis com o equipamento listado
- Se não tem equipamento: peso corporal puro (flexões, agachamentos, prancha, etc.)
- Varie entre templates: ex. Upper / Lower, ou Push+Core / Pull+Legs
- Mantenha treinos compactos (30-45min ideal, muita gente em casa tem menos foco)
- INICIANTE: exercícios básicos, mais descanso. AVANÇADO: variações difíceis, supersets

REGRAS IMPORTANTES:
- NÚMERO DE TEMPLATES = FREQUÊNCIA SEMANAL (se freq=4, gere EXATAMENTE 4 templates diferentes)
- Use SOMENTE exercícios do catálogo fornecido (nomes EXATOS)
- Se o usuário tem limitações/lesões, ADAPTE os exercícios (substitua por alternativas seguras e mencione nas tips)
- Cada ficha deve durar aproximadamente o tempo disponível informado
- Inclua aquecimento específico nas tips de cada exercício quando relevante
- Grupos musculares com foco devem ter mais volume (séries adicionais)
- Cada template deve ter exercícios DIFERENTES dos outros — evite repetição entre fichas
- O weeklySchedule deve distribuir os templates de forma equilibrada na semana

Responda SOMENTE com o JSON, sem texto antes ou depois.

SCHEMA DO JSON:
{
  "meta": {
    "goalLabel": "string (objetivo em português)",
    "frequency": "number (dias por semana)",
    "levelLabel": "string (nível em português)",
    "periodization": "string (tipo de periodização escolhida)",
    "generatedAtISO": "string (ISO timestamp)",
    "disclaimer": "string (aviso de que é recomendação geral, consulte um profissional)"
  },
  "templates": [
    {
      "label": "string (A, B, C, D, etc)",
      "name": "string (ex: Peito e Tríceps)",
      "description": "string (breve descrição do foco)",
      "exercises": [
        {
          "exerciseName": "string (EXATAMENTE do catálogo)",
          "muscleGroup": "string",
          "sets": "number",
          "reps": "string (ex: '8-12', '12', 'até falha')",
          "restSec": "number",
          "tips": "string (dica de execução ou adaptação)",
          "substitutions": ["string (2-3 alternativas do catálogo)"]
        }
      ]
    }
  ],
  "weeklySchedule": [
    { "day": "string (segunda, terça, etc)", "templateLabel": "string ou null para descanso" }
  ],
  "guidelines": ["string (5-8 orientações gerais)"],
  "progressionTips": ["string (3-5 dicas de progressão de carga)"]
}`;

interface GenerateResult {
  plan: TrainingPlanJson;
  inputTokens: number;
  outputTokens: number;
}

export async function generateTrainingPlan(
  input: TrainingOnboardingData,
  locale: Locale = "pt"
): Promise<GenerateResult> {
  // Fetch exercise catalog for the prompt
  const exercises = await prisma.exercise.findMany({
    where: { isGlobal: true },
    select: { name: true },
    orderBy: { muscleGroup: "asc" },
  });
  const exerciseNames = exercises.map(e => e.name);

  const userPrompt = buildPrompt(input, exerciseNames);

  let plan: TrainingPlanJson | null = null;
  let totalInput = 0;
  let totalOutput = 0;

  for (let attempt = 0; attempt < 2; attempt++) {
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: "system", content: SYSTEM_PROMPT + localeDirective(locale) },
      { role: "user", content: userPrompt },
    ];

    if (attempt === 1) {
      messages.push({
        role: "user",
        content: "A resposta anterior não foi um JSON válido. Responda SOMENTE com o JSON, sem markdown, sem ```json, sem texto.",
      });
    }

    const completion = await openai.chat.completions.create({
      model: "gpt-4.1-nano",
      messages,
      response_format: { type: "json_object" },
      temperature: 0.7,
      max_tokens: 4000,
    });

    totalInput += completion.usage?.prompt_tokens ?? 0;
    totalOutput += completion.usage?.completion_tokens ?? 0;

    const content = completion.choices[0]?.message?.content;
    if (!content) continue;

    try {
      const parsed = JSON.parse(content);
      if (parsed.meta && parsed.templates && Array.isArray(parsed.templates)) {
        plan = parsed as TrainingPlanJson;
        break;
      }
    } catch {
      continue;
    }
  }

  if (!plan) {
    throw new Error("Não foi possível gerar o plano de treino. Tente novamente.");
  }

  return {
    plan,
    inputTokens: totalInput,
    outputTokens: totalOutput,
  };
}

export async function createTemplatesFromPlan(
  userId: string,
  plan: TrainingPlanJson
): Promise<string[]> {
  const templateIds: string[] = [];

  // Build exercise name → id map
  const allExerciseNames = plan.templates.flatMap(t =>
    t.exercises.map(e => e.exerciseName)
  );
  const uniqueNames = [...new Set(allExerciseNames)];

  const exercises = await prisma.exercise.findMany({
    where: {
      name: { in: uniqueNames },
      isGlobal: true,
    },
    select: { id: true, name: true },
  });
  const nameToId = new Map(exercises.map(e => [e.name, e.id]));

  // Delete existing AI-generated templates for this user
  await prisma.workoutTemplate.updateMany({
    where: { userId, isAiGenerated: true },
    data: { isActive: false },
  });

  for (let i = 0; i < plan.templates.length; i++) {
    const tpl = plan.templates[i];

    const template = await prisma.workoutTemplate.create({
      data: {
        userId,
        name: tpl.name,
        label: tpl.label,
        description: tpl.description,
        position: i,
        isAiGenerated: true,
        exercises: {
          create: tpl.exercises
            .filter(ex => nameToId.has(ex.exerciseName))
            .map((ex, j) => ({
              exerciseId: nameToId.get(ex.exerciseName)!,
              position: j,
              targetSets: ex.sets,
              targetReps: ex.reps,
              targetRestSec: ex.restSec,
              notes: ex.tips || null,
              substitutions: ex.substitutions?.length ? ex.substitutions : undefined,
            })),
        },
      },
    });

    templateIds.push(template.id);
  }

  return templateIds;
}

export async function adjustTrainingPlan(
  userId: string,
  currentPlan: TrainingPlanJson,
  adjustmentText: string,
  locale: Locale = "pt"
): Promise<GenerateResult> {
  const exercises = await prisma.exercise.findMany({
    where: { isGlobal: true },
    select: { name: true },
    orderBy: { muscleGroup: "asc" },
  });
  const exerciseNames = exercises.map(e => e.name);

  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT + localeDirective(locale) },
    {
      role: "user",
      content: `PLANO ATUAL:\n${JSON.stringify(currentPlan, null, 2)}\n\nEXERCÍCIOS DISPONÍVEIS: ${exerciseNames.join(", ")}\n\nAJUSTE SOLICITADO: ${adjustmentText}\n\nGere o plano COMPLETO ajustado no mesmo formato JSON.`,
    },
  ];

  const completion = await openai.chat.completions.create({
    model: "gpt-4.1-nano",
    messages,
    response_format: { type: "json_object" },
    temperature: 0.7,
    max_tokens: 4000,
  });

  const content = completion.choices[0]?.message?.content;
  if (!content) {
    throw new Error("Falha ao ajustar o plano.");
  }

  const plan = JSON.parse(content) as TrainingPlanJson;

  return {
    plan,
    inputTokens: completion.usage?.prompt_tokens ?? 0,
    outputTokens: completion.usage?.completion_tokens ?? 0,
  };
}
