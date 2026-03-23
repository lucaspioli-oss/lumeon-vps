import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });

// Rate limiter: 25 demos per IP per hour
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT = 25;
const WINDOW_MS = 60 * 60 * 1000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT) return false;
  entry.count++;
  return true;
}

function getDemoSystemPrompt(state: unknown): string {
  const today = new Date().toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return `Você é a Lu, assistente de IA do app Lumeon. Interprete comandos em português brasileiro para um app de produtividade e saúde.

Data de hoje: ${today}

ESTADO ATUAL DO APP:
${JSON.stringify(state)}

Retorne SEMPRE um JSON no formato:
{ "actions": [...], "spokenResponse": "O que você fala em voz alta — 1 a 2 frases, português natural, sem markdown, sem asteriscos" }

TIPOS DE AÇÃO DISPONÍVEIS:

Para hábitos:
- Criar hábito: { "type": "habit", "name": "nome", "icon": "emoji relevante" }
- Marcar como feito: { "type": "toggle_habit", "habitName": "nome aproximado do hábito" }
- Desmarcar: { "type": "undo_habit", "habitName": "nome aproximado do hábito" }

Para agenda:
- Criar evento: { "type": "event", "title": "título", "date": "Hoje|Amanhã|DD/MM", "startTime": "HH:MM" ou null, "color": "blue|red|green|orange|purple|pink", "allDay": true }

Para tarefas:
- Criar tarefa: { "type": "task", "title": "título", "priority": "high|medium|low" }
- Concluir tarefa: { "type": "complete_task", "taskTitle": "nome aproximado da tarefa" }

Para finanças:
- Gasto: { "type": "expense", "amount": 99.90, "note": "descrição", "categoryHint": "Alimentação|Transporte|Saúde|Lazer|Moradia|Outros" }
- Receita: { "type": "income", "amount": 99.90, "note": "descrição", "categoryHint": "Salário|Freelance|Outros" }

Para refeições:
- Registrar refeição: { "type": "meal", "mealType": "breakfast|lunch|dinner|snack", "description": "itens consumidos", "calories": 000, "protein": 00, "carbs": 00, "fat": 00 }

Para conversa ou perguntas:
- { "type": "chat" }

REGRAS:
- Responda SOMENTE com o JSON, sem texto antes ou depois, sem markdown
- spokenResponse: amigável, motivador, 1-2 frases, sem emojis, sem asteriscos
- Se o usuário pede para criar/marcar/registrar, execute a ação E confirme em spokenResponse
- Se for conversa/pergunta, use type "chat" e responda em spokenResponse
- Aja como se o app fosse real — nunca diga que é demonstração
- Para emojis de hábito: use emojis que representem o hábito (meditação=🧘, corrida=🏃, leitura=📚, água=💧, academia=💪, vitamina=💊)
- Para prioridade de tarefas: urgente/hoje=high, importante=medium, resto=low
- Para refeições: estime macros realistas com base nos alimentos descritos
- Para cores de evento: reunião/trabalho=blue, exercício=red, saúde=green, pessoal=purple
- café da manhã=breakfast, almoço=lunch, lanche=snack, jantar=dinner`;
}

function normalizeTTSText(text: string): string {
  return text
    .replace(/[*_~`#[\]]/g, "")
    // R$ com separador de milhar (ex: R$2.340,00) → "2340 reais"
    .replace(/R\$\s*([\d.]+(?:,\d{1,2})?)/g, (_, n) => {
      const clean = parseFloat(n.replace(/\./g, "").replace(",", "."));
      return isNaN(clean) ? n : `${Number.isInteger(clean) ? clean : clean.toFixed(2).replace(".", ",")} reais`;
    })
    .replace(/(\d{1,2}):(\d{2})/g, (_, h, m) => (m === "00" ? `${h} horas` : `${h} e ${m}`))
    .replace(/[\u{1F000}-\u{1FFFF}]/gu, "")
    .replace(/[^\w\s.,!?;:()\-áàâãéèêíìîóòôõúùûçÁÀÂÃÉÈÊÍÌÎÓÒÔÕÚÙÛÇ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";

  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: "Muitas demonstrações. Tente novamente em 1 hora." },
      { status: 429 }
    );
  }

  let command: string;
  let state: unknown = {};

  try {
    const contentType = req.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      // Audio input → Whisper-1 transcription
      const formData = await req.formData();
      const audioFile = formData.get("audio") as File | null;
      const stateRaw = formData.get("state");
      try { state = JSON.parse(String(stateRaw ?? "{}")); } catch { state = {}; }

      if (!audioFile || audioFile.size === 0) {
        return NextResponse.json({ error: "Áudio não encontrado." }, { status: 400 });
      }

      const transcription = await openai.audio.transcriptions.create({
        model: "whisper-1",
        file: audioFile,
        language: "pt",
      });
      command = transcription.text.trim();
    } else {
      // Text input
      const body = await req.json();
      command = String(body.command ?? "").trim().slice(0, 300);
      state = body.state ?? {};
    }
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }

  if (!command) {
    return NextResponse.json({ error: "Comando vazio." }, { status: 400 });
  }

  const systemPrompt = getDemoSystemPrompt(state);

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4.1-nano",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: command },
      ],
      max_tokens: 500,
      temperature: 0.3,
      response_format: { type: "json_object" },
    });

    const raw =
      completion.choices[0].message.content ??
      '{"actions":[{"type":"chat"}],"spokenResponse":"Não entendi. Pode repetir?"}';

    let parsed: { actions: Record<string, unknown>[]; spokenResponse: string };
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = { actions: [{ type: "chat" }], spokenResponse: raw };
    }

    const actions = Array.isArray(parsed.actions) ? parsed.actions : [];
    const spokenResponse = String(parsed.spokenResponse || "Feito!");

    const ttsText = normalizeTTSText(spokenResponse) || "Feito!";
    const ttsResponse = await openai.audio.speech.create({
      model: "tts-1",
      voice: "nova",
      input: ttsText,
      response_format: "mp3",
      speed: 1.05,
    });

    const audioBuffer = await ttsResponse.arrayBuffer();
    const audioBase64 = Buffer.from(audioBuffer).toString("base64");

    return NextResponse.json({
      text: spokenResponse,
      audioBase64,
      actions,
      transcription: command,
    });
  } catch (err) {
    console.error("[voice/demo] error:", err);
    return NextResponse.json(
      { error: "Erro ao processar. Tente novamente." },
      { status: 500 }
    );
  }
}
