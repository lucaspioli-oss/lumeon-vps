/**
 * Geração de plano de estudos por IA (Fase 4).
 *
 * Mesma stack do plano de treino: OpenAI gpt-4.1-nano em JSON mode. Função pura
 * de I/O — recebe o input do wizard e devolve a estrutura do plano + tokens
 * consumidos (para `logAiUsage`). A persistência fica na rota.
 */

import { openai } from "@/lib/openai";
import type OpenAI from "openai";
import type { StudyWizardInput, GeneratedStudyPlan, StudentType, PlanLevel } from "@/types/estudos";

const STUDENT_TYPE_LABELS: Record<StudentType, string> = {
  vestibular: "Vestibular / ENEM",
  concurso: "Concurso público",
  faculdade: "Faculdade / universitário",
  escola: "Escola / ensino médio",
  livre: "Estudo livre / autodidata",
};

const LEVEL_LABELS: Record<PlanLevel, string> = {
  scratch: "começando do zero",
  reviewing: "revisando o conteúdo",
  final_stretch: "reta final (prova próxima)",
};

const SYSTEM_PROMPT = `Você é um especialista brasileiro em planejamento de estudos (vestibulares, concursos, faculdade e ensino médio).
Sua tarefa é montar um plano de estudos realista e adaptado ao perfil do estudante.

Responda SOMENTE com um objeto JSON válido (sem markdown, sem comentários) no formato:
{
  "title": "string — nome curto do plano (ex: 'ENEM 2026')",
  "strategy": "string — 2 a 4 frases com a estratégia geral, considerando o tempo disponível e a proximidade da prova",
  "subjects": [
    {
      "name": "string — nome da matéria",
      "weight": "number 1-5 — prioridade (matérias que mais caem/pesam recebem 4-5)",
      "difficulty": "number 1-5 — dificuldade percebida (use as dificuldades informadas)",
      "topics": ["string — principais tópicos/assuntos dessa matéria (5 a 12 itens)"]
    }
  ],
  "cycleOrder": ["string — nomes das matérias na ordem do ciclo de estudos, intercalando para não repetir a mesma área em sequência"]
}

Regras:
- Para Vestibular/ENEM, use as matérias clássicas do exame e seus tópicos reais.
- Para Concurso, se houver edital, extraia as disciplinas e tópicos dele; senão use as disciplinas informadas.
- Para Faculdade/Escola, use as matérias informadas pelo estudante.
- Dê mais peso e mais presença no ciclo às matérias de maior peso e às que o estudante tem dificuldade.
- Seja realista com a quantidade de matérias para o tempo semanal disponível.`;

/** Ajuste sobre um rascunho já gerado ("refaz priorizando X"). */
export interface StudyPlanAdjust {
  instruction: string;
  previousPlan: GeneratedStudyPlan;
}

function buildUserPrompt(input: StudyWizardInput, adjust?: StudyPlanAdjust): string {
  const lines: string[] = [];
  lines.push(`PERFIL: ${STUDENT_TYPE_LABELS[input.studentType]}`);
  lines.push(`OBJETIVO: ${input.goal}`);
  if (input.targetDate) lines.push(`DATA DA PROVA/META: ${input.targetDate}`);
  lines.push(`MOMENTO: ${LEVEL_LABELS[input.level]}`);
  lines.push(`TEMPO DISPONÍVEL: ${input.weeklyHours}h por semana`);
  if (input.studyDays?.length) lines.push(`DIAS DE ESTUDO: ${input.studyDays.join(", ")}`);
  if (input.subjects?.length) lines.push(`MATÉRIAS INFORMADAS: ${input.subjects.join(", ")}`);
  if (input.weakSubjects?.length) lines.push(`DIFICULDADES (dar mais peso): ${input.weakSubjects.join(", ")}`);
  if (input.editalText) lines.push(`EDITAL (extraia disciplinas e tópicos):\n${input.editalText.slice(0, 4000)}`);
  if (adjust) {
    lines.push(
      `\nPLANO ANTERIOR (ajuste-o conforme a instrução, mantendo o que não foi pedido para mudar):\n${JSON.stringify(adjust.previousPlan)}`,
    );
    lines.push(`INSTRUÇÃO DE AJUSTE DO ESTUDANTE: ${adjust.instruction.slice(0, 500)}`);
  }
  return lines.join("\n");
}

function isValid(plan: unknown): plan is GeneratedStudyPlan {
  if (!plan || typeof plan !== "object") return false;
  const p = plan as Record<string, unknown>;
  return (
    typeof p.title === "string" &&
    Array.isArray(p.subjects) &&
    p.subjects.length > 0 &&
    p.subjects.every((s) => s && typeof s === "object" && typeof (s as Record<string, unknown>).name === "string")
  );
}

export async function generateStudyPlan(
  input: StudyWizardInput,
  adjust?: StudyPlanAdjust,
): Promise<{
  plan: GeneratedStudyPlan;
  inputTokens: number;
  outputTokens: number;
}> {
  const userPrompt = buildUserPrompt(input, adjust);
  let totalInput = 0;
  let totalOutput = 0;
  let plan: GeneratedStudyPlan | null = null;

  for (let attempt = 0; attempt < 2 && !plan; attempt++) {
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ];
    if (attempt === 1) {
      messages.push({
        role: "user",
        content: "A resposta anterior não foi um JSON válido. Responda SOMENTE com o JSON pedido, sem markdown.",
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
      if (isValid(parsed)) {
        plan = parsed;
        break;
      }
    } catch {
      continue;
    }
  }

  if (!plan) {
    throw new Error("Não foi possível gerar o plano de estudos. Tente novamente.");
  }

  // Sanitiza pesos/dificuldades para o range 1-5
  plan.subjects = plan.subjects.map((s) => ({
    ...s,
    weight: Math.min(5, Math.max(1, Math.round(s.weight ?? 3))),
    difficulty: Math.min(5, Math.max(1, Math.round(s.difficulty ?? 3))),
    topics: Array.isArray(s.topics) ? s.topics.filter((t) => typeof t === "string").slice(0, 20) : [],
  }));

  return { plan, inputTokens: totalInput, outputTokens: totalOutput };
}
