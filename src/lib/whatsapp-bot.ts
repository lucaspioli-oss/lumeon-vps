import { proto } from "@whiskeysockets/baileys";
import { prisma } from "@/lib/db";
import { isAgentAdminPhone, tryForwardToAgent } from "@/lib/agent-bridge";
import { sendMessageToJid, downloadAudio, downloadImage } from "@/lib/whatsapp";
import { analyzePhoto, type PhotoAnalysisResult, type AnalyzedMealData, type AnalyzedReceiptData } from "@/server/whatsapp/analyze-photo";
import { getUserContext, getSystemPrompt, generateTextResponse, resolveWeekdayInActions, resolveRelativeDateInActions } from "@/lib/user-context";
import { getActiveDate, getServerDate, getServerYesterday } from "@/lib/server-date";
import { calculateLevel } from "@/lib/levels";
import { REWARDS, getStreakMultiplier } from "@/lib/constants";
import { getRecentHistory, saveMessages } from "@/lib/lu-history";
import { logAiUsage, calculateNanoCostCents, calculateWhisperCostCents, calculateChatCostCents } from "@/lib/ai-usage";
import { isAdmin } from "@/lib/admin";
import { logAudit } from "@/lib/audit";
import { toFile } from "openai";
import { openai } from "@/lib/openai";
import { tryHandleFinanceCommand } from "@/lib/whatsapp-finance-commands";
import {
  applyTransactionEffect,
  getDefaultBankAccountId,
  shouldAutoCreateCategory,
} from "@/lib/finance-engine";
import { estimateFromText } from "@/server/meals/estimateFromText";
import { runShadowComparison } from "@/server/whatsapp-v2/shadow";
import { isV2EnabledFor } from "@/server/whatsapp-v2/router";
import { processMessageV2 } from "@/server/whatsapp-v2/orchestrator";
import { recordStudySession } from "@/server/estudos/record-session";
import { computeStudyQueue, startOfWeekBrt, computeStreakDays } from "@/server/estudos/cycle-core";
import type { SessionKind } from "@/types/estudos";

// Per-user message queue with debounce for multi-message support
interface UserQueue {
  texts: string[];
  pendingTranscriptions: number;
  timer: ReturnType<typeof setTimeout> | null;
  processing: boolean;
  jid: string;
  userId: string | null;
}
const queues = new Map<string, UserQueue>();
const DEBOUNCE_MS = 3000; // Wait 3s of silence before processing batch

// Pending delete confirmations — keyed by userId
interface PendingDeletion {
  type: "delete_habit" | "delete_event" | "delete_transaction";
  resolvedId: string;
  resolvedName: string;
  expiresAt: number;
}
const pendingDeletions = new Map<string, PendingDeletion>();

// Deep link discreto para a tela de finanças — fecha o loop bot → app.
const FINANCE_LINK = "\n👉 lumeonapp.com/finance";

// Pending photo confirmations — keyed by userId (meal or receipt from photo)
interface PendingMealPhoto {
  kind: "meal";
  imageBase64: string;
  meal: import("@/server/whatsapp/analyze-photo").AnalyzedMealData;
  expiresAt: number;
}
interface PendingReceiptPhoto {
  kind: "receipt";
  imageBase64: string;
  receipt: import("@/server/whatsapp/analyze-photo").AnalyzedReceiptData;
  expiresAt: number;
}
type PendingPhotoConfirmation = PendingMealPhoto | PendingReceiptPhoto;
const pendingPhotoConfirmations = new Map<string, PendingPhotoConfirmation>();
const PHOTO_CONFIRM_TTL_MS = 5 * 60 * 1000; // 5 minutos
const MAX_REFINEMENTS = 3;

// Dedup: track processed message IDs to prevent reprocessing on reconnect/history sync
const processedMessageIds = new Set<string>();
const MAX_PROCESSED_IDS = 500;

function wasAlreadyProcessed(msgId: string): boolean {
  if (processedMessageIds.has(msgId)) return true;
  processedMessageIds.add(msgId);
  // Cleanup oldest entries when set gets too large
  if (processedMessageIds.size > MAX_PROCESSED_IDS) {
    const iter = processedMessageIds.values();
    for (let i = 0; i < 200; i++) {
      const val = iter.next().value;
      if (val) processedMessageIds.delete(val);
    }
  }
  return false;
}

// F7: ignora mensagens muito antigas (history sync após reconexão) — evita reprocessar
const MAX_MSG_AGE_S = 5 * 60; // 5min

export async function handleIncomingMessage(msg: proto.IWebMessageInfo, jid: string) {
  const phone = jid.replace("@s.whatsapp.net", "");
  if (!phone || phone.length < 10) return;

  // F7: descarta mensagens com timestamp muito antigo (Baileys reenvia history)
  const msgTimestamp = Number(msg.messageTimestamp || 0);
  if (msgTimestamp > 0) {
    const nowS = Math.floor(Date.now() / 1000);
    const ageS = nowS - msgTimestamp;
    if (ageS > MAX_MSG_AGE_S) {
      console.log(`[whatsapp-bot] Skipping stale message from ${phone} (age ${ageS}s > ${MAX_MSG_AGE_S}s)`);
      return;
    }
  }

  console.log(`[whatsapp-bot] Message received from ${phone}`);

  // Initialize queue for this user if needed
  if (!queues.has(phone)) {
    queues.set(phone, {
      texts: [],
      pendingTranscriptions: 0,
      timer: null,
      processing: false,
      jid,
      userId: null,
    });
  }

  const queue = queues.get(phone)!;
  queue.jid = jid;

  // Extract text or start audio transcription
  const text = extractText(msg);
  const audioMsg = msg.message?.audioMessage;
  const imageMsg = msg.message?.imageMessage;

  // Dedup: only check AFTER confirming message has content (text/audio/image)
  // This prevents blocking retries of messages that failed to decrypt on first attempt
  const msgId = msg.key?.id;
  const hasContent = (text && text.trim().length > 0) || audioMsg || imageMsg;
  if (hasContent && msgId && wasAlreadyProcessed(msgId)) {
    console.log(`[whatsapp-bot] Skipping duplicate message ${msgId} from ${phone}`);
    return;
  }

  // Agent bridge: mensagens do administrador podem ser desviadas para o
  // Agent Gateway ("modo agente"). Se o gateway tratar, paramos aqui; se
  // estiver em modo lumeon (ou fora do ar), o fluxo normal continua.
  if (hasContent && isAgentAdminPhone(phone)) {
    const kind = text && text.trim().length > 0 ? "text" : audioMsg ? "audio" : "image";
    const handledByAgent = await tryForwardToAgent(phone, text?.trim() || "", kind);
    if (handledByAgent) return;
  }

  if (text && text.trim().length > 0) {
    // Text message — add immediately to queue
    queue.texts.push(text.trim());
    resetDebounce(phone);
  } else if (imageMsg) {
    // Image message — estimate meal from photo
    handlePhotoEstimate(msg, phone, queue, imageMsg.caption || undefined).catch((err) => {
      console.error("[whatsapp-bot] Photo estimate error:", err);
    });
  } else if (audioMsg) {
    // Audio message — transcribe in background, add to queue when done
    queue.pendingTranscriptions++;
    transcribeAndQueue(msg, phone).catch((err) => {
      console.error("[whatsapp-bot] Transcription pipeline error:", err);
      queue.pendingTranscriptions = Math.max(0, queue.pendingTranscriptions - 1);
      resetDebounce(phone);
    });
  } else {
    // Mensagens de protocolo interno (reações, distribuição de chave, etc.) — ignorar silenciosamente
    const m = msg.message;
    const isProtocol = !m || !!(
      m.protocolMessage ||
      m.reactionMessage ||
      m.senderKeyDistributionMessage ||
      m.pollUpdateMessage ||
      m.keepInChatMessage ||
      m.messageContextInfo
    );

    if (!isProtocol) {
      // Provavelmente falha de descriptografia (Bad MAC) ou tipo de mídia não suportado
      console.log(`[whatsapp-bot] Unreadable message from ${phone} (decrypt error or unsupported type)`);
      // Busca usuário e avisa para reenviar
      const uid = queue.userId;
      const lookupAndRespond = async () => {
        let userId = uid;
        if (!userId) {
          const settings = await prisma.settings.findFirst({
            where: { whatsappPhone: { in: [`+${phone}`, phone] }, whatsappVerified: true },
            select: { userId: true },
          });
          userId = settings?.userId ?? null;
        }
        if (userId) {
          await sendMessageToJid(
            queue.jid,
            "Não consegui ler sua mensagem 😕\nSe enviou um áudio, tente reenviar. Se enviou uma imagem ou documento, envie como texto por enquanto."
          );
        }
      };
      lookupAndRespond().catch((err) => console.error("[whatsapp-bot] Error sending unreadable fallback:", err));
    } else {
      console.log(`[whatsapp-bot] Protocol/reaction message from ${phone}, ignoring`);
    }
  }
}

async function transcribeAndQueue(msg: proto.IWebMessageInfo, phone: string) {
  const queue = queues.get(phone);
  if (!queue) return;

  try {
    const buffer = await downloadAudio(msg);
    const audioSeconds = msg.message?.audioMessage?.seconds ?? 10; // fallback 10s
    const file = await toFile(new Blob([buffer]), "audio.ogg");
    console.log(`[whatsapp-bot] Transcribing audio (${audioSeconds}s) from ${phone}...`);
    const transcription = await openai.audio.transcriptions.create({
      file,
      model: "whisper-1",
      language: "pt",
    });
    const text = transcription.text?.trim();
    if (text && text.length > 0) {
      queue.texts.push(text);
      console.log(`[whatsapp-bot] Transcribed (${audioSeconds}s) from ${phone}: "${text.slice(0, 80)}"`);
    } else {
      console.log(`[whatsapp-bot] Transcription empty from ${phone} (${audioSeconds}s)`);
    }

    // Log Whisper cost — resolve userId on-the-fly se ainda não estiver no queue
    let userId = queue.userId;
    if (!userId) {
      const settings = await prisma.settings.findFirst({
        where: { whatsappPhone: { in: [`+${phone}`, phone] }, whatsappVerified: true },
        select: { userId: true },
      });
      userId = settings?.userId ?? null;
      if (userId) queue.userId = userId; // cache no queue
    }
    if (userId) {
      logAiUsage({
        userId,
        type: "voice_transcribe",
        inputTokens: 0,
        outputTokens: 0,
        costCentsOverride: calculateWhisperCostCents(audioSeconds),
        metadata: { source: "whatsapp", audioSeconds },
      }).catch(() => {});
    }
  } catch (err) {
    console.error("[whatsapp-bot] Audio transcription error:", err);
  } finally {
    queue.pendingTranscriptions = Math.max(0, queue.pendingTranscriptions - 1);
    resetDebounce(phone);
  }
}

function formatMealPreview(meal: AnalyzedMealData): string {
  const labels: Record<string, string> = {
    breakfast: "café da manhã",
    lunch: "almoço",
    dinner: "jantar",
    snack: "lanche",
  };
  const typeHint = meal.suggestedMealType
    ? `como ${labels[meal.suggestedMealType] || "refeição"}`
    : "(diga se é café da manhã, almoço, jantar ou lanche)";

  const lines: string[] = [];
  lines.push(`🍽️ Identifiquei sua refeição ${typeHint}:`);
  lines.push("");
  for (const it of meal.items) {
    const portion = it.portion ? ` (${it.portion})` : "";
    const cal = it.caloriesKcal ? ` — ${it.caloriesKcal} kcal` : "";
    lines.push(`• ${it.name}${portion}${cal}`);
  }
  lines.push("");
  lines.push(
    `📊 Total: ${meal.totals.caloriesKcal} kcal · ${meal.totals.proteinG}g prot · ${meal.totals.carbsG}g carb · ${meal.totals.fatG}g gord`,
  );
  lines.push("");
  lines.push(
    "Confirma o registro? Responda *sim* / *não*, ou me diga o que ajustar (ex: \"tira a salada\", \"é jantar\", \"sem o pão\").",
  );
  return lines.join("\n");
}

function formatReceiptPreview(receipt: AnalyzedReceiptData): string {
  const lines: string[] = [];
  const docLabels: Record<string, string> = {
    extrato: "📄 Extrato",
    cupom_fiscal: "🧾 Cupom fiscal",
    comprovante: "💳 Comprovante",
    fatura: "📑 Fatura",
    outro: "📄 Comprovante",
  };
  const header = receipt.documentType ? docLabels[receipt.documentType] : "🧾 Comprovante";
  lines.push(`${header} identificado:`);
  lines.push("");
  if (receipt.merchant) lines.push(`🏪 ${receipt.merchant}`);
  if (receipt.date) lines.push(`📅 ${receipt.date}`);
  lines.push(`💰 Total: R$ ${receipt.totalAmount.toFixed(2).replace(".", ",")}`);
  if (receipt.categoryHint) lines.push(`🏷️ Categoria sugerida: ${receipt.categoryHint}`);
  if (receipt.paymentMethod) lines.push(`💳 Pagamento: ${receipt.paymentMethod}`);

  if (receipt.items.length > 0 && receipt.items.length <= 8) {
    lines.push("");
    lines.push("Itens:");
    for (const it of receipt.items) {
      lines.push(`• ${it.description} — R$ ${it.amount.toFixed(2).replace(".", ",")}`);
    }
  } else if (receipt.items.length > 8) {
    lines.push("");
    lines.push(`Itens: ${receipt.items.length} (resumo)`);
  }

  lines.push("");
  lines.push(
    "Registro como despesa? Responda *sim* / *não*, ou ajuste (ex: \"categoria é transporte\", \"data foi ontem\", \"valor é 47,90\").",
  );
  return lines.join("\n");
}

async function resolveUserIdForPhone(phone: string, queue: UserQueue): Promise<string | null> {
  if (queue.userId) return queue.userId;
  const settings = await prisma.settings.findFirst({
    where: { whatsappPhone: { in: [`+${phone}`, phone] }, whatsappVerified: true },
    select: { userId: true },
  });
  const userId = settings?.userId ?? null;
  if (userId) queue.userId = userId;
  return userId;
}

async function handlePhotoEstimate(
  msg: proto.IWebMessageInfo,
  phone: string,
  queue: UserQueue,
  caption: string | undefined,
) {
  const jid = queue.jid;
  let userId: string | null = null;
  try {
    userId = await resolveUserIdForPhone(phone, queue);
    if (!userId) {
      console.log(`[whatsapp-bot] Photo from unverified phone ${phone}, ignoring`);
      return;
    }

    // Bloqueia past_due (mesma regra do fluxo de texto)
    const userPlan = await prisma.user.findUnique({
      where: { id: userId },
      select: { planStatus: true, name: true },
    });
    if (userPlan?.planStatus === "past_due") {
      const firstName = userPlan.name?.split(" ")[0] || "Oi";
      await sendMessageToJid(
        jid,
        `${firstName}, seu acesso ao Lumeon está pausado. Atualize seu pagamento em https://lumeonapp.com/assinatura para continuar.`,
      );
      return;
    }

    const buffer = await downloadImage(msg);
    if (!buffer || buffer.length === 0) {
      await sendMessageToJid(jid, "Não consegui baixar a imagem. Tenta reenviar? 🙏");
      return;
    }
    const imageBase64 = buffer.toString("base64");
    console.log(`[whatsapp-bot] Analyzing photo from ${phone} (${Math.round(buffer.length / 1024)}KB)`);

    const analysis = await analyzePhoto({ imageBase64, caption });

    // Log custo
    logAiUsage({
      userId,
      type: "whatsapp_process",
      inputTokens: analysis.usage.inputTokens,
      outputTokens: analysis.usage.outputTokens,
      costCentsOverride: calculateNanoCostCents(analysis.usage.inputTokens, analysis.usage.outputTokens),
      metadata: { source: "whatsapp", channel: "photo", kind: analysis.kind },
    }).catch(() => {});

    await dispatchPhotoAnalysis(userId, jid, imageBase64, analysis);
  } catch (err) {
    console.error("[whatsapp-bot] handlePhotoEstimate error:", err);
    try {
      await sendMessageToJid(jid, "Não consegui processar a imagem agora. Tenta reenviar em alguns segundos? 🙏");
    } catch {}
  }
}

async function dispatchPhotoAnalysis(
  userId: string,
  jid: string,
  imageBase64: string,
  analysis: PhotoAnalysisResult,
) {
  if (analysis.kind === "meal" && analysis.meal) {
    pendingPhotoConfirmations.set(userId, {
      kind: "meal",
      imageBase64,
      meal: analysis.meal,
      expiresAt: Date.now() + PHOTO_CONFIRM_TTL_MS,
    });
    await sendMessageToJid(jid, formatMealPreview(analysis.meal));
    return;
  }
  if (analysis.kind === "receipt" && analysis.receipt) {
    pendingPhotoConfirmations.set(userId, {
      kind: "receipt",
      imageBase64,
      receipt: analysis.receipt,
      expiresAt: Date.now() + PHOTO_CONFIRM_TTL_MS,
    });
    await sendMessageToJid(jid, formatReceiptPreview(analysis.receipt));
    return;
  }
  // other
  const reason = analysis.reasoning ? ` (${analysis.reasoning})` : "";
  await sendMessageToJid(
    jid,
    `Recebi sua foto, mas não consegui identificar como refeição nem comprovante${reason}. 🤔\nSe for uma refeição, me manda uma legenda descrevendo (ex: "almoço") junto da foto. Se for outra coisa, me conta o que era!`,
  );
}

const CONFIRM_REGEX = /^(sim|confirma|confirmo|s|yes|pode|bora|isso|isso mesmo|ok|pode ser|manda|registra|fechou|certo|positivo|salva)$/i;
const CANCEL_REGEX = /^(n[aã]o|nao|cancela|nope|deixa|para|negativo|esquece|nada n[aã]o|nada nao)$/i;

function inferMealTypeFromText(text: string): "breakfast" | "lunch" | "dinner" | "snack" | null {
  const t = text.toLowerCase();
  if (/(caf[ée] da manh[aã]|caf[ée] da manha|breakfast)/i.test(t)) return "breakfast";
  if (/(almo[cç]o|lunch)/i.test(t)) return "lunch";
  if (/(jantar|dinner|janta)/i.test(t)) return "dinner";
  if (/(lanche|snack|petisco|merenda)/i.test(t)) return "snack";
  return null;
}

async function handlePendingPhotoText(
  userId: string,
  jid: string,
  mergedText: string,
  pending: PendingPhotoConfirmation,
): Promise<boolean> {
  const normalized = mergedText.toLowerCase().trim();

  if (CONFIRM_REGEX.test(normalized)) {
    pendingPhotoConfirmations.delete(userId);
    const result = await executePendingPhoto(userId, pending);
    await sendMessageToJid(jid, result);
    prisma.settings.updateMany({ where: { userId }, data: { activityVersion: { increment: 1 } } }).catch(() => {});
    saveMessages({ userId, channel: "whatsapp", userMessage: mergedText, assistantMessage: result, actions: null }).catch(() => {});
    return true;
  }

  if (CANCEL_REGEX.test(normalized)) {
    pendingPhotoConfirmations.delete(userId);
    const msg = pending.kind === "meal" ? "Ok, refeição não registrada! ✅" : "Ok, comprovante descartado! ✅";
    await sendMessageToJid(jid, msg);
    saveMessages({ userId, channel: "whatsapp", userMessage: mergedText, assistantMessage: msg, actions: null }).catch(() => {});
    return true;
  }

  // Atalho para refeição: usuário só informou o mealType
  if (pending.kind === "meal") {
    const inferredType = inferMealTypeFromText(mergedText);
    if (inferredType && mergedText.trim().split(/\s+/).length <= 4) {
      pending.meal.suggestedMealType = inferredType;
      pending.expiresAt = Date.now() + PHOTO_CONFIRM_TTL_MS;
      pendingPhotoConfirmations.set(userId, pending);
      const labels: Record<string, string> = { breakfast: "café da manhã", lunch: "almoço", dinner: "jantar", snack: "lanche" };
      const reply = `Anotado como ${labels[inferredType]}. Confirma o registro? Responda *sim* ou *não*.`;
      await sendMessageToJid(jid, reply);
      saveMessages({ userId, channel: "whatsapp", userMessage: mergedText, assistantMessage: reply, actions: null }).catch(() => {});
      return true;
    }
  }

  // Refinamento: re-roda analyze-photo com hint
  try {
    const refined = await analyzePhoto({
      imageBase64: pending.imageBase64,
      refinementHint: mergedText,
    });

    logAiUsage({
      userId,
      type: "whatsapp_process",
      inputTokens: refined.usage.inputTokens,
      outputTokens: refined.usage.outputTokens,
      costCentsOverride: calculateNanoCostCents(refined.usage.inputTokens, refined.usage.outputTokens),
      metadata: { source: "whatsapp", channel: "photo", kind: refined.kind, refinement: true },
    }).catch(() => {});

    if (refined.kind !== pending.kind || (!refined.meal && !refined.receipt)) {
      // O ajuste mudou tudo — descarta e remete classificação
      pendingPhotoConfirmations.delete(userId);
      await dispatchPhotoAnalysis(userId, jid, pending.imageBase64, refined);
      saveMessages({
        userId,
        channel: "whatsapp",
        userMessage: mergedText,
        assistantMessage: "[refinou análise da foto]",
        actions: null,
      }).catch(() => {});
      return true;
    }

    if (refined.kind === "meal" && refined.meal) {
      pendingPhotoConfirmations.set(userId, {
        kind: "meal",
        imageBase64: pending.imageBase64,
        meal: refined.meal,
        expiresAt: Date.now() + PHOTO_CONFIRM_TTL_MS,
      });
      await sendMessageToJid(jid, formatMealPreview(refined.meal));
    } else if (refined.kind === "receipt" && refined.receipt) {
      pendingPhotoConfirmations.set(userId, {
        kind: "receipt",
        imageBase64: pending.imageBase64,
        receipt: refined.receipt,
        expiresAt: Date.now() + PHOTO_CONFIRM_TTL_MS,
      });
      await sendMessageToJid(jid, formatReceiptPreview(refined.receipt));
    }

    saveMessages({
      userId,
      channel: "whatsapp",
      userMessage: mergedText,
      assistantMessage: "[refinou análise da foto]",
      actions: null,
    }).catch(() => {});
    return true;
  } catch (err) {
    console.error("[whatsapp-bot] Refinement error:", err);
    await sendMessageToJid(
      jid,
      "Não consegui aplicar o ajuste. Você pode confirmar (*sim*/*não*) o que mostrei, ou reenviar a foto.",
    );
    return true;
  }
}

async function executePendingPhoto(userId: string, pending: PendingPhotoConfirmation): Promise<string> {
  if (pending.kind === "meal") {
    const meal = pending.meal;
    const mealType = meal.suggestedMealType;
    if (!mealType) {
      // Repõe estado para o usuário responder o tipo
      pendingPhotoConfirmations.set(userId, { ...pending, expiresAt: Date.now() + PHOTO_CONFIRM_TTL_MS });
      return "Falta saber: é café da manhã, almoço, jantar ou lanche?";
    }
    const action: Record<string, unknown> = {
      type: "meal",
      mealType,
      description: meal.items.map((it) => it.name).join(", "),
      quality: meal.suggestedQuality,
      caloriesKcal: meal.totals.caloriesKcal,
      proteinG: meal.totals.proteinG,
      carbsG: meal.totals.carbsG,
      fatG: meal.totals.fatG,
      items: meal.items.map((it) => ({
        name: it.name,
        portion: it.portion,
        caloriesKcal: it.caloriesKcal,
        proteinG: it.proteinG,
        carbsG: it.carbsG,
        fatG: it.fatG,
      })),
      estimateSource: "ai-photo",
    };
    return await execMeal(userId, action);
  }

  // receipt
  const r = pending.receipt;
  const action: Record<string, unknown> = {
    type: "expense",
    amount: r.totalAmount,
    note: r.merchant || r.items.map((it) => it.description).slice(0, 3).join(", ") || "Comprovante",
    date: r.date || null,
    categoryHint: r.categoryHint || "Outros",
  };
  return await execTransaction(userId, action);
}

function resetDebounce(phone: string) {
  const queue = queues.get(phone);
  if (!queue) return;

  // Clear existing timer
  if (queue.timer) clearTimeout(queue.timer);

  // If currently processing a previous batch, don't start a new timer —
  // processQueue will check for new messages after finishing
  if (queue.processing) return;

  // If there are still pending transcriptions, wait for them
  if (queue.pendingTranscriptions > 0) return;

  // If no texts accumulated yet, don't process
  if (queue.texts.length === 0) return;

  // Start debounce
  queue.timer = setTimeout(() => {
    processQueue(phone).catch((err) =>
      console.error(`[whatsapp-bot] processQueue error for ${phone}:`, err)
    );
  }, DEBOUNCE_MS);
}

async function processQueue(phone: string) {
  const queue = queues.get(phone);
  if (!queue || queue.texts.length === 0) return;

  queue.processing = true;
  queue.timer = null;

  try {
    // Resolve userId (once, cached)
    if (!queue.userId) {
      const settings = await prisma.settings.findFirst({
        where: {
          whatsappPhone: { in: [`+${phone}`, phone] },
          whatsappVerified: true,
        },
        select: { userId: true },
      });
      if (!settings) {
        console.log(`[whatsapp-bot] No verified user found for ${phone}`);
        queue.texts = [];
        return;
      }
      queue.userId = settings.userId;
    }

    const userId = queue.userId;
    const jid = queue.jid;

    // Drain current batch
    const batchTexts = queue.texts.splice(0);
    const batchSize = batchTexts.length;
    if (batchTexts.length === 0) return;

    // Merge all texts with newline
    const mergedText = batchTexts.join("\n");
    console.log(`[whatsapp-bot] Processing batch of ${batchSize} message(s) for ${phone}: "${mergedText}"`);

    // Block commands for past_due users (payment failed)
    const userPlan = await prisma.user.findUnique({
      where: { id: userId },
      select: { planStatus: true, name: true },
    });
    if (userPlan?.planStatus === "past_due") {
      const firstName = userPlan.name?.split(" ")[0] || "Oi";
      await sendMessageToJid(jid,
        `${firstName}, seu acesso ao Lumeon está pausado porque não conseguimos processar o pagamento do seu plano. 😕\n\n` +
        `Para voltar a usar, atualize seu meio de pagamento:\nhttps://lumeonapp.com/assinatura\n\n` +
        `Precisa de ajuda? Fala com a gente: https://wa.me/5511940887781`
      );
      return;
    }

    // Check for pending photo confirmation (meal/receipt from image)
    const pendingPhoto = pendingPhotoConfirmations.get(userId);
    if (pendingPhoto) {
      if (Date.now() > pendingPhoto.expiresAt) {
        pendingPhotoConfirmations.delete(userId);
      } else {
        const handled = await handlePendingPhotoText(userId, jid, mergedText, pendingPhoto);
        if (handled) return;
      }
    }

    // Check for pending delete confirmation
    const pendingDel = pendingDeletions.get(userId);
    if (pendingDel) {
      if (Date.now() > pendingDel.expiresAt) {
        pendingDeletions.delete(userId);
      } else {
        const normalized = mergedText.toLowerCase().trim();
        if (/^(sim|confirma|s|yes|pode|bora|isso|confirmo|ok|isso mesmo|pode ser)$/i.test(normalized)) {
          pendingDeletions.delete(userId);
          const confirmResult = await executePendingDeletion(pendingDel, userId);
          await sendMessageToJid(jid, confirmResult);
          prisma.settings.updateMany({ where: { userId }, data: { activityVersion: { increment: 1 } } }).catch(() => {});
          saveMessages({ userId, channel: "whatsapp", userMessage: mergedText, assistantMessage: confirmResult, actions: null }).catch(() => {});
          return;
        } else if (/^(n[aã]o|nao|cancela|nope|deixa|para|negativo)$/i.test(normalized)) {
          pendingDeletions.delete(userId);
          const cancelResult = "Ok, cancelado! ✅";
          await sendMessageToJid(jid, cancelResult);
          saveMessages({ userId, channel: "whatsapp", userMessage: mergedText, assistantMessage: cancelResult, actions: null }).catch(() => {});
          return;
        }
        // Neither yes nor no → clear pending and continue
        pendingDeletions.delete(userId);
      }
    }

    // Slash commands de finanças — atalho opcional (apenas com /)
    // Sem o prefixo, a IA usa o contexto enriquecido para responder em
    // linguagem natural via "chat". Mantemos slash apenas para usuários
    // que preferem ser explícitos.
    if (mergedText.trim().startsWith("/")) {
      try {
        const cmd = await tryHandleFinanceCommand(mergedText, userId);
        if (cmd) {
          await sendMessageToJid(jid, cmd.reply);
          saveMessages({
            userId,
            channel: "whatsapp",
            userMessage: mergedText,
            assistantMessage: cmd.reply,
            actions: null,
          }).catch(() => {});
          return;
        }
      } catch (err) {
        console.error("[whatsapp-bot] finance command error:", err);
      }
    }

    // Cutover Lu Brain v2 (allowlist por env — sem env, ninguém entra aqui).
    // O v1 segue como porta de entrada (fila, transcrição, mídia) e como cérebro
    // de quem está fora da lista; o v2 assume a mensagem inteira dos que entram.
    if (isV2EnabledFor(userId)) {
      const v2 = await processMessageV2({ userId, message: mergedText });
      await sendMessageToJid(jid, v2.reply);
      if (v2.mutated) {
        prisma.settings.updateMany({ where: { userId }, data: { activityVersion: { increment: 1 } } }).catch(() => {});
      }
      saveMessages({
        userId,
        channel: "whatsapp",
        userMessage: mergedText,
        assistantMessage: v2.reply,
        actions: v2.toolCalls.length ? (v2.toolCalls as unknown as Record<string, unknown>[]) : null,
      }).catch((err) => console.error("[whatsapp-bot] Failed to save history (v2):", err));
      logAiUsage({
        userId,
        type: "whatsapp_process",
        inputTokens: v2.usage.inputTokens,
        outputTokens: v2.usage.outputTokens,
        costCentsOverride: calculateChatCostCents(v2.model, v2.usage.inputTokens, v2.usage.outputTokens),
        metadata: { brain: "v2", tools: v2.toolCalls.map((t) => t.name), batchSize },
      }).catch(() => {});
      console.log(`[whatsapp-bot] v2 handled: ${v2.toolCalls.map((t) => t.name).join(", ") || "(nenhuma)"}`);
      return;
    }

    // Classify merged text with history context
    const { actions, usage } = await classifyMessage(mergedText, userId);

    // Post-process: resolve weekday from original text (deterministic, overrides LLM)
    resolveWeekdayInActions(actions, mergedText);
    // Post-process: resolve relative dates ("daqui a N dias", "semana que vem")
    resolveRelativeDateInActions(actions, mergedText, getServerDate());

    // Determinístico: corrige water/income/edit_event mal-classificados pelo LLM
    applyDeterministicOverrides(actions, mergedText);

    // Strip recurrenceEnd from event creation — only supported via edit_event
    for (const a of actions) {
      if (a.type === "event" && a.recurrenceEnd) {
        delete a.recurrenceEnd;
      }
    }

    // Post-process: split compound toggle_habit/complete_task (safety net for LLM failure)
    // "marca tomar sol e corrida" → if LLM sent one action with habitName="tomar sol e corrida", split it
    for (let i = actions.length - 1; i >= 0; i--) {
      const a = actions[i];
      const nameField = a.type === "toggle_habit" ? "habitName" : a.type === "complete_task" ? "taskTitle" : null;
      if (nameField && typeof a[nameField] === "string") {
        const name = (a[nameField] as string).trim();
        // Split by " e " or ", " — but only if it produces 2+ meaningful parts
        const parts = name.split(/\s+e\s+|,\s+/i).map(p => p.trim()).filter(p => p.length >= 2);
        if (parts.length > 1) {
          const expanded = parts.map(p => ({ ...a, [nameField]: p }));
          actions.splice(i, 1, ...expanded);
        }
      }
    }

    // Deduplicate toggle_habit actions that resolve to the same habit
    if (actions.filter(a => a.type === "toggle_habit").length > 1) {
      const userHabits = await prisma.habit.findMany({ where: { userId }, select: { id: true, name: true, category: true } });
      const seenIds = new Set<string>();
      for (let i = actions.length - 1; i >= 0; i--) {
        const a = actions[i];
        if (a.type !== "toggle_habit" || typeof a.habitName !== "string") continue;
        const match = findBestMatch(userHabits.map(h => ({ id: h.id, name: h.name })), a.habitName as string);
        if (!match) continue;
        if (seenIds.has(match.id)) {
          actions.splice(i, 1);
        } else {
          seenIds.add(match.id);
          a.habitName = match.name; // Normalize to exact name
        }
      }
    }

    // Camada 3: Reclassificação — se GPT retornou check_in mas mensagem tem hábitos, converte
    await reclassifyCheckInAsHabits(actions, mergedText, userId);

    console.log(`[whatsapp-bot] Actions: ${JSON.stringify(actions)}`);

    // Log AI usage (non-blocking) — GPT-4.1-nano pricing
    logAiUsage({
      userId,
      type: "whatsapp_process",
      inputTokens: usage.promptTokens,
      outputTokens: usage.completionTokens,
      costCentsOverride: calculateNanoCostCents(usage.promptTokens, usage.completionTokens),
      metadata: { actionTypes: actions.map((a: Record<string, unknown>) => a.type), batchSize },
    }).catch(() => {});

    // Reorder: check_in must come before toggle_habit/complete_task
    const checkInIdx = actions.findIndex((a: Record<string, unknown>) => a.type === "check_in");
    if (checkInIdx > 0) {
      const [checkIn] = actions.splice(checkInIdx, 1);
      actions.unshift(checkIn);
    }

    // Execute all actions and collect results
    const results: string[] = [];

    for (const action of actions) {
      if (action.type === "chat" || action.type === "unknown") {
        results.push(generateTextResponse(action));
      } else {
        const result = await executeAction(action, userId);
        results.push(result);
      }
    }

    // Camada 2: Anti-contradição — remove chat results quando ação falhou
    stripContradictoryChatResults(actions, results);

    const responseText = results.filter(r => r && r.trim()).join("\n\n") || "Desculpe, não consegui processar. Pode repetir?";
    await sendMessageToJid(jid, responseText);

    // Increment activityVersion for browser sync (non-blocking)
    const hasActions = actions.some((a: Record<string, unknown>) => a.type !== "chat" && a.type !== "unknown");
    if (hasActions) {
      prisma.settings.updateMany({
        where: { userId },
        data: { activityVersion: { increment: 1 } },
      }).catch(() => {});
    }

    // Save to history (non-blocking)
    saveMessages({
      userId,
      channel: "whatsapp",
      userMessage: mergedText,
      assistantMessage: responseText,
      actions: actions.length > 0 ? actions : null,
    }).catch((err) => console.error("[whatsapp-bot] Failed to save history:", err));

    // Lu Brain v2 em shadow mode (WHATSAPP_V2_SHADOW=1): processa a MESMA mensagem
    // em dry-run e loga a comparação v1×v2 — nunca responde nem bloqueia o fluxo.
    runShadowComparison({ userId, message: mergedText, v1Actions: actions, v1Reply: responseText })
      .catch((err) => console.error("[whatsapp-bot] Shadow v2 error:", err));
  } catch (err) {
    console.error("[whatsapp-bot] Error handling message:", err);
    try {
      await sendMessageToJid(queue.jid, "Ops, ocorreu um erro. Tente novamente em instantes.");
    } catch {}
  } finally {
    queue.processing = false;
    // Check if new messages arrived during processing
    if (queue.texts.length > 0 || queue.pendingTranscriptions > 0) {
      resetDebounce(phone);
    } else {
      // Clean up empty queue to prevent memory leak
      queues.delete(phone);
    }
  }
}

function extractText(msg: proto.IWebMessageInfo): string | null {
  const m = msg.message;
  if (!m) return null;

  const text = m.conversation || m.extendedTextMessage?.text || null;
  if (!text) return null;

  // If user replied to a specific message, prepend quoted context
  const quoted = m.extendedTextMessage?.contextInfo?.quotedMessage;
  if (quoted) {
    const quotedText = quoted.conversation || quoted.extendedTextMessage?.text || null;
    if (quotedText) {
      return `[Respondendo à mensagem: "${quotedText}"]\n${text}`;
    }
  }

  return text;
}

async function classifyMessage(
  text: string,
  userId: string,
): Promise<{ actions: Record<string, unknown>[]; usage: { promptTokens: number; completionTokens: number } }> {
  const [userContext, history] = await Promise.all([
    getUserContext(userId, true),
    getRecentHistory(userId),
  ]);
  const today = getServerDate();
  const systemPrompt = getSystemPrompt(today, userContext);

  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: systemPrompt },
  ];

  // Add conversation history
  for (const msg of history) {
    messages.push({ role: msg.role, content: msg.content });
  }

  messages.push({ role: "user", content: text });

  const completion = await openai.chat.completions.create({
    model: "gpt-4.1-nano",
    messages,
    response_format: { type: "json_object" },
    temperature: 0.3,
    max_tokens: 2000,
  });

  const raw = completion.choices[0]?.message?.content;
  const usage = {
    promptTokens: completion.usage?.prompt_tokens ?? 0,
    completionTokens: completion.usage?.completion_tokens ?? 0,
  };

  try {
    const parsed = JSON.parse(raw || "{}");
    // Support both { "actions": [...] } and legacy single-action { "type": "..." }
    let actions: Record<string, unknown>[];
    if (Array.isArray(parsed.actions) && parsed.actions.length > 0) {
      actions = parsed.actions;
    } else if (Array.isArray(parsed.actions) && parsed.actions.length === 0) {
      // LLM returned empty array — shouldn't happen but handle gracefully
      actions = [{ type: "chat", response: "Desculpe, não entendi. Pode repetir?" }];
    } else if (parsed.type) {
      actions = [parsed];
    } else if (parsed.response) {
      // GPT returned { "response": "..." } without type
      actions = [{ type: "chat", response: parsed.response }];
    } else {
      console.error("[whatsapp-bot] GPT returned unexpected format. Raw:", raw);
      actions = [{ type: "chat", response: "Desculpe, tive um probleminha. Pode repetir?" }];
    }
    return { actions, usage };
  } catch (err) {
    console.error("[whatsapp-bot] Failed to parse GPT response. Raw:", raw, "Error:", err);
    return { actions: [{ type: "chat", response: "Desculpe, tive um probleminha processando sua mensagem. Pode repetir?" }], usage };
  }
}

// ======== ACTION EXECUTION ========

async function executeAction(action: Record<string, unknown>, userId: string): Promise<string> {
  try {
    switch (action.type) {
      case "check_in":
        return await execCheckIn(userId);
      case "check_out":
        return await execCheckOut(userId);
      case "toggle_habit":
        return await execToggleHabit(userId, action.habitName as string, action.date as string | undefined);
      case "complete_task":
        return await execCompleteTask(userId, action.taskTitle as string);
      case "task":
        return await execCreateTask(userId, action);
      case "habit":
        return await execCreateHabit(userId, action);
      case "expense":
      case "income":
        return await execTransaction(userId, action);
      case "reminder":
        return await execCreateReminder(userId, action);
      case "water":
        return await execWater(userId, action);
      case "meal":
        return await execMeal(userId, action);
      case "event":
        return await execEvent(userId, action);
      case "admin_todo":
        return await execAdminTodo(userId, action);
      case "edit_reminder":
        return await execEditReminder(userId, action);
      case "delete_reminder":
        return await execDeleteReminder(userId, action);
      case "resolve_reminder":
        return await execResolveReminder(userId, action);
      case "edit_task":
        return await execEditTask(userId, action);
      case "delete_task":
        return await execDeleteTask(userId, action);
      case "undo_task":
        return await execUndoTask(userId, action);
      case "edit_event":
        return await execEditEvent(userId, action);
      case "delete_event":
        return await execDeleteEvent(userId, action);
      case "edit_habit":
        return await execEditHabit(userId, action);
      case "delete_habit":
        return await execDeleteHabit(userId, action);
      case "undo_habit":
        return await execUndoHabit(userId, action);
      case "delete_transaction":
        return await execDeleteTransaction(userId, action);
      case "edit_transaction":
        return await execEditTransaction(userId, action);
      case "recurring_transaction":
        return await execRecurringTransaction(userId, action);
      case "adjust_balance":
        return await execAdjustBalance(userId, action);
      case "query_finance":
        return await execQueryFinance(userId, action);
      case "query_training":
        return await execQueryTraining(userId, action);
      case "log_workout":
        return await execLogWorkout(userId, action);
      case "query_study":
        return await execQueryStudy(userId, action);
      case "log_study":
        return await execLogStudy(userId, action);
      case "transfer":
        return await execTransfer(userId, action);
      case "delete_meal":
        return await execDeleteMeal(userId, action);
      case "edit_meal":
        return await execEditMeal(userId, action);
      case "undo_water":
        return await execUndoWater(userId, action);
      case "undo_checkin":
        return await execUndoCheckIn(userId);
      case "undo_checkout":
        return await execUndoCheckOut(userId);
      case "list_today":
        return await execListToday(userId, action);
      case "navigate":
        return generateTextResponse(action);
      case "select_character":
        return await execSelectCharacter(userId, action);
      case "select_room":
        return await execSelectRoom(userId, action);
      default:
        console.warn(`[whatsapp-bot] Unknown action type: ${action.type}`);
        return "Não entendi bem o que você quis dizer. Pode reformular?";
    }
  } catch (err) {
    console.error("[whatsapp-bot] Action execution error:", err);
    return "Erro ao executar a ação. Tente novamente.";
  }
}

async function execCheckIn(userId: string): Promise<string> {
  const date = getServerDate();

  // Check if already has active day
  const activeDay = await prisma.day.findFirst({
    where: { userId, status: "active" },
  });
  if (activeDay && activeDay.date !== date) {
    // Auto-close stale day from a previous date
    await prisma.day.update({
      where: { id: activeDay.id },
      data: { checkOutAt: new Date(), status: "completed" },
    });
  } else if (activeDay) {
    return "Você já tem um dia ativo! Faça check-out primeiro. ⚠️";
  }

  // Check if today already has a record
  const existing = await prisma.day.findFirst({ where: { date, userId } });
  if (existing) {
    await prisma.day.update({
      where: { id: existing.id },
      data: { checkInAt: new Date(), status: "active" },
    });
  } else {
    await prisma.day.create({
      data: { date, userId, checkInAt: new Date(), status: "active" },
    });
  }

  return "Check-in feito! Bom dia e bora produzir! ☀️✅";
}

async function execCheckOut(userId: string): Promise<string> {
  const activeDate = await getActiveDate(userId);
  const activeDay = await prisma.day.findFirst({
    where: { userId, status: "active" },
  });
  if (!activeDay) {
    return "Você não tem um dia ativo. Faça check-in primeiro! ⚠️";
  }

  // Check habits completion for bonus
  const [habits, completions, stats] = await Promise.all([
    prisma.habit.findMany({ where: { userId } }),
    prisma.completion.findMany({ where: { date: activeDate, userId } }),
    prisma.userStats.findFirst({ where: { userId } }),
  ]);

  const allCompleted = habits.length > 0 && habits.every((h) => {
    const comp = completions.find((c) => c.habitId === h.id);
    return (comp?.count ?? 0) >= (h.dailyFrequency ?? 1);
  });

  // Update day
  await prisma.day.update({
    where: { id: activeDay.id },
    data: { checkOutAt: new Date(), status: "completed" },
  });

  // XP bonus if all habits done
  let bonusMsg = "";
  if (allCompleted && stats) {
    const multiplier = getStreakMultiplier(stats.globalStreak);
    const bonusXp = Math.round(REWARDS.ALL_HABITS_BONUS.xp * multiplier);
    const bonusCoins = Math.round(REWARDS.ALL_HABITS_BONUS.coins * multiplier);
    const newXp = stats.totalXp + bonusXp;
    const { level, title } = calculateLevel(newXp);

    await prisma.userStats.update({
      where: { userId },
      data: {
        totalXp: { increment: bonusXp },
        totalCoins: { increment: bonusCoins },
        level,
        title,
      },
    });
    bonusMsg = `\n🎉 Todos os hábitos completos! +${bonusXp} XP, +${bonusCoins} moedas!`;
    logAudit({ userId, action: "xp_earn", amount: bonusXp, field: "totalXp", before: stats.totalXp, after: newXp, source: "whatsapp", detail: "Checkout: bônus todos hábitos" }).catch(() => {});
    if (bonusCoins > 0) logAudit({ userId, action: "coins_earn", amount: bonusCoins, field: "totalCoins", before: stats.totalCoins, after: stats.totalCoins + bonusCoins, source: "whatsapp", detail: "Checkout: bônus todos hábitos" }).catch(() => {});
  }

  const completed = habits.filter((h) => {
    const comp = completions.find((c) => c.habitId === h.id);
    return (comp?.count ?? 0) >= (h.dailyFrequency ?? 1);
  }).length;

  return `Check-out feito! 🌙\n📊 Hábitos: ${completed}/${habits.length}${bonusMsg}`;
}

async function execToggleHabit(
  userId: string,
  habitName: string,
  targetDate?: string,
  crossChecked = false
): Promise<string> {
  const today = getServerDate();
  const date = targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate) ? targetDate : today;
  const isToday = date === today;
  const dateLabel = isToday ? "hoje" : date;

  // Find habit by fuzzy name match
  const habits = await prisma.habit.findMany({ where: { userId }, select: { id: true, name: true, dailyFrequency: true, category: true } });
  const habit = findBestMatch(habits.map((h) => ({ id: h.id, name: h.name })), habitName);

  if (!habit) {
    // Camada 1: Se o nome é genérico de remédio e o usuário tem hábitos medicine, redireciona
    const genericMedTerms = /^(rem[eé]dio|medicina|medicamento|medicacao|medicação|comprimido|tomei|remedios|medicamentos)$/i;
    if (genericMedTerms.test(normalize(habitName))) {
      const medicines = habits.filter((h) => h.category === "medicine");
      if (medicines.length > 0) {
        return await execToggleAllMedicines(userId, medicines, date, dateLabel, isToday, "");
      }
    }
    // Camada 2: busca cruzada — pode estar cadastrado como tarefa. Só marca
    // tarefa de HOJE ou anterior ainda aberta; `crossChecked` corta a recursão.
    if (!crossChecked) {
      const tasks = await prisma.task.findMany({
        where: { userId, completed: false },
        select: { id: true, title: true },
      });
      const asTask = findBestMatch(
        tasks.map((t) => ({ id: t.id, name: t.title })),
        habitName
      );
      if (asTask) {
        const result = await execCompleteTask(userId, asTask.name, true);
        return `"${asTask.name}" está como tarefa, não hábito — marquei lá.\n\n${result}`;
      }
    }
    const available = habits.map((h) => h.name).join(", ");
    return `Não encontrei um hábito chamado "${habitName}". Seus hábitos: ${available}`;
  }

  const habitRecord = habits.find((h) => h.id === habit.id)!;
  const isMedicine = habitRecord.category === "medicine";
  const freq = habitRecord.dailyFrequency ?? 1;

  // Check day is active (medicine is exempt, and past dates are exempt too)
  // Se não tem check-in, faz automaticamente
  let autoCheckedIn = false;
  if (!isMedicine && isToday) {
    const day = await prisma.day.findFirst({ where: { date, userId, status: "active" } });
    if (!day) {
      await execCheckIn(userId);
      autoCheckedIn = true;
    }
  }

  // Medicine: mark only the SPECIFIC medicine identified, not all
  // execToggleAllMedicines is only called from the generic fallback (Camada 1) above

  // Check existing completion
  const existing = await prisma.completion.findFirst({
    where: { habitId: habit.id, date, userId },
  });

  if (existing && existing.count >= freq) {
    return `O hábito "${habit.name}" já está completo ${dateLabel}! ✅`;
  }

  // Increment or create
  if (existing) {
    await prisma.completion.update({
      where: { id: existing.id },
      data: { count: { increment: 1 } },
    });
  } else {
    await prisma.completion.create({
      data: { habitId: habit.id, date, count: 1, userId },
    });
  }

  // Award XP
  const stats = await prisma.userStats.findUnique({ where: { userId } });
  if (stats) {
    const multiplier = getStreakMultiplier(stats.globalStreak);
    const xp = Math.round(REWARDS.HABIT_COMPLETE.xp * multiplier);
    const coins = Math.round(REWARDS.HABIT_COMPLETE.coins * multiplier);
    const newXp = stats.totalXp + xp;
    const { level, title } = calculateLevel(newXp);

    await prisma.userStats.update({
      where: { userId },
      data: { totalXp: { increment: xp }, totalCoins: { increment: coins }, level, title },
    });
    logAudit({ userId, action: "xp_earn", amount: xp, field: "totalXp", before: stats.totalXp, after: newXp, source: "whatsapp", detail: `Hábito: ${habit.name} (${date})` }).catch(() => {});

    const currentCount = (existing?.count ?? 0) + 1;
    const dateSuffix = isToday ? "" : ` (${dateLabel})`;
    const checkInPrefix = autoCheckedIn ? "Check-in automático feito! ☀️\n" : "";
    if (currentCount >= freq) {
      return `${checkInPrefix}Hábito "${habit.name}" completo${dateSuffix}! ✅ +${xp} XP, +${coins} 🪙`;
    } else {
      return `${checkInPrefix}Hábito "${habit.name}": ${currentCount}/${freq}${dateSuffix} ✅ +${xp} XP`;
    }
  }

  const checkInPrefix = autoCheckedIn ? "Check-in automático feito! ☀️\n" : "";
  return `${checkInPrefix}Hábito "${habit.name}" marcado${isToday ? "" : ` (${dateLabel})`}! ✅`;
}

async function execToggleAllMedicines(
  userId: string,
  medicines: { id: string; name: string; dailyFrequency: number | null; category: string }[],
  date: string,
  dateLabel: string,
  isToday: boolean,
  checkInPrefix: string,
): Promise<string> {
  if (medicines.length === 0) return "Você não tem remédios cadastrados.";

  const stats = await prisma.userStats.findUnique({ where: { userId } });
  const multiplier = stats ? getStreakMultiplier(stats.globalStreak) : 1;
  const xpPerMed = Math.round(REWARDS.HABIT_COMPLETE.xp * multiplier);
  const coinsPerMed = Math.round(REWARDS.HABIT_COMPLETE.coins * multiplier);

  const marked: string[] = [];
  const alreadyDone: string[] = [];
  let totalXp = 0;
  let totalCoins = 0;

  for (const med of medicines) {
    const freq = med.dailyFrequency ?? 1;
    const existing = await prisma.completion.findFirst({ where: { habitId: med.id, date, userId } });

    if (existing && existing.count >= freq) {
      alreadyDone.push(med.name);
      continue;
    }

    if (existing) {
      await prisma.completion.update({ where: { id: existing.id }, data: { count: { increment: 1 } } });
    } else {
      await prisma.completion.create({ data: { habitId: med.id, date, count: 1, userId } });
    }

    marked.push(med.name);
    totalXp += xpPerMed;
    totalCoins += coinsPerMed;
  }

  if (stats && totalXp > 0) {
    const newXp = stats.totalXp + totalXp;
    const { level, title } = calculateLevel(newXp);
    await prisma.userStats.update({
      where: { userId },
      data: { totalXp: { increment: totalXp }, totalCoins: { increment: totalCoins }, level, title },
    });
    logAudit({ userId, action: "xp_earn", amount: totalXp, field: "totalXp", before: stats.totalXp, after: newXp, source: "whatsapp", detail: `Remédios: ${marked.join(", ")} (${date})` }).catch(() => {});
  }

  const dateSuffix = isToday ? "" : ` (${dateLabel})`;

  if (marked.length === 0) {
    return `${checkInPrefix}Todos os remédios já estavam marcados${dateSuffix}! ✅`;
  }

  let msg = `${checkInPrefix}Remédios marcados${dateSuffix}: ${marked.join(", ")} 💊✅`;
  if (totalXp > 0) msg += ` +${totalXp} XP`;
  if (alreadyDone.length > 0) msg += `\n(${alreadyDone.join(", ")} já estavam marcados)`;
  return msg;
}

async function execCompleteTask(
  userId: string,
  taskTitle: string,
  crossChecked = false
): Promise<string> {
  const date = getServerDate();

  // Find task by fuzzy title match (all uncompleted tasks)
  const tasks = await prisma.task.findMany({
    where: { userId, completed: false },
  });

  const task = findBestMatch(tasks.map((t) => ({ id: t.id, name: t.title })), taskTitle);
  if (!task) {
    // Busca cruzada: o usuário diz "tarefa" para o que está cadastrado como
    // hábito o tempo todo — a distinção é nossa, não dele. Antes de desistir,
    // procura o mesmo nome do outro lado. `crossChecked` corta a recursão:
    // quem chega aqui vindo de execToggleHabit não volta para lá.
    if (!crossChecked) {
      const habits = await prisma.habit.findMany({
        where: { userId },
        select: { id: true, name: true },
      });
      const asHabit = findBestMatch(habits, taskTitle);
      if (asHabit) {
        const result = await execToggleHabit(userId, asHabit.name, undefined, true);
        return `"${asHabit.name}" está como hábito, não tarefa — marquei lá.\n\n${result}`;
      }
    }
    return `Não encontrei uma tarefa chamada "${taskTitle}".`;
  }

  const taskRecord = tasks.find((t) => t.id === task.id)!;
  const isToday = taskRecord.date === date;

  await prisma.task.update({
    where: { id: task.id },
    data: { completed: true, completedAt: new Date() },
  });

  // XP only for today's tasks
  if (isToday) {
    const stats = await prisma.userStats.findUnique({ where: { userId } });
    if (stats) {
      const newXp = stats.totalXp + REWARDS.TASK_COMPLETE.xp;
      const { level, title } = calculateLevel(newXp);
      await prisma.userStats.update({
        where: { userId },
        data: { totalXp: { increment: REWARDS.TASK_COMPLETE.xp }, level, title },
      });
      logAudit({ userId, action: "xp_earn", amount: REWARDS.TASK_COMPLETE.xp, field: "totalXp", before: stats.totalXp, after: newXp, source: "whatsapp", detail: `Tarefa: ${task.name}` }).catch(() => {});
      return `Tarefa "${task.name}" concluída! ✅ +${REWARDS.TASK_COMPLETE.xp} XP`;
    }
  }

  return `Tarefa "${task.name}" concluída! ✅`;
}

async function execCreateTask(userId: string, action: Record<string, unknown>): Promise<string> {
  if (!action.title) {
    return "Para criar a tarefa, preciso do título. Qual é a tarefa?";
  }

  const todayDate = getServerDate();
  const date = (action.date as string) || todayDate;

  // Get next position
  const lastTask = await prisma.task.findFirst({
    where: { userId, date },
    orderBy: { position: "desc" },
    select: { position: true },
  });

  await prisma.task.create({
    data: {
      title: action.title as string,
      date,
      type: "normal",
      priority: (action.priority as string) || "medium",
      time: (action.time as string) || null,
      position: (lastTask?.position ?? -1) + 1,
      completed: false,
      userId,
    },
  });

  return `Tarefa "${action.title}" criada! 📝${action.date ? ` (${action.date})` : ""}`;
}

async function execCreateHabit(userId: string, action: Record<string, unknown>): Promise<string> {
  if (!action.name) {
    return "Para criar o hábito, preciso do nome. Qual hábito você quer criar?";
  }

  const newName = (action.name as string).trim();

  // F6: anti-duplicação — se já existe hábito muito parecido, avisa em vez de criar
  const existing = await prisma.habit.findMany({
    where: { userId },
    select: { id: true, name: true, icon: true },
  });
  if (existing.length > 0) {
    const match = findBestMatch(existing.map(h => ({ id: h.id, name: h.name })), newName);
    if (match) {
      const matchedHabit = existing.find(h => h.id === match.id);
      if (matchedHabit) {
        return `Você já tem o hábito "${matchedHabit.icon} ${matchedHabit.name}". Quer criar um separado mesmo assim? Responda *sim, cria igual* para confirmar.`;
      }
    }
  }

  const lastHabit = await prisma.habit.findFirst({
    where: { userId },
    orderBy: { position: "desc" },
    select: { position: true },
  });

  await prisma.habit.create({
    data: {
      name: newName,
      icon: (action.icon as string) || "🎯",
      monthlyGoal: (action.monthlyGoal as number) || 30,
      dailyFrequency: (action.dailyFrequency as number) || 1,
      category: (action.category as string) || "general",
      time: (action.time as string) || ((action.category as string) === "medicine" ? "08:00" : null),
      position: (lastHabit?.position ?? -1) + 1,
      userId,
    },
  });

  return `Hábito "${newName}" ${action.icon || "🎯"} criado! 🎯`;
}

// Mapa de palavras-chave → nome de categoria provável (lowercase, sem acento).
// Usado quando o LLM não acerta o nome da categoria do user — buscamos categorias
// existentes do user que combinem com o conceito antes de cair em "Outros".
const CATEGORY_KEYWORD_MAP: Array<{ keywords: string[]; matchNames: string[] }> = [
  { keywords: ["combustivel", "gasolina", "diesel", "etanol", "posto", "uber", "99", "taxi", "onibus", "metro", "passagem", "pedagio", "estacionamento"], matchNames: ["transporte"] },
  { keywords: ["mercado", "supermercado", "feira", "padaria", "acougue", "hortifruti"], matchNames: ["alimentacao", "alimentação", "mercado", "comida"] },
  { keywords: ["restaurante", "lanche", "lanchonete", "ifood", "delivery", "rappi", "ubereats", "fastfood", "almoco", "jantar", "cafe"], matchNames: ["alimentação fora", "comida fora", "restaurante", "alimentação", "alimentacao"] },
  { keywords: ["farmacia", "remedio", "medico", "consulta", "exame", "hospital", "plano de saude"], matchNames: ["saúde", "saude"] },
  { keywords: ["academia", "gym", "personal", "yoga", "pilates", "crossfit"], matchNames: ["saúde", "saude", "lazer"] },
  { keywords: ["aluguel", "condominio", "iptu", "luz", "agua", "internet", "energia", "gas"], matchNames: ["moradia", "casa", "contas"] },
  { keywords: ["roupa", "calcado", "tenis", "vestuario", "shopping"], matchNames: ["vestuário", "vestuario", "roupa"] },
  { keywords: ["cinema", "show", "festa", "bar", "balada", "evento", "ingresso", "netflix", "spotify", "streaming", "assinatura"], matchNames: ["lazer", "entretenimento"] },
  { keywords: ["curso", "livro", "faculdade", "escola", "aula", "udemy"], matchNames: ["educação", "educacao", "estudos"] },
  { keywords: ["salario", "pix recebido", "freela", "freelance", "honorario", "comissao", "13", "ferias"], matchNames: ["salário", "salario", "renda", "trabalho"] },
];

async function resolveCategoryForUser(
  userId: string,
  hintRaw: string,
  noteRaw: string,
): Promise<{ id: string; name: string; emoji: string; color: string } | null> {
  const hint = normalize(hintRaw || "");
  const note = normalize(noteRaw || "");
  const haystack = `${hint} ${note}`.trim();

  const userCats = await prisma.category.findMany({
    where: { OR: [{ userId }, { isDefault: true }] },
    select: { id: true, name: true, emoji: true, color: true },
  });
  if (!userCats.length) return null;

  // 1. Exact (case/accent-insensitive) match com o hint.
  if (hint) {
    const exact = userCats.find((c) => normalize(c.name) === hint);
    if (exact) return exact;
  }

  // 2. "Contains" — qualquer categoria do user cujo nome esteja contido no hint/note,
  //    ou vice-versa (ex: hint="alimentação fora", user tem "Alimentação").
  if (haystack) {
    const contains = userCats.find((c) => {
      const cn = normalize(c.name);
      return cn.length >= 3 && (haystack.includes(cn) || cn.includes(haystack));
    });
    if (contains) return contains;
  }

  // 3. Mapa de palavras-chave → procura categoria do user por nome conhecido.
  for (const entry of CATEGORY_KEYWORD_MAP) {
    const matched = entry.keywords.some((kw) => haystack.includes(kw));
    if (!matched) continue;
    const candidate = userCats.find((c) => {
      const cn = normalize(c.name);
      return entry.matchNames.some((mn) => normalize(mn) === cn || cn.includes(normalize(mn)));
    });
    if (candidate) return candidate;
  }

  return null;
}

async function execTransaction(userId: string, action: Record<string, unknown>): Promise<string> {
  const amount = Number(action.amount);
  if (!amount || amount <= 0) {
    const label = action.type === "income" ? "a receita" : "a despesa";
    return `Para registrar ${label}, preciso do valor. Quanto foi?`;
  }

  // Use user-supplied date (YYYY-MM-DD) if valid; default to today
  const today = getServerDate();
  const userDate = typeof action.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(action.date) ? action.date : null;
  const date = userDate || today;
  const type = action.type as string;
  const categoryHint = (action.categoryHint as string) || "";
  const note = (action.note as string) || "";

  // 1. Tenta match nas categorias existentes (fuzzy + sinônimos).
  let category = await resolveCategoryForUser(userId, categoryHint, note);
  let categoryWasCreated = false;

  // 2. Se não bateu, mas o hint é específico, cria categoria custom on-the-fly.
  if (!category && shouldAutoCreateCategory(categoryHint)) {
    try {
      const newName = categoryHint.charAt(0).toUpperCase() + categoryHint.slice(1).toLowerCase();
      const created = await prisma.category.create({
        data: { userId, name: newName, emoji: "🏷️", color: "#8B5CF6", isDefault: false },
        select: { id: true, name: true, emoji: true, color: true },
      });
      category = created;
      categoryWasCreated = true;
    } catch {
      // Race condition: categoria pode ter sido criada simultaneamente — tenta achar.
      const found = await prisma.category.findFirst({
        where: { userId, name: { equals: categoryHint, mode: "insensitive" } },
        select: { id: true, name: true, emoji: true, color: true },
      });
      if (found) category = found;
    }
  }

  // 3. Fallback final: "Outros".
  if (!category) {
    category = await prisma.category.findFirst({
      where: { name: "Outros", OR: [{ userId }, { isDefault: true }] },
      select: { id: true, name: true, emoji: true, color: true },
    });
  }
  if (!category) {
    category = await prisma.category.create({
      data: { userId, name: "Outros", emoji: "📦", color: "#64748b", isDefault: false },
      select: { id: true, name: true, emoji: true, color: true },
    });
  }

  // Resolve a conta default
  const defaultAccountId = await getDefaultBankAccountId(prisma, userId);

  let createdId: string | null = null;
  try {
    const created = await prisma.$transaction(async (tx) => {
      const t = await tx.transaction.create({
        data: {
          type,
          amount,
          date,
          note: (action.note as string) || null,
          categoryId: category!.id,
          userId,
          bankAccountId: defaultAccountId,
          source: "whatsapp",
        },
        select: { id: true },
      });
      // Atualiza saldo da conta atomicamente
      await applyTransactionEffect(tx, {
        type: type as "income" | "expense",
        amount,
        bankAccountId: defaultAccountId,
        toBankAccountId: null,
      });
      return t;
    });
    createdId = created.id;
  } catch (err) {
    console.error("[execTransaction] failed to create:", err);
    return `Não consegui registrar agora. Tenta de novo em alguns segundos?`;
  }

  // XP (não-bloqueante — falha aqui não invalida a transação)
  try {
    const stats = await prisma.userStats.findUnique({ where: { userId } });
    if (stats) {
      const newXp = stats.totalXp + REWARDS.TRANSACTION_REGISTER.xp;
      const { level, title } = calculateLevel(newXp);
      await prisma.userStats.update({
        where: { userId },
        data: { totalXp: { increment: REWARDS.TRANSACTION_REGISTER.xp }, level, title },
      });
      logAudit({ userId, action: "xp_earn", amount: REWARDS.TRANSACTION_REGISTER.xp, field: "totalXp", before: stats.totalXp, after: newXp, source: "whatsapp", detail: `Transação ${createdId}: R$${amount.toFixed(2)}` }).catch(() => {});
    }
  } catch (err) {
    console.error("[execTransaction] XP update failed (transaction kept):", err);
  }

  const formatted = amount.toFixed(2).replace(".", ",");
  const noteText = (action.note as string) ? ` (${action.note as string})` : "";
  const newCatTag = categoryWasCreated ? " ✨ (categoria nova)" : "";
  if (type === "expense") {
    return `📤 Despesa de R$ ${formatted} registrada${noteText}\nCategoria: ${category.emoji} ${category.name}${newCatTag} · +${REWARDS.TRANSACTION_REGISTER.xp} XP`;
  }
  return `📥 Receita de R$ ${formatted} registrada${noteText}\nCategoria: ${category.emoji} ${category.name}${newCatTag} · +${REWARDS.TRANSACTION_REGISTER.xp} XP`;
}

async function execCreateReminder(userId: string, action: Record<string, unknown>): Promise<string> {
  const title = (action.title as string) || "";
  if (!title.trim()) {
    return "Para criar o lembrete, preciso saber do que é. Qual o lembrete?";
  }
  const dueDate = action.dueDate as string | null;
  const amount = action.amount ? Number(action.amount) : null;
  const validDate = dueDate && /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? dueDate : null;

  await prisma.reminder.create({
    data: {
      title: title.trim(),
      note: (action.note as string) || null,
      amount: amount && amount > 0 ? amount : null,
      dueDate: validDate,
      userId,
    },
  });

  let msg = `Lembrete "${title}" criado! 🔔`;
  if (validDate) msg += ` (${validDate})`;
  if (amount && amount > 0) msg += ` R$ ${amount.toFixed(2).replace(".", ",")}`;
  return msg;
}

async function execWater(userId: string, action: Record<string, unknown>): Promise<string> {
  const ml = Number(action.milliliters) || 250;
  const date = getServerDate();

  const [stats, settings, existing] = await Promise.all([
    prisma.userStats.findUnique({ where: { userId } }),
    prisma.settings.findUnique({ where: { userId }, select: { waterGoalMl: true } }),
    prisma.waterIntake.findUnique({ where: { userId_date: { userId, date } } }),
  ]);

  if (!stats) return "Erro: perfil não encontrado.";

  const waterGoal = settings?.waterGoalMl ?? 2500;
  const previousMl = existing?.milliliters ?? 0;
  const newMl = previousMl + ml;
  const previousGoalReached = previousMl >= waterGoal;
  const newGoalReached = newMl >= waterGoal;

  await prisma.waterIntake.upsert({
    where: { userId_date: { userId, date } },
    update: { milliliters: newMl, goalReached: newGoalReached },
    create: { userId, date, milliliters: newMl, goalReached: newGoalReached },
  });

  let xp = REWARDS.WATER_GLASS.xp;
  let coins = 0;
  if (newGoalReached && !previousGoalReached) {
    xp += REWARDS.WATER_GOAL_REACHED.xp;
    coins += REWARDS.WATER_GOAL_REACHED.coins;
  }

  const newXp = stats.totalXp + xp;
  const { level, title } = calculateLevel(newXp);
  await prisma.userStats.update({
    where: { userId },
    data: { totalXp: { increment: xp }, totalCoins: { increment: coins }, level, title },
  });
  logAudit({ userId, action: "xp_earn", amount: xp, field: "totalXp", before: stats.totalXp, after: newXp, source: "whatsapp", detail: `Água: +${ml}ml` }).catch(() => {});

  let msg = `💧 +${ml}ml registrado! Total: ${newMl}ml/${waterGoal}ml`;
  if (newGoalReached && !previousGoalReached) {
    msg += "\n🎉 Meta de água atingida!";
  }
  msg += ` (+${xp} XP)`;
  return msg;
}

async function execMeal(userId: string, action: Record<string, unknown>): Promise<string> {
  const date = getServerDate();
  const mealType = action.mealType as string;
  let quality = action.quality as string || "ok";

  const toIntOrNull = (v: unknown): number | null => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  };
  const toFloatOrNull = (v: unknown): number | null => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : null;
  };

  let caloriesKcal = toIntOrNull(action.caloriesKcal);
  let proteinG = toFloatOrNull(action.proteinG);
  let carbsG = toFloatOrNull(action.carbsG);
  let fatG = toFloatOrNull(action.fatG);

  const rawItems = Array.isArray(action.items) ? (action.items as Array<Record<string, unknown>>) : [];
  let items = rawItems
    .map((it) => ({
      name: String(it.name || "").trim(),
      portion: it.portion ? String(it.portion) : null,
      caloriesKcal: toIntOrNull(it.caloriesKcal),
      proteinG: toFloatOrNull(it.proteinG),
      carbsG: toFloatOrNull(it.carbsG),
      fatG: toFloatOrNull(it.fatG),
    }))
    .filter((it) => it.name.length > 0);

  // "text" é o vocabulário que app e web entendem ("photo" | "text" | "barcode"
  // | "manual" | "meal_plan" | "label"). Um valor fora dessa lista quebra a
  // desserialização no cliente e derruba a aba de refeições inteira.
  let estimateSource = (action.estimateSource as string) || (caloriesKcal !== null ? "text" : null);

  // Re-estimate macros via dedicated text estimator (gpt-4.1-mini + TACO table).
  // The classifier (nano) chutes macros which are wildly off — bypass that estimate
  // whenever the user actually described food (items > 0 or description has substance).
  const description = typeof action.description === "string" ? action.description.trim() : "";
  const shouldReestimate = items.length > 0 || (description.length > 8 && caloriesKcal !== null);
  if (shouldReestimate && description.length > 0) {
    try {
      const { result } = await estimateFromText(description);
      caloriesKcal = result.totals.caloriesKcal > 0 ? result.totals.caloriesKcal : caloriesKcal;
      proteinG = result.totals.macros.proteinG > 0 ? result.totals.macros.proteinG : proteinG;
      carbsG = result.totals.macros.carbsG > 0 ? result.totals.macros.carbsG : carbsG;
      fatG = result.totals.macros.fatG > 0 ? result.totals.macros.fatG : fatG;
      if (result.items.length > 0) {
        items = result.items.map((it) => ({
          name: it.name,
          portion: it.estimatedPortion || null,
          caloriesKcal: toIntOrNull(it.caloriesKcal),
          proteinG: toFloatOrNull(it.macros?.proteinG),
          carbsG: toFloatOrNull(it.macros?.carbsG),
          fatG: toFloatOrNull(it.macros?.fatG),
        }));
      }
      if (!action.quality) quality = result.suggestedQuality;
      estimateSource = "text";
    } catch (err) {
      console.error("[whatsapp-bot] estimateFromText failed, keeping classifier macros:", err instanceof Error ? err.message : err);
    }
  }

  try {
    await prisma.meal.create({
      data: {
        date,
        type: mealType,
        quality,
        note: (action.description as string) || null,
        userId,
        caloriesKcal,
        proteinG,
        carbsG,
        fatG,
        estimateSource,
        items: items.length > 0
          ? {
              create: items.map((it) => ({
                name: it.name,
                portion: it.portion,
                caloriesKcal: it.caloriesKcal,
                proteinG: it.proteinG,
                carbsG: it.carbsG,
                fatG: it.fatG,
              })),
            }
          : undefined,
      },
    });
  } catch (err: unknown) {
    if (err && typeof err === "object" && "code" in err && (err as { code: string }).code === "P2002") {
      const mealLabels: Record<string, string> = {
        breakfast: "café da manhã",
        lunch: "almoço",
        dinner: "jantar",
        snack: "lanche",
      };
      const label = mealLabels[mealType] || "essa refeição";
      return `Você já registrou ${label} hoje! ⚠️\nPara editar, diga "edita meu ${label}" ou "muda o ${label}".`;
    }
    throw err;
  }

  // XP
  const stats = await prisma.userStats.findUnique({ where: { userId } });
  if (stats) {
    const newXp = stats.totalXp + REWARDS.MEAL_REGISTER.xp;
    const { level, title } = calculateLevel(newXp);
    await prisma.userStats.update({
      where: { userId },
      data: { totalXp: { increment: REWARDS.MEAL_REGISTER.xp }, level, title },
    });
    logAudit({ userId, action: "xp_earn", amount: REWARDS.MEAL_REGISTER.xp, field: "totalXp", before: stats.totalXp, after: newXp, source: "whatsapp", detail: `Refeição: ${mealType}` }).catch(() => {});
  }

  const mealLabels: Record<string, string> = {
    breakfast: "Café da manhã",
    lunch: "Almoço",
    dinner: "Jantar",
    snack: "Lanche",
  };

  let reply = `${mealLabels[mealType] || "Refeição"} registrado! 🍽️`;
  if (caloriesKcal !== null) {
    const macroParts: string[] = [`${caloriesKcal} kcal`];
    if (proteinG !== null) macroParts.push(`${proteinG}g prot`);
    if (carbsG !== null) macroParts.push(`${carbsG}g carb`);
    if (fatG !== null) macroParts.push(`${fatG}g gord`);
    reply += `\n📊 ${macroParts.join(" · ")}`;
  }
  reply += ` (+${REWARDS.MEAL_REGISTER.xp} XP)`;
  return reply;
}

async function execEvent(userId: string, action: Record<string, unknown>): Promise<string> {
  const { syncEventToGoogle } = await import("@/lib/google-calendar");

  const title = action.title as string;
  const startDate = action.startDate as string;

  // Validate required fields
  const missing: string[] = [];
  if (!title) missing.push("o nome do evento");
  if (!startDate) missing.push("a data");
  if (missing.length > 0) {
    return `Para criar o evento, preciso de ${missing.join(" e ")}. Pode me dizer?`;
  }
  const isAllDay = action.allDay === true || (!action.startTime && !action.endTime);
  const startTime = isAllDay ? "00:00" : (action.startTime as string);
  const endTime = isAllDay ? "23:59" : ((action.endTime as string) || addOneHour(startTime));
  const endDate = startDate;

  const recurrence = (action.recurrence as string) || null; // "weekly" | "daily" | "monthly" | null
  const recurrenceEnd = (action.recurrenceEnd as string) || null; // "YYYY-MM-DD" | null

  const event = await prisma.event.create({
    data: {
      title,
      description: (action.description as string) || null,
      startDate,
      startTime,
      endDate,
      endTime,
      allDay: isAllDay,
      color: "#8B5CF6",
      category: (action.category as string) || "pessoal",
      recurrence,
      recurrenceEnd,
      userId,
    },
  });

  // Sync to Google Calendar (non-blocking)
  syncEventToGoogle(userId, event).catch((err) =>
    console.error("[google-calendar] Sync error from WhatsApp:", err)
  );

  const recLabel = recurrence === "weekly" ? " (semanal)" : recurrence === "daily" ? " (diário)" : recurrence === "monthly" ? " (mensal)" : "";
  const endLabel = recurrenceEnd ? ` até ${recurrenceEnd}` : "";
  if (isAllDay) {
    return `Evento "${title}" criado${recLabel}${endLabel} (dia inteiro)! 📅 ${startDate}`;
  }
  return `Evento "${title}" criado${recLabel}${endLabel}! 📅 ${startDate} ${startTime}-${endTime}`;
}

async function execAdminTodo(userId: string, action: Record<string, unknown>): Promise<string> {
  // Verify user is admin
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });

  if (!isAdmin(user?.email)) {
    return "Você não tem permissão para criar todos do projeto. ⚠️";
  }

  const title = action.title as string;
  const category = (action.category as string) || "feature";
  const priority = (action.priority as string) || "medium";

  const maxPosition = await prisma.adminTodo.aggregate({
    _max: { position: true },
  });

  await prisma.adminTodo.create({
    data: {
      title: title.trim(),
      category,
      priority,
      status: "todo",
      position: (maxPosition._max.position ?? -1) + 1,
    },
  });

  const priorityLabels: Record<string, string> = { low: "baixa", medium: "média", high: "alta", critical: "crítica" };
  const categoryLabels: Record<string, string> = { feature: "funcionalidade", testing: "verificação", infra: "infraestrutura", marketing: "marketing", design: "design", optimization: "otimização" };

  return `Todo "${title}" adicionado ao projeto! 📋\nCategoria: ${categoryLabels[category] || category} | Prioridade: ${priorityLabels[priority] || priority}`;
}

// ======== EDIT / DELETE / UNDO ACTIONS ========

async function execEditReminder(userId: string, action: Record<string, unknown>): Promise<string> {
  const reminderTitle = action.reminderTitle as string;
  if (!reminderTitle) return "Para editar um lembrete, preciso saber qual. Qual o nome do lembrete?";

  const reminders = await prisma.reminder.findMany({
    where: { userId, resolved: false, deletedAt: null },
  });
  const filterDate = action.dueDate as string | undefined;
  const candidates = filterDate
    ? reminders.filter((r) => r.dueDate === filterDate)
    : reminders;
  const matched = findBestMatch(
    (candidates.length > 0 ? candidates : reminders).map((r) => ({ id: r.id, name: r.title })),
    reminderTitle,
  );
  if (!matched) return `Não encontrei um lembrete chamado "${reminderTitle}".`;

  const data: Record<string, unknown> = {};
  if (action.title) data.title = action.title;
  if (action.dueDate) {
    const dueDate = action.dueDate as string;
    if (/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) data.dueDate = dueDate;
  }
  if (action.amount !== undefined && action.amount !== null) data.amount = Number(action.amount);
  if (action.note !== undefined) data.note = action.note;

  if (Object.keys(data).length === 0) return "Nenhuma alteração informada para o lembrete.";

  await prisma.reminder.update({ where: { id: matched.id }, data });

  const changes: string[] = [];
  if (data.title) changes.push(`título: "${data.title}"`);
  if (data.dueDate) changes.push(`data: ${data.dueDate}`);
  if (data.amount !== undefined) changes.push(`valor: R$ ${Number(data.amount).toFixed(2).replace(".", ",")}`);
  if (data.note !== undefined) changes.push(`descrição: "${data.note}"`);
  return `Lembrete "${matched.name}" atualizado! ✏️ ${changes.join(", ")}`;
}

async function execDeleteReminder(userId: string, action: Record<string, unknown>): Promise<string> {
  const reminderTitle = action.reminderTitle as string;
  if (!reminderTitle) return "Para excluir um lembrete, preciso saber qual. Qual o nome?";

  const reminders = await prisma.reminder.findMany({
    where: { userId, resolved: false, deletedAt: null },
  });
  const filterDate = action.dueDate as string | undefined;
  const candidates = filterDate
    ? reminders.filter((r) => r.dueDate === filterDate)
    : reminders;
  const matched = findBestMatch(
    (candidates.length > 0 ? candidates : reminders).map((r) => ({ id: r.id, name: r.title })),
    reminderTitle,
  );
  if (!matched) return `Não encontrei um lembrete chamado "${reminderTitle}".`;

  await prisma.reminder.update({ where: { id: matched.id }, data: { deletedAt: new Date() } });
  return `Lembrete "${matched.name}" excluído! 🗑️`;
}

async function execResolveReminder(userId: string, action: Record<string, unknown>): Promise<string> {
  const reminderTitle = action.reminderTitle as string;
  if (!reminderTitle) return "Para resolver um lembrete, preciso saber qual. Qual o nome?";

  const reminders = await prisma.reminder.findMany({
    where: { userId, resolved: false, deletedAt: null },
  });
  const filterDate = action.dueDate as string | undefined;
  const candidates = filterDate
    ? reminders.filter((r) => r.dueDate === filterDate)
    : reminders;
  const matched = findBestMatch(
    (candidates.length > 0 ? candidates : reminders).map((r) => ({ id: r.id, name: r.title })),
    reminderTitle,
  );
  if (!matched) return `Não encontrei um lembrete pendente chamado "${reminderTitle}".`;

  await prisma.reminder.update({
    where: { id: matched.id },
    data: { resolved: true, resolvedAt: new Date() },
  });

  // Award XP
  const stats = await prisma.userStats.findUnique({ where: { userId } });
  if (stats) {
    const newXp = stats.totalXp + REWARDS.REMINDER_RESOLVE.xp;
    const { level, title } = calculateLevel(newXp);
    await prisma.userStats.update({
      where: { userId },
      data: {
        totalXp: { increment: REWARDS.REMINDER_RESOLVE.xp },
        totalCoins: { increment: REWARDS.REMINDER_RESOLVE.coins },
        level,
        title,
      },
    });
    logAudit({ userId, action: "xp_earn", amount: REWARDS.REMINDER_RESOLVE.xp, field: "totalXp", before: stats.totalXp, after: newXp, source: "whatsapp", detail: `Lembrete: ${matched.name}` }).catch(() => {});
    return `Lembrete "${matched.name}" resolvido! ✅ +${REWARDS.REMINDER_RESOLVE.xp} XP, +${REWARDS.REMINDER_RESOLVE.coins} 🪙`;
  }
  return `Lembrete "${matched.name}" resolvido! ✅`;
}

async function execEditTask(userId: string, action: Record<string, unknown>): Promise<string> {
  const taskTitle = action.taskTitle as string;
  if (!taskTitle) return "Para editar uma tarefa, preciso saber qual. Qual o título?";

  const tasks = await prisma.task.findMany({
    where: { userId },
  });
  const filterDate = action.taskDate as string | undefined;
  const candidates = filterDate
    ? tasks.filter((t) => t.date === filterDate)
    : tasks;
  const matched = findBestMatch(
    (candidates.length > 0 ? candidates : tasks).map((t) => ({ id: t.id, name: t.title })),
    taskTitle,
  );
  if (!matched) return `Não encontrei uma tarefa chamada "${taskTitle}".`;

  const data: Record<string, unknown> = {};
  if (action.title) data.title = action.title;
  if (action.date) data.date = action.date;
  if (action.priority) data.priority = action.priority;
  if (action.time !== undefined) data.time = action.time || null;

  if (Object.keys(data).length === 0) return "Nenhuma alteração informada para a tarefa.";

  await prisma.task.update({ where: { id: matched.id }, data });

  const changes: string[] = [];
  if (data.title) changes.push(`título: "${data.title}"`);
  if (data.date) changes.push(`data: ${data.date}`);
  if (data.priority) changes.push(`prioridade: ${data.priority}`);
  return `Tarefa "${matched.name}" atualizada! ✏️ ${changes.join(", ")}`;
}

async function execDeleteTask(userId: string, action: Record<string, unknown>): Promise<string> {
  const taskTitle = action.taskTitle as string;
  if (!taskTitle) return "Para excluir uma tarefa, preciso saber qual. Qual o título?";

  const tasks = await prisma.task.findMany({
    where: { userId },
  });
  const filterDate = action.taskDate as string | undefined;
  const candidates = filterDate
    ? tasks.filter((t) => t.date === filterDate)
    : tasks;
  const matched = findBestMatch(
    (candidates.length > 0 ? candidates : tasks).map((t) => ({ id: t.id, name: t.title })),
    taskTitle,
  );
  if (!matched) return `Não encontrei uma tarefa chamada "${taskTitle}".`;

  await prisma.task.delete({ where: { id: matched.id } });
  return `Tarefa "${matched.name}" excluída! 🗑️`;
}

async function execUndoTask(userId: string, action: Record<string, unknown>): Promise<string> {
  const taskTitle = action.taskTitle as string;
  if (!taskTitle) return "Para desmarcar uma tarefa, preciso saber qual. Qual o título?";

  const tasks = await prisma.task.findMany({
    where: { userId, completed: true },
  });
  const filterDate = action.taskDate as string | undefined;
  const candidates = filterDate
    ? tasks.filter((t) => t.date === filterDate)
    : tasks;
  const matched = findBestMatch(
    (candidates.length > 0 ? candidates : tasks).map((t) => ({ id: t.id, name: t.title })),
    taskTitle,
  );
  if (!matched) return `Não encontrei uma tarefa concluída chamada "${taskTitle}".`;

  await prisma.task.update({
    where: { id: matched.id },
    data: { completed: false, completedAt: null },
  });
  return `Tarefa "${matched.name}" desmarcada! ↩️`;
}

async function execEditEvent(userId: string, action: Record<string, unknown>): Promise<string> {
  const { syncEventToGoogle } = await import("@/lib/google-calendar");
  const eventTitle = action.eventTitle as string;
  if (!eventTitle) return "Para editar um evento, preciso saber qual. Qual o título?";

  const events = await prisma.event.findMany({ where: { userId } });
  const filterDate = action.eventDate as string | undefined;
  const candidates = filterDate
    ? events.filter((e) => e.startDate === filterDate)
    : events;
  const matched = findBestMatch(
    (candidates.length > 0 ? candidates : events).map((e) => ({ id: e.id, name: e.title })),
    eventTitle,
  );

  // F3: fallback — se override determinístico marcou auto-create e não achou, cria
  if (!matched) {
    if (action._autoCreateIfMissing) {
      const startDate = (action.startDate as string) || getServerDate();
      const startTime = action.startTime as string | undefined;
      const createAction: Record<string, unknown> = {
        type: "event",
        title: eventTitle,
        startDate,
        startTime: startTime || null,
        endTime: (action.endTime as string) || (startTime ? addHourString(startTime) : null),
        allDay: !startTime,
        category: "pessoal",
        recurrence: (action.recurrence as string) || null,
        weekdays: (action.weekdays as string) || null,
        description: null,
      };
      return await execEvent(userId, createAction);
    }
    return `Não encontrei um evento chamado "${eventTitle}".`;
  }

  const data: Record<string, unknown> = {};
  if (action.title) data.title = action.title;
  if (action.startDate) {
    data.startDate = action.startDate;
    data.endDate = action.startDate;
  }
  if (action.startTime) {
    data.startTime = action.startTime;
    data.allDay = false;
    if (!action.endTime) {
      const [h, m] = (action.startTime as string).split(":").map(Number);
      data.endTime = `${String((h + 1) % 24).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    }
  }
  if (action.endTime) data.endTime = action.endTime;
  if (action.recurrence !== undefined) data.recurrence = (action.recurrence as string) || null;
  if (action.recurrenceEnd !== undefined) data.recurrenceEnd = (action.recurrenceEnd as string) || null;

  if (Object.keys(data).length === 0) return "Nenhuma alteração informada para o evento.";

  const event = await prisma.event.update({ where: { id: matched.id }, data });
  syncEventToGoogle(userId, event).catch((err: unknown) =>
    console.error("[google-calendar] Sync error from WhatsApp edit:", err)
  );

  const changes: string[] = [];
  if (data.title) changes.push(`título: "${data.title}"`);
  if (data.startDate) changes.push(`data: ${data.startDate}`);
  if (data.startTime) changes.push(`horário: ${data.startTime}`);
  if (data.recurrence) changes.push(`recorrência: ${data.recurrence}`);
  if (data.recurrenceEnd) changes.push(`até: ${data.recurrenceEnd}`);
  return `Evento "${matched.name}" atualizado! ✏️ ${changes.join(", ")}`;
}

async function execDeleteEvent(userId: string, action: Record<string, unknown>): Promise<string> {
  const eventTitle = action.eventTitle as string;
  if (!eventTitle) return "Para excluir um evento, preciso saber qual. Qual o título?";

  const events = await prisma.event.findMany({ where: { userId } });
  const filterDate = action.eventDate as string | undefined;
  const candidates = filterDate
    ? events.filter((e) => e.startDate === filterDate)
    : events;
  const matched = findBestMatch(
    (candidates.length > 0 ? candidates : events).map((e) => ({ id: e.id, name: e.title })),
    eventTitle,
  );
  if (!matched) return `Não encontrei um evento chamado "${eventTitle}".`;

  // Ask for confirmation before deleting
  pendingDeletions.set(userId, {
    type: "delete_event",
    resolvedId: matched.id,
    resolvedName: matched.name,
    expiresAt: Date.now() + 60_000, // 60s to confirm
  });
  return `Confirma excluir o evento "${matched.name}"? Responda *sim* ou *não*.`;
}

async function execEditHabit(userId: string, action: Record<string, unknown>): Promise<string> {
  const habitName = action.habitName as string;
  if (!habitName) return "Para editar um hábito, preciso saber qual. Qual o nome?";

  const habits = await prisma.habit.findMany({ where: { userId } });
  const matched = findBestMatch(habits.map((h) => ({ id: h.id, name: h.name })), habitName);
  if (!matched) return `Não encontrei um hábito chamado "${habitName}".`;

  const data: Record<string, unknown> = {};
  if (action.name) data.name = action.name;
  if (action.icon) data.icon = action.icon;
  if (action.dailyFrequency) data.dailyFrequency = Number(action.dailyFrequency);
  if (action.monthlyGoal) data.monthlyGoal = Number(action.monthlyGoal);
  // F8: só preencher time se foi explicitamente fornecido (não null)
  if (action.time !== undefined && action.time !== null) data.time = action.time;
  if (action.category) data.category = action.category;

  if (Object.keys(data).length === 0) {
    return `Pra editar "${matched.name}", me diz o que mudar — nome, horário, frequência ou categoria.`;
  }

  await prisma.habit.update({ where: { id: matched.id }, data });

  const changes: string[] = [];
  if (data.name) changes.push(`nome: "${data.name}"`);
  if (data.dailyFrequency) changes.push(`frequência: ${data.dailyFrequency}x/dia`);
  if (data.time) changes.push(`horário: ${data.time}`);
  if (data.category) changes.push(`categoria: ${data.category}`);
  return `Hábito "${matched.name}" atualizado! ✏️ ${changes.join(", ")}`;
}

async function execDeleteHabit(userId: string, action: Record<string, unknown>): Promise<string> {
  const habitName = action.habitName as string;
  if (!habitName) return "Para excluir um hábito, preciso saber qual. Qual o nome?";

  const habits = await prisma.habit.findMany({ where: { userId } });
  const matched = findBestMatch(habits.map((h) => ({ id: h.id, name: h.name })), habitName);
  if (!matched) return `Não encontrei um hábito chamado "${habitName}".`;

  // Ask for confirmation before deleting
  pendingDeletions.set(userId, {
    type: "delete_habit",
    resolvedId: matched.id,
    resolvedName: matched.name,
    expiresAt: Date.now() + 60_000, // 60s to confirm
  });
  return `Confirma excluir o hábito "${matched.name}"? Responda *sim* ou *não*.`;
}

async function execUndoHabit(userId: string, action: Record<string, unknown>): Promise<string> {
  const habitName = action.habitName as string;
  if (!habitName) return "Para desmarcar um hábito, preciso saber qual. Qual o nome?";

  const today = getServerDate();
  const targetDate = action.date as string | undefined;
  const date = targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate) ? targetDate : today;
  const isToday = date === today;
  const dateLabel = isToday ? "hoje" : date;

  const habits = await prisma.habit.findMany({ where: { userId } });
  const matched = findBestMatch(habits.map((h) => ({ id: h.id, name: h.name })), habitName);
  if (!matched) return `Não encontrei um hábito chamado "${habitName}".`;

  const completion = await prisma.completion.findFirst({
    where: { habitId: matched.id, date, userId },
  });
  if (!completion) return `O hábito "${matched.name}" não está marcado ${dateLabel}.`;

  const habit = habits.find((h) => h.id === matched.id)!;
  const freq = habit.dailyFrequency ?? 1;

  if (freq > 1 && completion.count > 1) {
    await prisma.completion.update({
      where: { id: completion.id },
      data: { count: { decrement: 1 } },
    });
  } else {
    await prisma.completion.delete({ where: { id: completion.id } });
  }

  // Reverse XP
  const stats = await prisma.userStats.findUnique({ where: { userId } });
  if (stats) {
    const xpToRemove = REWARDS.HABIT_COMPLETE.xp;
    const newXp = Math.max(0, stats.totalXp - xpToRemove);
    const { level, title } = calculateLevel(newXp);
    await prisma.userStats.update({
      where: { userId },
      data: { totalXp: newXp, level, title },
    });
    logAudit({ userId, action: "xp_lose", amount: -xpToRemove, field: "totalXp", before: stats.totalXp, after: newXp, source: "whatsapp", detail: `Undo hábito: ${matched.name}` }).catch(() => {});
  }

  return `Hábito "${matched.name}" desmarcado${isToday ? "" : ` (${dateLabel})`}! ↩️`;
}

/** Data (YYYY-MM-DD) de N dias atrás relativa ao dia do servidor (fuso BRT-safe). */
function dateDaysAgo(days: number): string {
  const d = new Date(`${getServerDate()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

function formatTransactionLabel(t: { type: string; amount: number; note: string | null; date: string }): string {
  const valor = `R$ ${t.amount.toFixed(2).replace(".", ",")}`;
  const [, month, day] = t.date.split("-");
  return `${t.type === "expense" ? "📤" : "📥"} ${valor}${t.note ? ` — ${t.note}` : ""} (${day}/${month})`;
}

/** Busca transações dos últimos 7 dias e filtra candidatas por nota e/ou valor. */
async function findTransactionCandidates(userId: string, note: string | null, amount: number | null) {
  const transactions = await prisma.transaction.findMany({
    where: { userId, date: { gte: dateDaysAgo(6) } },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });

  let candidates: typeof transactions = [];
  let matchedByNote = false;
  if (note) {
    const q = note.toLowerCase();
    candidates = transactions.filter((t) => {
      const n = (t.note || "").toLowerCase();
      return n.includes(q) || q.includes(n);
    });
    matchedByNote = candidates.length > 0;
  }
  if (!matchedByNote && amount) {
    candidates = transactions.filter((t) => t.amount === amount);
  }
  // 2+ candidatas e um valor citado → tenta afunilar pelo valor
  if (candidates.length > 1 && amount) {
    const byAmount = candidates.filter((t) => t.amount === amount);
    if (byAmount.length >= 1) candidates = byAmount;
  }
  return { candidates, matchedByNote };
}

function formatCandidateList(candidates: Array<{ type: string; amount: number; note: string | null; date: string }>): string {
  const list = candidates.slice(0, 3).map((t) => `• ${formatTransactionLabel(t)}`).join("\n");
  return `Encontrei ${candidates.length} transações parecidas:\n${list}\n\nQual delas? Me diga o valor exato ou o dia.`;
}

async function execDeleteTransaction(userId: string, action: Record<string, unknown>): Promise<string> {
  const note = (action.transactionNote as string) || null;
  const amount = action.transactionAmount ? Number(action.transactionAmount) : null;
  if (!note && !amount) return "Para excluir uma transação, preciso da descrição ou do valor. Qual transação?";

  const { candidates } = await findTransactionCandidates(userId, note, amount);
  if (candidates.length === 0) {
    return "Não encontrei essa transação nos últimos 7 dias. Me diga a descrição ou o valor exato — ex.: \"exclui a compra do mercado de ontem\".";
  }
  if (candidates.length > 1) return formatCandidateList(candidates);

  const matched = candidates[0];
  const label = formatTransactionLabel(matched);
  // Ação destrutiva → confirmação (mesmo gate de hábitos/eventos)
  pendingDeletions.set(userId, {
    type: "delete_transaction",
    resolvedId: matched.id,
    resolvedName: label,
    expiresAt: Date.now() + 60_000,
  });
  return `Confirma excluir ${label}? Responda *sim* ou *não*.`;
}

async function execEditTransaction(userId: string, action: Record<string, unknown>): Promise<string> {
  const note = (action.transactionNote as string) || null;
  const amount = action.transactionAmount ? Number(action.transactionAmount) : null;
  if (!note && !amount) return "Para editar uma transação, preciso da descrição ou do valor. Qual transação? Ex.: \"muda a compra do mercado para 20\".";

  const { candidates, matchedByNote } = await findTransactionCandidates(userId, note, amount);
  if (candidates.length === 0) {
    return "Não encontrei essa transação nos últimos 7 dias. Me diga a descrição ou o valor exato — ex.: \"muda a compra do mercado de ontem para 20\".";
  }
  if (candidates.length > 1) return formatCandidateList(candidates);

  const matched = candidates[0];

  const data: Record<string, unknown> = {};
  let newAmount = action.newAmount ? Number(action.newAmount) : null;
  // Salvaguarda: o classificador às vezes põe o valor NOVO em transactionAmount e
  // deixa newAmount vazio ("atualiza de R$ 10,00 para R$ 20,00"). Se a transação
  // foi encontrada pela DESCRIÇÃO e o valor citado difere do atual, é o valor novo.
  if (!newAmount && !action.newNote && matchedByNote && amount && amount !== matched.amount) {
    newAmount = amount;
  }
  if (newAmount && newAmount > 0) data.amount = newAmount;
  if (action.newNote) data.note = action.newNote;

  if (Object.keys(data).length === 0) {
    return `Encontrei ${formatTransactionLabel(matched)}. O que mudar — valor ou descrição? Ex.: "muda pra 20 reais".`;
  }

  await prisma.transaction.update({ where: { id: matched.id }, data });

  const parts: string[] = [];
  if (typeof data.amount === "number") {
    parts.push(`R$ ${matched.amount.toFixed(2).replace(".", ",")} → R$ ${data.amount.toFixed(2).replace(".", ",")}`);
  }
  if (data.note) parts.push(`"${matched.note || "sem descrição"}" → "${data.note}"`);
  return `Transação atualizada! ✏️ ${parts.join(" · ")}${FINANCE_LINK}`;
}

// ─────────── execRecurringTransaction ───────────
async function execRecurringTransaction(userId: string, action: Record<string, unknown>): Promise<string> {
  const txType = (action.txType as string) || (action.type === "recurring_transaction" ? "expense" : action.type as string);
  const amount = Number(action.amount);
  if (!amount || amount <= 0) {
    return "Pra criar uma despesa recorrente, preciso do valor. Quanto fica por mês?";
  }
  const frequency = ((action.frequency as string) || "monthly").toLowerCase();
  const validFreq = ["daily", "weekly", "biweekly", "monthly", "quarterly", "yearly"];
  if (!validFreq.includes(frequency)) {
    return `Frequência "${frequency}" não suportada. Tente: mensal, semanal, quinzenal, diário.`;
  }
  const dayOfMonth = action.dayOfMonth ? Number(action.dayOfMonth) : null;
  if (frequency === "monthly" && (!dayOfMonth || dayOfMonth < 1 || dayOfMonth > 31)) {
    return "Pra recorrência mensal, em qual dia do mês deve cair? (ex: dia 10)";
  }

  const note = (action.note as string) || null;
  const categoryHint = (action.categoryHint as string) || "";
  let category = await resolveCategoryForUser(userId, categoryHint, note || "");
  if (!category) {
    category = await prisma.category.findFirst({
      where: { name: "Outros", OR: [{ userId }, { isDefault: true }] },
      select: { id: true, name: true, emoji: true, color: true },
    });
  }
  if (!category) {
    category = await prisma.category.create({
      data: { userId, name: "Outros", emoji: "📦", color: "#64748b", isDefault: false },
      select: { id: true, name: true, emoji: true, color: true },
    });
  }

  try {
    await prisma.recurringTransaction.create({
      data: {
        userId,
        type: txType,
        amount,
        note,
        categoryId: category.id,
        frequency,
        dayOfMonth: dayOfMonth || 1,
        active: true,
      },
    });
  } catch (err) {
    console.error("[execRecurringTransaction] failed:", err);
    return "Não consegui criar a recorrência. Tenta de novo em instantes?";
  }

  const formatted = amount.toFixed(2).replace(".", ",");
  const freqLabel: Record<string, string> = {
    daily: "diária", weekly: "semanal", biweekly: "quinzenal",
    monthly: "mensal", quarterly: "trimestral", yearly: "anual",
  };
  const dayInfo = frequency === "monthly" && dayOfMonth ? ` (todo dia ${dayOfMonth})` : "";
  const label = txType === "income" ? "Receita recorrente" : "Despesa recorrente";
  return `🔁 ${label} de R$ ${formatted}${dayInfo} criada — ${freqLabel[frequency]}\nCategoria: ${category.emoji} ${category.name}`;
}

// ─────────── execAdjustBalance ───────────
async function execAdjustBalance(userId: string, action: Record<string, unknown>): Promise<string> {
  const target = Number(action.targetBalance);
  if (!Number.isFinite(target)) {
    return "Pra ajustar o saldo, preciso do valor alvo. Quanto deveria ser?";
  }

  // Soma atual de todas as transações do user (mesma lógica de /api/finance/adjust-balance)
  const txs = await prisma.transaction.findMany({
    where: { userId },
    select: { type: true, amount: true },
  });
  const currentBalance = txs.reduce((sum, t) => sum + (t.type === "income" ? t.amount : -t.amount), 0);
  const delta = target - currentBalance;

  if (Math.abs(delta) < 0.005) {
    return `Saldo já está em R$ ${currentBalance.toFixed(2).replace(".", ",")}. Nenhum ajuste necessário. ✅`;
  }

  // Garante categoria "Ajuste de saldo"
  const ADJ_NAME = "Ajuste de saldo";
  let cat = await prisma.category.findFirst({
    where: { userId, name: ADJ_NAME },
    select: { id: true },
  });
  if (!cat) {
    cat = await prisma.category.create({
      data: { userId, name: ADJ_NAME, emoji: "⚖️", color: "#64748b", isDefault: false },
      select: { id: true },
    });
  }

  const today = getServerDate();
  const isPositive = delta > 0;
  const reason = (action.reason as string) || `Ajuste manual: saldo de ${currentBalance.toFixed(2)} para ${target.toFixed(2)}`;

  await prisma.transaction.create({
    data: {
      userId,
      type: isPositive ? "income" : "expense",
      amount: Math.abs(delta),
      date: today,
      note: reason,
      categoryId: cat.id,
      source: "whatsapp",
      sourceRef: "balance-adjustment",
    },
  });

  const sign = isPositive ? "+" : "-";
  return `⚖️ Saldo ajustado: R$ ${currentBalance.toFixed(2).replace(".", ",")} → R$ ${target.toFixed(2).replace(".", ",")} (${sign}R$ ${Math.abs(delta).toFixed(2).replace(".", ",")})${FINANCE_LINK}`;
}

// ─────────── execQueryFinance ───────────
async function execQueryFinance(userId: string, action: Record<string, unknown>): Promise<string> {
  const metric = (action.metric as string) || "expense_total";
  const category = (action.category as string) || null;
  const period = (action.period as string) || "month";

  const today = getServerDate();
  const todayDate = new Date(today + "T12:00:00");

  // Calcular range YYYY-MM-DD
  let from: string;
  let to: string;
  let periodLabel: string;
  switch (period) {
    case "today":
      from = today; to = today; periodLabel = "hoje"; break;
    case "yesterday": {
      const y = new Date(todayDate); y.setDate(y.getDate() - 1);
      from = y.toISOString().slice(0, 10); to = from; periodLabel = "ontem"; break;
    }
    case "this_week": {
      const start = new Date(todayDate);
      const dow = start.getDay() || 7; // tratar domingo como 7
      start.setDate(start.getDate() - dow + 1);
      from = start.toISOString().slice(0, 10);
      to = today; periodLabel = "esta semana"; break;
    }
    case "last_7_days": {
      const start = new Date(todayDate); start.setDate(start.getDate() - 6);
      from = start.toISOString().slice(0, 10); to = today; periodLabel = "nos últimos 7 dias"; break;
    }
    case "last_month": {
      const start = new Date(todayDate.getFullYear(), todayDate.getMonth() - 1, 1);
      const end = new Date(todayDate.getFullYear(), todayDate.getMonth(), 0);
      from = start.toISOString().slice(0, 10); to = end.toISOString().slice(0, 10); periodLabel = "no mês passado"; break;
    }
    case "year": {
      from = `${todayDate.getFullYear()}-01-01`; to = today; periodLabel = "este ano"; break;
    }
    case "month":
    default: {
      const start = new Date(todayDate.getFullYear(), todayDate.getMonth(), 1);
      const end = new Date(todayDate.getFullYear(), todayDate.getMonth() + 1, 0);
      from = start.toISOString().slice(0, 10); to = end.toISOString().slice(0, 10); periodLabel = "neste mês";
    }
  }

  const where: Record<string, unknown> = {
    userId,
    date: { gte: from, lte: to },
  };
  if (metric === "expense_total") where.type = "expense";
  if (metric === "income_total") where.type = "income";
  if (category) {
    where.category = { name: { equals: category, mode: "insensitive" } };
  }

  const txs = await prisma.transaction.findMany({
    where,
    select: { type: true, amount: true, note: true, date: true, category: { select: { name: true, emoji: true } } },
  });

  const periodRange = from === to ? from : `${from} a ${to}`;
  if (txs.length === 0) {
    if (category) return `Não encontrei despesas em ${category} ${periodLabel} (${periodRange}). 📭`;
    return `Não encontrei transações ${periodLabel} (${periodRange}). 📭`;
  }

  if (metric === "transaction_count") {
    return `${txs.length} transações ${periodLabel}.`;
  }
  if (metric === "balance") {
    const inc = txs.filter(t => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const exp = txs.filter(t => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const bal = inc - exp;
    return `📊 Saldo ${periodLabel}: R$ ${bal.toFixed(2).replace(".", ",")}\n📥 Receitas: R$ ${inc.toFixed(2).replace(".", ",")}\n📤 Despesas: R$ ${exp.toFixed(2).replace(".", ",")}${FINANCE_LINK}`;
  }

  // expense_total or income_total
  const total = txs.reduce((s, t) => s + t.amount, 0);
  const formatted = total.toFixed(2).replace(".", ",");
  const catLabel = category ? ` em ${category}` : "";
  const countSuffix = ` · ${txs.length} lançamento${txs.length > 1 ? "s" : ""}`;
  const header = metric === "income_total" ? "📥 Receitas" : "📤 Despesas";
  return `${header}${catLabel} ${periodLabel}: R$ ${formatted}${countSuffix}`;
}

// ─────────── execQueryTraining ───────────
async function execQueryTraining(userId: string, action: Record<string, unknown>): Promise<string> {
  const metric = (action.metric as string) || "templates";
  const exerciseQuery = (action.exercise as string | undefined)?.trim() || null;

  switch (metric) {
    case "today_workout": {
      const plan = await prisma.trainingPlan.findUnique({ where: { userId } });
      if (!plan) {
        const templates = await prisma.workoutTemplate.findMany({
          where: { userId, isActive: true },
          select: { name: true, label: true },
          orderBy: { position: "asc" },
        });
        if (templates.length === 0) return "Você ainda não tem plano de treino nem fichas montadas. Monta a sua em https://lumeonapp.com/training 💪";
        const list = templates.map(t => `  • ${t.label ? t.label + " — " : ""}${t.name}`).join("\n");
        return `Você não tem cronograma semanal definido, mas tem estas fichas:\n${list}\n\nEscolhe uma e bora! 💪`;
      }
      const planJson = plan.planJson as unknown as {
        weeklySchedule?: { day: string; templateLabel: string | null }[];
        templates?: { label: string; name: string; exercises: { exerciseName: string; sets: number; reps: string }[] }[];
      };
      const DAY_NAMES = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
      const todayName = DAY_NAMES[new Date(getServerDate() + "T12:00:00").getDay()];
      const entry = (planJson.weeklySchedule || []).find(d => d.day === todayName);
      if (!entry || !entry.templateLabel) {
        return `Hoje (${todayName}) é dia de descanso no seu plano. 😌 Aproveita pra recuperar!`;
      }
      const tpl = (planJson.templates || []).find(t => t.label === entry.templateLabel || t.name === entry.templateLabel);
      if (!tpl) return `Hoje (${todayName}) é treino *${entry.templateLabel}*. Vê os detalhes em https://lumeonapp.com/training 💪`;
      const lines = [`🏋️ *Treino de hoje (${todayName}): ${tpl.name}*`];
      for (const ex of tpl.exercises) lines.push(`  • ${ex.exerciseName} — ${ex.sets}x${ex.reps}`);
      return lines.join("\n");
    }

    case "last_session": {
      const last = await prisma.workoutSession.findFirst({
        where: { userId, status: "completed" },
        orderBy: { startedAt: "desc" },
        include: { sets: { where: { isWarmup: false }, orderBy: [{ exerciseName: "asc" }, { setNumber: "asc" }] } },
      });
      if (!last) return "Não encontrei nenhum treino finalizado ainda. Bora começar? 💪";
      const lines = [`🏋️ *Último treino — ${last.templateName || "Treino"} (${formatTrainingDate(last.date)})*`];
      const byExercise = new Map<string, { reps: number | null; weightKg: number | null }[]>();
      for (const s of last.sets) {
        if (!byExercise.has(s.exerciseName)) byExercise.set(s.exerciseName, []);
        byExercise.get(s.exerciseName)!.push({ reps: s.reps, weightKg: s.weightKg });
      }
      for (const [name, sets] of byExercise) {
        const summary = sets.map(s => `${s.weightKg != null ? s.weightKg + "kg" : "—"}×${s.reps ?? "?"}`).join(", ");
        lines.push(`  • ${name}: ${summary}`);
      }
      if (last.durationSec) lines.push(`\n⏱️ Duração: ${Math.round(last.durationSec / 60)}min`);
      return lines.join("\n");
    }

    case "exercise_history": {
      if (!exerciseQuery) return "Qual exercício você quer consultar? Ex: \"qual minha carga no supino?\"";
      const resolved = await resolveExerciseName(userId, exerciseQuery);
      if (!resolved) return `Não encontrei registros de "${exerciseQuery}". Quando treinar, me manda "fiz ${exerciseQuery} 3x10 com Xkg" que eu anoto! 💪`;
      const sets = await prisma.workoutSet.findMany({
        where: { session: { userId, status: "completed" }, exerciseName: resolved, isWarmup: false, weightKg: { not: null } },
        orderBy: { completedAt: "desc" },
        take: 30,
        select: { reps: true, weightKg: true, session: { select: { date: true } } },
      });
      if (sets.length === 0) return `Você tem "${resolved}" mas ainda sem cargas registradas. 💪`;
      const max = Math.max(...sets.map(s => s.weightKg!));
      const byDate = new Map<string, { reps: number | null; weightKg: number | null }[]>();
      for (const s of sets) {
        const d = s.session.date;
        if (!byDate.has(d)) byDate.set(d, []);
        if (byDate.get(d)!.length < 5) byDate.get(d)!.push({ reps: s.reps, weightKg: s.weightKg });
      }
      const lines = [`🏋️ *${resolved}*`, `🏅 Recorde (PR): ${max}kg`];
      let shown = 0;
      for (const [date, ds] of byDate) {
        if (shown >= 3) break;
        const summary = ds.map(s => `${s.weightKg}kg×${s.reps ?? "?"}`).join(", ");
        lines.push(`  ${formatTrainingDate(date)}: ${summary}`);
        shown++;
      }
      return lines.join("\n");
    }

    case "pr": {
      if (exerciseQuery) {
        const resolved = await resolveExerciseName(userId, exerciseQuery);
        if (!resolved) return `Não encontrei registros de "${exerciseQuery}" pra calcular seu recorde. 💪`;
        const agg = await prisma.workoutSet.aggregate({
          where: { session: { userId, status: "completed" }, exerciseName: resolved, isWarmup: false, weightKg: { not: null } },
          _max: { weightKg: true },
        });
        if (agg._max.weightKg == null) return `Ainda sem carga registrada em "${resolved}". 💪`;
        return `🏅 Seu recorde no *${resolved}* é ${agg._max.weightKg}kg! 🔥`;
      }
      const grouped = await prisma.workoutSet.groupBy({
        by: ["exerciseName"],
        where: { session: { userId, status: "completed" }, isWarmup: false, weightKg: { not: null } },
        _max: { weightKg: true },
      });
      if (grouped.length === 0) return "Você ainda não tem recordes registrados. Bora treinar! 💪";
      const sorted = grouped
        .filter(g => g._max.weightKg != null)
        .sort((a, b) => b._max.weightKg! - a._max.weightKg!)
        .slice(0, 10);
      const lines = ["🏅 *Seus recordes (PRs):*"];
      for (const g of sorted) lines.push(`  • ${g.exerciseName}: ${g._max.weightKg}kg`);
      return lines.join("\n");
    }

    case "frequency": {
      const { from, to, label } = trainingPeriodRange((action.period as string) || "this_week");
      const count = await prisma.workoutSession.count({
        where: { userId, status: "completed", date: { gte: from, lte: to } },
      });
      if (count === 0) return `Você não registrou treinos ${label}. Bora mudar isso? 💪`;
      return `🏋️ Você treinou *${count}x* ${label}! ${count >= 3 ? "Tá voando! 🔥" : "Bora manter o ritmo! 💪"}`;
    }

    case "templates":
    default: {
      const templates = await prisma.workoutTemplate.findMany({
        where: { userId, isActive: true },
        select: { name: true, label: true, _count: { select: { exercises: true } } },
        orderBy: { position: "asc" },
      });
      if (templates.length === 0) return "Você ainda não montou nenhuma ficha de treino. Cria a sua em https://lumeonapp.com/training 💪";
      const lines = ["🏋️ *Suas fichas de treino:*"];
      for (const t of templates) lines.push(`  • ${t.label ? t.label + " — " : ""}${t.name} (${t._count.exercises} exercícios)`);
      return lines.join("\n");
    }
  }
}

// ─────────── execLogWorkout ───────────
async function execLogWorkout(userId: string, action: Record<string, unknown>): Promise<string> {
  const exerciseName = (action.exercise as string | undefined)?.trim();
  if (!exerciseName) return "Qual exercício você fez? Ex: \"fiz supino 4x10 com 40kg\"";

  // Normaliza séries — aceita array explícito ou forma compacta (setCount/reps/weightKg)
  let sets: { reps: number | null; weightKg: number | null }[] = [];
  if (Array.isArray(action.sets)) {
    sets = (action.sets as Record<string, unknown>[]).map(s => ({
      reps: typeof s.reps === "number" ? s.reps : null,
      weightKg: typeof s.weightKg === "number" ? s.weightKg : null,
    }));
  } else if (typeof action.setCount === "number") {
    const reps = typeof action.reps === "number" ? action.reps : null;
    const weightKg = typeof action.weightKg === "number" ? action.weightKg : null;
    sets = Array.from({ length: action.setCount as number }, () => ({ reps, weightKg }));
  }
  if (sets.length === 0) return "Não entendi as séries. Me manda assim: \"fiz supino 4x10 com 40kg\" 💪";

  const date = getServerDate();
  const now = new Date();

  // Reaproveita a sessão do dia (ativa ou não) ou cria uma nova
  let session = await prisma.workoutSession.findFirst({
    where: { userId, date },
    orderBy: { startedAt: "desc" },
  });
  if (!session) {
    session = await prisma.workoutSession.create({
      data: { userId, date, startedAt: now, status: "active", templateName: "Treino via WhatsApp" },
    });
  }
  const sessionId = session.id;

  // Resolve o exercício na biblioteca (best-effort) pra vincular exerciseId e padronizar o nome
  const resolvedName = (await resolveExerciseName(userId, exerciseName)) || exerciseName;
  const exercise = await prisma.exercise.findFirst({
    where: { nameNormalized: normalize(resolvedName), OR: [{ isGlobal: true }, { createdByUserId: userId }] },
    select: { id: true, name: true },
  });
  const finalName = exercise?.name || resolvedName;

  // Continua a numeração de séries desse exercício na sessão
  const existing = await prisma.workoutSet.count({
    where: { sessionId, exerciseName: finalName },
  });

  await prisma.workoutSet.createMany({
    data: sets.map((s, i) => ({
      sessionId,
      exerciseName: finalName,
      exerciseId: exercise?.id || null,
      setNumber: existing + i + 1,
      reps: s.reps,
      weightKg: s.weightKg,
    })),
  });

  const summary = sets.map(s => `${s.weightKg != null ? s.weightKg + "kg" : "peso livre"}×${s.reps ?? "?"}`).join(", ");

  // Detecta novo recorde (compara com sessões finalizadas anteriores)
  let prNote = "";
  const maxThis = Math.max(...sets.map(s => s.weightKg ?? 0));
  if (maxThis > 0) {
    const prev = await prisma.workoutSet.aggregate({
      where: { session: { userId, status: "completed" }, exerciseName: finalName, isWarmup: false, weightKg: { not: null }, NOT: { sessionId } },
      _max: { weightKg: true },
    });
    if (prev._max.weightKg == null || maxThis > prev._max.weightKg) {
      prNote = `\n🏅 Novo recorde em ${finalName}: ${maxThis}kg! 🔥`;
    }
  }

  return `✅ Anotei ${sets.length} série${sets.length > 1 ? "s" : ""} de *${finalName}*: ${summary}${prNote}`;
}

// Resolve um nome livre de exercício para um nome já registrado pelo usuário ou existente na biblioteca.
async function resolveExerciseName(userId: string, query: string): Promise<string | null> {
  const logged = await prisma.workoutSet.findMany({
    where: { session: { userId } },
    select: { exerciseName: true },
    distinct: ["exerciseName"],
  });
  const match = findBestMatch(logged.map((s, i) => ({ id: String(i), name: s.exerciseName })), query);
  if (match) return match.name;

  const lib = await prisma.exercise.findMany({
    where: { OR: [{ isGlobal: true }, { createdByUserId: userId }] },
    select: { name: true },
  });
  const libMatch = findBestMatch(lib.map((e, i) => ({ id: String(i), name: e.name })), query);
  return libMatch?.name || null;
}

// ─────────── execQueryStudy ───────────
async function execQueryStudy(userId: string, action: Record<string, unknown>): Promise<string> {
  const metric = (action.metric as string) || "today";

  const plan = await prisma.studyPlan.findFirst({
    where: { userId, status: "active" },
    orderBy: { createdAt: "desc" },
    include: {
      subjects: {
        orderBy: { position: "asc" },
        select: { id: true, name: true, color: true, weight: true, position: true, topics: { select: { status: true } } },
      },
    },
  });
  if (!plan) {
    return "Você ainda não tem um plano de estudos! Crie o seu em https://lumeonapp.com/estudos — a IA monta tudo a partir do seu objetivo. 📚";
  }

  const now = new Date();
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  if (metric === "reviews") {
    const reviews = await prisma.studyReview.findMany({
      where: { userId, status: "pending", scheduledFor: { lte: endOfToday } },
      orderBy: { scheduledFor: "asc" },
      take: 6,
      include: { topic: { select: { name: true, subject: { select: { name: true } } } } },
    });
    if (reviews.length === 0) return "Nenhuma revisão pendente para hoje. Tudo em dia! 🎉";
    const lines = reviews
      .slice(0, 5)
      .map((r) => `• ${r.topic.name}${r.topic.subject?.name ? ` (${r.topic.subject.name})` : ""} — ${r.intervalDays}d`);
    const extra = reviews.length > 5 ? "\n…e tem mais!" : "";
    return `🔁 Revisões de hoje:\n${lines.join("\n")}${extra}\n\nResolve em https://lumeonapp.com/estudos e me conta! 💪`;
  }

  if (metric === "progress") {
    const topics = plan.subjects.flatMap((s) => s.topics);
    const done = topics.filter((t) => t.status === "done" || t.status === "mastered").length;
    const pct = topics.length ? Math.round((done / topics.length) * 100) : 0;
    const weekStart = startOfWeekBrt(now);
    const [weekAgg, streakSessions] = await Promise.all([
      prisma.studySession.aggregate({
        where: { userId, planId: plan.id, date: { gte: weekStart } },
        _sum: { durationSec: true },
      }),
      prisma.studySession.findMany({
        where: { userId, date: { gte: new Date(now.getTime() - 120 * 24 * 3600 * 1000) } },
        select: { date: true },
      }),
    ]);
    const weekH = Math.round(((weekAgg._sum.durationSec ?? 0) / 3600) * 10) / 10;
    const streak = computeStreakDays(streakSessions.map((s) => s.date), now);
    const goalLine = plan.weeklyHours ? ` de ${plan.weeklyHours}h da meta` : "";
    const streakLine = streak > 1 ? `\n🔥 Streak de estudo: ${streak} dias` : "";
    return `📚 *${plan.title}*\n✅ ${done}/${topics.length} tópicos concluídos (${pct}%)\n⏱️ Essa semana: ${weekH}h${goalLine}${streakLine}`;
  }

  if (metric === "frequency") {
    const weekStart = startOfWeekBrt(now);
    const agg = await prisma.studySession.aggregate({
      where: { userId, date: { gte: weekStart } },
      _sum: { durationSec: true },
      _count: true,
    });
    const h = Math.round(((agg._sum.durationSec ?? 0) / 3600) * 10) / 10;
    if (!agg._count) return "Você ainda não estudou essa semana. Que tal uma sessão agora? 📚";
    return `Essa semana você estudou ${h}h em ${agg._count} ${agg._count === 1 ? "sessão" : "sessões"}. 📚`;
  }

  // metric === "today" (padrão): fila do ciclo + revisões
  const weekStart = startOfWeekBrt(now);
  const [weekPerSubject, reviewsDue] = await Promise.all([
    prisma.studySession.groupBy({
      by: ["subjectId"],
      where: { userId, planId: plan.id, subjectId: { not: null }, date: { gte: weekStart } },
      _sum: { durationSec: true },
    }),
    prisma.studyReview.count({ where: { userId, status: "pending", scheduledFor: { lte: endOfToday } } }),
  ]);
  const weekSecMap = new Map(weekPerSubject.map((p) => [p.subjectId, p._sum.durationSec ?? 0]));
  const queue = computeStudyQueue(
    plan.subjects.map((s) => ({
      id: s.id,
      name: s.name,
      color: s.color,
      weight: s.weight,
      position: s.position,
      weekSeconds: weekSecMap.get(s.id) ?? 0,
    })),
  );
  if (queue.length === 0) {
    return `Seu plano *${plan.title}* ainda não tem matérias. Adicione em https://lumeonapp.com/estudos 📚`;
  }
  const first = queue[0];
  const next = queue.slice(1, 3).map((q) => q.name);
  const reasonText =
    first.reason === "no_study_yet"
      ? "ainda sem estudo essa semana"
      : first.reason === "behind_target"
        ? "abaixo da fatia ideal da semana"
        : "em dia";
  const nextLine = next.length ? `\nDepois: ${next.join(", ")}` : "";
  const reviewLine = reviewsDue > 0 ? `\n🔁 ${reviewsDue} ${reviewsDue === 1 ? "revisão esperando" : "revisões esperando"} hoje` : "";
  return `📚 Agora no ciclo: *${first.name}* (${reasonText})${nextLine}${reviewLine}\n\nQuando terminar, me fala "estudei X minutos de ${first.name}" que eu registro! ✍️`;
}

// ─────────── execLogStudy ───────────
async function execLogStudy(userId: string, action: Record<string, unknown>): Promise<string> {
  const subjectQuery = (action.subject as string | undefined)?.trim();
  const minutes = typeof action.minutes === "number" ? Math.round(action.minutes) : 0;
  if (minutes < 1) return 'Quanto tempo você estudou? Ex: "estudei 50 minutos de matemática"';
  if (minutes > 720) return "Mais de 12 horas? 👀 Me manda o tempo real da sessão que eu registro.";

  const plan = await prisma.studyPlan.findFirst({
    where: { userId, status: "active" },
    orderBy: { createdAt: "desc" },
    include: {
      subjects: {
        orderBy: { position: "asc" },
        select: { id: true, name: true, topics: { select: { id: true, name: true } } },
      },
    },
  });
  if (!plan) {
    return "Você ainda não tem um plano de estudos! Crie em https://lumeonapp.com/estudos e depois é só me contar o que estudou. 📚";
  }

  // Resolve a matéria por fuzzy match; sem match claro, lista as opções
  let subject: { id: string; name: string; topics: { id: string; name: string }[] } | null = null;
  if (subjectQuery && plan.subjects.length > 0) {
    const match = findBestMatch(
      plan.subjects.map((s) => ({ id: s.id, name: s.name })),
      subjectQuery,
    );
    subject = match ? plan.subjects.find((s) => s.id === match.id) ?? null : null;
    if (!subject) {
      const names = plan.subjects.map((s) => s.name).join(", ");
      return `Não achei a matéria "${subjectQuery}" no seu plano. Suas matérias: ${names}. De qual delas foi o estudo?`;
    }
  }

  // Tópico (opcional) dentro da matéria — é ele que liga à revisão espaçada
  let topicId: string | null = null;
  let topicNote = "";
  const topicQuery = (action.topic as string | undefined)?.trim();
  if (topicQuery && subject) {
    const tMatch = findBestMatch(subject.topics, topicQuery);
    if (tMatch) topicId = tMatch.id;
    else topicNote = `\n(não achei o tópico "${topicQuery}" no plano — registrei na matéria)`;
  }

  const KINDS: SessionKind[] = ["theory", "exercises", "review", "simulation"];
  const kind: SessionKind = KINDS.includes(action.kind as SessionKind) ? (action.kind as SessionKind) : "theory";

  const result = await recordStudySession({
    userId,
    planId: plan.id,
    subjectId: subject?.id ?? null,
    topicId,
    durationSec: minutes * 60,
    kind,
    planWeeklyHours: plan.weeklyHours,
  });

  const where = subject ? ` de *${subject.name}*` : "";
  const extras: string[] = [];
  if (result.reviewCompleted) extras.push("revisão do tópico concluída ✓");
  else if (result.reviewScheduled) extras.push("1ª revisão agendada pra amanhã 🔁");
  if (result.weekGoalReached) extras.push("🎯 meta semanal batida!");
  if (result.leveledUp) extras.push(`⬆️ Level ${result.newLevel}: ${result.newTitle}!`);
  for (const b of result.newBadges) extras.push(`🏅 Badge: ${b.badge.name}`);
  const extraLine = extras.length ? `\n${extras.join(" · ")}` : "";

  return `✅ Sessão registrada: ${minutes} min${where} (+${result.xp} XP, +${result.coins} 🪙)${extraLine}${topicNote}`;
}

function formatTrainingDate(date: string): string {
  const today = getServerDate();
  if (date === today) return "hoje";
  const y = new Date(today + "T12:00:00");
  y.setDate(y.getDate() - 1);
  if (date === y.toISOString().slice(0, 10)) return "ontem";
  return new Date(date + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

function trainingPeriodRange(period: string): { from: string; to: string; label: string } {
  const today = getServerDate();
  const todayDate = new Date(today + "T12:00:00");
  switch (period) {
    case "last_7_days": {
      const s = new Date(todayDate); s.setDate(s.getDate() - 6);
      return { from: s.toISOString().slice(0, 10), to: today, label: "nos últimos 7 dias" };
    }
    case "month": {
      const s = new Date(todayDate.getFullYear(), todayDate.getMonth(), 1);
      return { from: s.toISOString().slice(0, 10), to: today, label: "neste mês" };
    }
    case "last_month": {
      const s = new Date(todayDate.getFullYear(), todayDate.getMonth() - 1, 1);
      const e = new Date(todayDate.getFullYear(), todayDate.getMonth(), 0);
      return { from: s.toISOString().slice(0, 10), to: e.toISOString().slice(0, 10), label: "no mês passado" };
    }
    case "this_week":
    default: {
      const s = new Date(todayDate);
      const dow = s.getDay() || 7;
      s.setDate(s.getDate() - dow + 1);
      return { from: s.toISOString().slice(0, 10), to: today, label: "esta semana" };
    }
  }
}

// ─────────── execTransfer ───────────
async function execTransfer(userId: string, action: Record<string, unknown>): Promise<string> {
  const amount = Number(action.amount);
  if (!amount || amount <= 0) {
    return "Pra registrar a transferência, preciso do valor. Quanto foi?";
  }
  const fromName = ((action.fromAccount as string) || "").trim();
  const toName = ((action.toAccount as string) || "").trim();
  if (!fromName) return "De qual conta saiu o valor?";
  if (!toName) return "Para qual conta foi o valor?";

  const accounts = await prisma.bankAccount.findMany({
    where: { userId, archived: false },
    select: { id: true, name: true },
  });
  if (accounts.length < 2) {
    return "Pra fazer transferência você precisa de pelo menos 2 contas cadastradas. Cria as contas em /finance/contas e tenta de novo.";
  }

  const fromMatch = findBestMatch(accounts, fromName);
  const toMatch = findBestMatch(accounts, toName);
  if (!fromMatch) return `Não encontrei a conta "${fromName}". Suas contas: ${accounts.map(a => a.name).join(", ")}.`;
  if (!toMatch) return `Não encontrei a conta "${toName}". Suas contas: ${accounts.map(a => a.name).join(", ")}.`;
  if (fromMatch.id === toMatch.id) return "Origem e destino não podem ser a mesma conta.";

  const today = getServerDate();
  const userDate = typeof action.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(action.date) ? action.date : null;
  const date = userDate || today;

  // Garante categoria "Transferência"
  let cat = await prisma.category.findFirst({
    where: { userId, name: "Transferência" },
    select: { id: true },
  });
  if (!cat) {
    cat = await prisma.category.create({
      data: { userId, name: "Transferência", emoji: "↔️", color: "#64748b", isDefault: false },
      select: { id: true },
    });
  }

  await prisma.$transaction(async (tx) => {
    await tx.transaction.create({
      data: {
        userId,
        type: "transfer",
        amount,
        date,
        note: (action.note as string) ?? null,
        categoryId: cat!.id,
        bankAccountId: fromMatch.id,
        toBankAccountId: toMatch.id,
        source: "whatsapp",
      },
    });
    await tx.bankAccount.update({
      where: { id: fromMatch.id },
      data: { balance: { decrement: amount } },
    });
    await tx.bankAccount.update({
      where: { id: toMatch.id },
      data: { balance: { increment: amount } },
    });
  });

  const formatted = amount.toFixed(2).replace(".", ",");
  return `↔️ Transferência de R$ ${formatted} registrada\n${fromMatch.name} → ${toMatch.name}`;
}

async function execDeleteMeal(userId: string, action: Record<string, unknown>): Promise<string> {
  const mealType = action.mealType as string;
  if (!mealType) return "Para excluir uma refeição, preciso saber qual. Café da manhã, almoço, jantar ou lanche?";

  const date = getServerDate();
  const meal = await prisma.meal.findFirst({
    where: { userId, date, type: mealType },
  });
  if (!meal) {
    const labels: Record<string, string> = { breakfast: "café da manhã", lunch: "almoço", dinner: "jantar", snack: "lanche" };
    return `Não encontrei ${labels[mealType] || "essa refeição"} registrado hoje.`;
  }

  await prisma.meal.delete({ where: { id: meal.id } });
  const labels: Record<string, string> = { breakfast: "Café da manhã", lunch: "Almoço", dinner: "Jantar", snack: "Lanche" };
  return `${labels[mealType] || "Refeição"} excluído! 🗑️`;
}

async function execEditMeal(userId: string, action: Record<string, unknown>): Promise<string> {
  const mealType = action.mealType as string;
  if (!mealType) return "Para editar uma refeição, preciso saber qual. Café da manhã, almoço, jantar ou lanche?";

  const date = getServerDate();
  const meal = await prisma.meal.findFirst({ where: { userId, date, type: mealType } });

  const labels: Record<string, string> = { breakfast: "café da manhã", lunch: "almoço", dinner: "jantar", snack: "lanche" };
  if (!meal) {
    return `Não encontrei ${labels[mealType] || "essa refeição"} registrado hoje.`;
  }

  const data: Record<string, unknown> = {};
  if (action.description) data.note = action.description;
  if (action.quality) data.quality = action.quality;

  if (Object.keys(data).length === 0) return "Nenhuma alteração informada para a refeição.";

  await prisma.meal.update({ where: { id: meal.id }, data });

  const labelsUpper: Record<string, string> = { breakfast: "Café da manhã", lunch: "Almoço", dinner: "Jantar", snack: "Lanche" };
  const changes: string[] = [];
  if (data.note) changes.push(`descrição: "${data.note}"`);
  if (data.quality) changes.push(`qualidade: ${data.quality}`);
  return `${labelsUpper[mealType] || "Refeição"} atualizado! ✏️ ${changes.join(", ")}`;
}

async function execUndoWater(userId: string, action: Record<string, unknown>): Promise<string> {
  const ml = Number(action.milliliters) || 250;
  const date = getServerDate();

  const existing = await prisma.waterIntake.findUnique({
    where: { userId_date: { userId, date } },
  });
  if (!existing || existing.milliliters <= 0) return "Não há água registrada hoje para remover.";

  const settings = await prisma.settings.findUnique({
    where: { userId },
    select: { waterGoalMl: true },
  });
  const waterGoal = settings?.waterGoalMl ?? 2500;
  const newMl = Math.max(0, existing.milliliters - ml);

  if (newMl === 0) {
    await prisma.waterIntake.delete({ where: { userId_date: { userId, date } } });
  } else {
    await prisma.waterIntake.update({
      where: { userId_date: { userId, date } },
      data: { milliliters: newMl, goalReached: newMl >= waterGoal },
    });
  }

  return `💧 -${ml}ml removido! Total: ${newMl}ml`;
}

async function execUndoCheckIn(userId: string): Promise<string> {
  const date = getServerDate();
  const day = await prisma.day.findFirst({
    where: { userId, date, status: "active" },
  });
  if (!day) return "Você não tem um check-in ativo para desfazer.";

  // Check if there are completions today
  const completions = await prisma.completion.findMany({
    where: { userId, date },
  });
  if (completions.length > 0) {
    const habits = await prisma.habit.findMany({
      where: { id: { in: completions.map((c) => c.habitId) }, userId },
      select: { name: true },
    });
    const names = habits.map((h) => h.name).join(", ");
    return `Não é possível desfazer o check-in com hábitos já marcados.\nDesmarque primeiro: ${names}.`;
  }

  await prisma.day.update({
    where: { id: day.id },
    data: { status: "pending", checkInAt: null },
  });
  return "Check-in desfeito! ↩️";
}

async function execUndoCheckOut(userId: string): Promise<string> {
  const today = getServerDate();
  const yesterday = getServerYesterday();
  // Look for completed day today or yesterday
  const day = await prisma.day.findFirst({
    where: { userId, status: "completed", date: { in: [today, yesterday] } },
    orderBy: { checkOutAt: "desc" },
  });
  if (!day) return "Não encontrei um check-out recente para desfazer.";

  // Check if all habits were completed (to reverse bonus)
  const [habits, completions, stats] = await Promise.all([
    prisma.habit.findMany({ where: { userId } }),
    prisma.completion.findMany({ where: { date: day.date, userId } }),
    prisma.userStats.findFirst({ where: { userId } }),
  ]);

  const allCompleted = habits.length > 0 && habits.every((h) => {
    const comp = completions.find((c) => c.habitId === h.id);
    return (comp?.count ?? 0) >= (h.dailyFrequency ?? 1);
  });

  // Reopen day
  await prisma.day.update({
    where: { id: day.id },
    data: { status: "active", checkOutAt: null },
  });

  // Reverse all-habits bonus if applicable
  if (allCompleted && stats) {
    const bonusXp = REWARDS.ALL_HABITS_BONUS.xp;
    const bonusCoins = REWARDS.ALL_HABITS_BONUS.coins;
    const newXp = Math.max(0, stats.totalXp - bonusXp);
    const { level, title } = calculateLevel(newXp);
    await prisma.userStats.update({
      where: { userId },
      data: {
        totalXp: newXp,
        totalCoins: { decrement: bonusCoins },
        level,
        title,
      },
    });
    logAudit({ userId, action: "xp_lose", amount: -bonusXp, field: "totalXp", before: stats.totalXp, after: newXp, source: "whatsapp", detail: "Undo checkout: bônus revertido" }).catch(() => {});
    return `Check-out desfeito! ↩️ Dia reaberto. (-${bonusXp} XP, -${bonusCoins} 🪙 bônus revertido)`;
  }

  return "Check-out desfeito! ↩️ Dia reaberto.";
}

// ======== HELPERS ========

function addOneHour(time: string): string {
  try {
    const [h, m] = (time || "").split(":").map(Number);
    if (isNaN(h) || isNaN(m)) return "01:00";
    const newH = (h + 1) % 24;
    return `${String(newH).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  } catch {
    return "01:00";
  }
}


/**
 * Heurística determinística pós-GPT — corrige confusões comuns:
 * 1. undo_water → water quando texto contém "mais/+/outro/de novo/bebi/tomei" sem negação
 * 2. expense → income quando texto contém "recebi/ganhei/caiu/entrou/me pagaram" sem "paguei/gastei"
 * 3. edit_event flag para auto-create se evento não existir (marcação)
 */
function applyDeterministicOverrides(actions: Record<string, unknown>[], originalText: string): void {
  const t = normalize(originalText);

  for (const a of actions) {
    // F1: undo_water indevido
    if (a.type === "undo_water") {
      const hasAddIntent = /\b(mais|outro|outra|de novo|novamente|de novo)\b|\+\s*\d/.test(t);
      const hasDrinkVerb = /\b(bebi|tomei|engoli|virei)\b/.test(t);
      const hasRemoveVerb = /\b(tira|tirar|remov|desfa|cancel|errei|nao bebi|deduz|subtrai)/.test(t);
      if ((hasAddIntent || hasDrinkVerb) && !hasRemoveVerb) {
        a.type = "water";
      }
    }

    // F2: expense indevido (deveria ser income)
    if (a.type === "expense") {
      const hasIncomeVerb = /\b(recebi|receber|recebendo|ganhei|ganhar|ganhei|caiu|entrou|me pagaram|pagaram pra mim|cair na conta|pix de|veio|venda|vendi)\b/.test(t);
      const hasExpenseVerb = /\b(paguei|gastei|comprei|saiu|debito|debitei|torrei|gastar|pagar|comprar)\b/.test(t);
      if (hasIncomeVerb && !hasExpenseVerb) {
        a.type = "income";
        // categoryHint despesa não faz sentido em income — limpa
        if (a.categoryHint && /outros|despesa/i.test(String(a.categoryHint))) {
          a.categoryHint = null;
        }
      }
    }

    // F3 (parte 1): edit_event marcado pra auto-create se não existir
    // Heurística: se texto descreve novo compromisso ("vou começar", "vou", "todo dia", "toda terça",
    // "as 19", "as 07:00", horário/recorrência), é provavelmente CRIAÇÃO.
    if (a.type === "edit_event") {
      const hasCreateIntent = /\b(vou|comec|inicia|criar|cria|marca|agenda|toda(s)?\s+(segunda|terca|quarta|quinta|sexta|sabado|domingo|dia|semana))\b/.test(t);
      const hasEditIntent = /\b(muda|altera|atualiza|corrige|edita|move|adia|antecip|torna|coloca)/.test(t);
      if (hasCreateIntent && !hasEditIntent) {
        a._autoCreateIfMissing = true;
      }
    }
  }
}

// Stop-words pt-BR — não influenciam scoring
const STOP_WORDS = new Set(["de","da","do","das","dos","a","o","as","os","e","ou","no","na","em","com","para","por","que","um","uma","ao","à"]);

function findBestMatch(items: { id: string; name: string }[], query: string): { id: string; name: string } | null {
  if (items.length === 0) return null;
  const q = normalize(query);

  // Exact match first
  for (const item of items) {
    if (normalize(item.name) === q) return item;
  }

  // Contains match (whole-string)
  for (const item of items) {
    const iNorm = normalize(item.name);
    if (iNorm === q) return item;
    if (iNorm.includes(q) && q.length >= 4) return item;
    if (q.includes(iNorm) && iNorm.length >= 4) return item;
  }

  // Word overlap — penaliza palavras significativas da query que não casam (F4)
  const qWords = q.split(/\s+/).filter(w => w.length >= 2);
  const qSig = qWords.filter(w => !STOP_WORDS.has(w)); // significativas
  let bestItem: { id: string; name: string } | null = null;
  let bestScore = -Infinity;
  let bestCoverage = 0;

  for (const item of items) {
    const itemWords = normalize(item.name).split(/\s+/).filter(w => w.length >= 2);
    let positive = 0;
    let matchedSig = 0;
    for (const qw of qWords) {
      let bestLocal = 0;
      for (const iw of itemWords) {
        if (iw === qw) { bestLocal = Math.max(bestLocal, qw.length * 2); continue; }
        if (!STOP_WORDS.has(qw) && !STOP_WORDS.has(iw) && (iw.includes(qw) || qw.includes(iw)) && Math.min(qw.length, iw.length) >= 4) {
          bestLocal = Math.max(bestLocal, Math.min(qw.length, iw.length));
        }
      }
      if (bestLocal > 0 && !STOP_WORDS.has(qw)) matchedSig++;
      positive += bestLocal;
    }
    const unmatchedSig = qSig.length - matchedSig;
    const penalty = unmatchedSig * 5;
    const score = positive - penalty;
    const coverage = qSig.length > 0 ? matchedSig / qSig.length : 1;
    if (score > bestScore || (score === bestScore && coverage > bestCoverage)) {
      bestScore = score;
      bestCoverage = coverage;
      bestItem = item;
    }
  }

  // Threshold: se query tem >=2 palavras significativas, exige cobertura > 50%
  if (qSig.length >= 2 && bestCoverage <= 0.5) return null;
  if (qSig.length > 0) {
    if (bestScore < 4) return null;
  } else {
    if (bestScore < 3) return null;
  }
  return bestItem;
}

function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function addHourString(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  return `${String((h + 1) % 24).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

async function execSelectCharacter(userId: string, action: Record<string, unknown>): Promise<string> {
  const name = action.characterName as string;
  if (!name) return "Qual personagem você quer equipar?";

  const owned = await prisma.userCharacterPurchase.findMany({
    where: { userId },
    include: { character: { select: { id: true, name: true } } },
  });

  const match = findBestMatch(owned.map(o => ({ id: o.character.id, name: o.character.name })), name);
  if (!match) {
    const available = owned.map(o => o.character.name).join(", ");
    return `Não encontrei "${name}". Seus personagens: ${available || "nenhum"}`;
  }

  await prisma.userRoom.updateMany({
    where: { userId },
    data: { characterId: match.id },
  });

  return `Personagem trocado pra ${match.name}! 🎭`;
}

async function execSelectRoom(userId: string, action: Record<string, unknown>): Promise<string> {
  const name = action.roomName as string;
  if (!name) return "Qual quarto você quer equipar?";

  const owned = await prisma.userRoomPurchase.findMany({
    where: { userId },
    include: { template: { select: { id: true, name: true } } },
  });

  const match = findBestMatch(owned.map(o => ({ id: o.template.id, name: o.template.name })), name);
  if (!match) {
    const available = owned.map(o => o.template.name).join(", ");
    return `Não encontrei "${name}". Seus quartos: ${available || "nenhum"}`;
  }

  await prisma.userRoom.updateMany({
    where: { userId },
    data: { templateId: match.id },
  });

  return `Quarto trocado pra ${match.name}! 🏠`;
}

async function executePendingDeletion(pending: PendingDeletion, userId: string): Promise<string> {
  if (pending.type === "delete_habit") {
    await prisma.habit.delete({ where: { id: pending.resolvedId } });
    return `Hábito "${pending.resolvedName}" excluído! 🗑️`;
  } else if (pending.type === "delete_event") {
    const { deleteGoogleEvent } = await import("@/lib/google-calendar");
    const event = await prisma.event.findUnique({ where: { id: pending.resolvedId } });
    if (event?.googleEventId) {
      deleteGoogleEvent(userId, event.googleEventId).catch((err: unknown) =>
        console.error("[google-calendar] Delete error from WhatsApp:", err)
      );
    }
    await Promise.all([
      prisma.event.delete({ where: { id: pending.resolvedId } }),
      prisma.notificationSchedule.deleteMany({
        where: { userId, category: "event_reminder", processed: false, qualifier: { startsWith: `${pending.resolvedId}:` } },
      }),
    ]);
    return `Evento "${pending.resolvedName}" excluído! 🗑️`;
  } else if (pending.type === "delete_transaction") {
    await prisma.transaction.delete({ where: { id: pending.resolvedId } });
    return `Transação ${pending.resolvedName} excluída! 🗑️${FINANCE_LINK}`;
  }
  return "Ação não reconhecida.";
}

async function execListToday(userId: string, action: Record<string, unknown> = {}): Promise<string> {
  const activeDate = await getActiveDate(userId);

  // Resolve target date
  let targetDate = activeDate;
  const dateParam = action.date as string | undefined;
  if (dateParam === "tomorrow") {
    const d = new Date(activeDate + "T12:00:00");
    d.setDate(d.getDate() + 1);
    targetDate = d.toISOString().slice(0, 10);
  } else if (dateParam === "yesterday") {
    const d = new Date(activeDate + "T12:00:00");
    d.setDate(d.getDate() - 1);
    targetDate = d.toISOString().slice(0, 10);
  } else if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
    targetDate = dateParam;
  }

  const isToday = targetDate === activeDate;
  const tomorrowStr = (() => { const d = new Date(activeDate + "T12:00:00"); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); })();
  const yesterdayStr = (() => { const d = new Date(activeDate + "T12:00:00"); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); })();
  const dateLabel = isToday
    ? "hoje"
    : targetDate === tomorrowStr
    ? "amanhã"
    : targetDate === yesterdayStr
    ? "ontem"
    : new Date(targetDate + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });

  // filter: "tasks" | "habits" | "events" | "water" | "meals" | "all" (default: "all")
  const filter = (action.filter as string | undefined) || "all";
  const showTasks   = filter === "all" || filter === "tasks";
  const showHabits  = filter === "all" || filter === "habits";
  const showEvents  = filter === "all" || filter === "events";
  const showWater   = filter === "all" || filter === "water";
  const showMeals   = filter === "all" || filter === "meals";

  // Fetch only what's needed
  const [habitsRaw, completions, tasks, events, waterIntake, meals] = await Promise.all([
    showHabits
      ? prisma.habit.findMany({ where: { userId }, select: { id: true, name: true, icon: true, dailyFrequency: true } })
      : Promise.resolve([]),
    showHabits
      ? prisma.completion.findMany({ where: { userId, date: targetDate } })
      : Promise.resolve([]),
    showTasks
      ? prisma.task.findMany({ where: { userId, date: targetDate }, select: { title: true, completed: true, priority: true }, orderBy: [{ priority: "desc" }, { completed: "asc" }] })
      : Promise.resolve([]),
    showEvents
      ? prisma.event.findMany({ where: { userId, startDate: targetDate }, select: { title: true, startTime: true, endTime: true }, orderBy: { startTime: "asc" }, take: 20 })
      : Promise.resolve([]),
    showWater && isToday
      ? prisma.waterIntake.findUnique({ where: { userId_date: { userId, date: targetDate } } })
      : Promise.resolve(null),
    showMeals
      ? prisma.meal.findMany({ where: { userId, date: targetDate }, select: { type: true, note: true, quality: true, createdAt: true }, orderBy: { createdAt: "asc" } })
      : Promise.resolve([]),
  ]);

  // F9: dedupe hábitos com nome normalizado igual (mantém o primeiro criado)
  const habitSeen = new Set<string>();
  const habits = habitsRaw.filter(h => {
    const key = normalize(h.name);
    if (habitSeen.has(key)) return false;
    habitSeen.add(key);
    return true;
  });

  const lines: string[] = [];

  // ── Events ──────────────────────────────────────────────────────
  if (showEvents) {
    if (events.length > 0) {
      lines.push(`📆 *Eventos ${dateLabel} (${events.length}):*`);
      for (const e of events) {
        const time = e.startTime ? ` (${e.startTime}${e.endTime ? "–" + e.endTime : ""})` : "";
        lines.push(`  - ${e.title}${time}`);
      }
    } else {
      lines.push(`📆 Nenhum evento ${dateLabel}.`);
    }
    if (filter === "all") lines.push("");
  }

  // ── Habits ──────────────────────────────────────────────────────
  if (showHabits) {
    const completed: string[] = [];
    const pending: string[] = [];
    const partial: string[] = [];

    for (const h of habits) {
      const comp = completions.find((c) => c.habitId === h.id);
      const done = comp?.count ?? 0;
      const total = h.dailyFrequency;
      if (done >= total) {
        completed.push(`  ✅ ${h.icon} ${h.name}`);
      } else if (done > 0) {
        partial.push(`  🔶 ${h.icon} ${h.name} (${done} de ${total})`);
      } else {
        pending.push(`  ⬜ ${h.icon} ${h.name}`);
      }
    }

    lines.push(`🎯 *Hábitos ${dateLabel}: ${completed.length}/${habits.length} completos*`);
    if (pending.length > 0) { lines.push("Pendentes:"); lines.push(...pending); }
    if (partial.length > 0) { lines.push("Parciais:");  lines.push(...partial); }
    if (completed.length > 0) { lines.push("Completos:"); lines.push(...completed); }

    if (filter === "all") {
      const pendingCount = pending.length + partial.length;
      if (pendingCount > 0) {
        lines.push("");
        lines.push(`Faltam ${pendingCount} hábito${pendingCount > 1 ? "s" : ""}! Bora completar! 💪`);
      } else if (habits.length > 0) {
        lines.push("");
        lines.push("Todos os hábitos completos! Dia perfeito! 🔥");
      }
    }
    if (filter === "all") lines.push("");
  }

  // ── Tasks ────────────────────────────────────────────────────────
  if (showTasks) {
    if (tasks.length > 0) {
      const tasksDone = tasks.filter((t) => t.completed).length;
      lines.push(`✅ *Tarefas ${dateLabel}: ${tasksDone}/${tasks.length} feitas*`);
      for (const t of tasks) {
        const icon = t.completed ? "✅" : "⬜";
        const pri = t.priority === "high" ? "🔴" : t.priority === "medium" ? "🟡" : "🟢";
        lines.push(`  ${icon} ${pri} ${t.title}`);
      }
    } else {
      lines.push(`✅ Nenhuma tarefa para ${dateLabel}.`);
    }
    if (filter === "all") lines.push("");
  }

  // ── Water (today only) ───────────────────────────────────────────
  if (showWater && isToday) {
    const waterMl = waterIntake?.milliliters ?? 0;
    if (waterMl > 0) {
      lines.push(`💧 Água ${dateLabel}: ${waterMl}ml`);
    }
  }

  // ── Meals (F5) ───────────────────────────────────────────────────
  if (showMeals) {
    const mealLabels: Record<string, string> = { breakfast: "Café da manhã", lunch: "Almoço", dinner: "Jantar", snack: "Lanche" };
    const qualityIcon: Record<string, string> = { healthy: "🥗", ok: "🍽️", heavy: "🍔" };
    if (meals.length > 0) {
      lines.push(`🍽️ *Refeições ${dateLabel} (${meals.length}):*`);
      for (const m of meals) {
        const label = mealLabels[m.type] || m.type;
        const icon = qualityIcon[m.quality || "ok"] || "🍽️";
        const note = m.note ? ` — ${m.note}` : "";
        lines.push(`  ${icon} ${label}${note}`);
      }
    } else {
      lines.push(`🍽️ Nenhuma refeição registrada ${dateLabel}.`);
    }
  }

  return lines.join("\n").trim();
}

// ======== TEST HARNESS (dev/admin only) ========
// Simulates full bot pipeline without sending WhatsApp messages.
// Returns { actions, response } for inspection.
/**
 * Camada 3: Reclassificação pós-GPT.
 * Se o GPT retornou check_in mas a mensagem contém "marca" + nomes de hábitos existentes,
 * converte o check_in em toggle_habit actions.
 */
async function reclassifyCheckInAsHabits(
  actions: Record<string, unknown>[],
  originalText: string,
  userId: string,
): Promise<void> {
  const hasCheckIn = actions.some((a) => a.type === "check_in");
  if (!hasCheckIn) return;

  const text = normalize(originalText);
  // Só reclassifica se a mensagem contém "marca" ou "fiz" + algo
  if (!/marc[ao]|fiz|complet|tomei/.test(text)) return;

  const habits = await prisma.habit.findMany({
    where: { userId },
    select: { id: true, name: true },
  });
  if (habits.length === 0) return;

  // Tenta achar nomes de hábitos na mensagem
  const matched: { id: string; name: string }[] = [];
  for (const habit of habits) {
    const hNorm = normalize(habit.name);
    // Verifica se alguma palavra significativa do hábito está na mensagem
    const hWords = hNorm.split(/\s+/).filter((w) => w.length >= 3);
    for (const hw of hWords) {
      if (text.includes(hw)) {
        matched.push(habit);
        break;
      }
    }
  }

  if (matched.length === 0) return;

  // Remove check_in e chat do batch, substitui por toggle_habit actions
  console.log(`[whatsapp-bot] Reclassifying check_in → ${matched.length} toggle_habit (matched: ${matched.map((m) => m.name).join(", ")})`);
  const nonCheckIn = actions.filter((a) => a.type !== "check_in" && a.type !== "chat");
  actions.length = 0;
  for (const habit of matched) {
    actions.push({ type: "toggle_habit", habitName: habit.name });
  }
  actions.push(...nonCheckIn);
}

/**
 * Camada 2: Anti-contradição.
 * Após executar ações, se alguma falhou com "não encontrei", remove chat responses
 * que possam contradizer o erro.
 */
function stripContradictoryChatResults(
  actions: Record<string, unknown>[],
  results: string[],
): void {
  const hasActionFailure = results.some(
    (r) => r.includes("Não encontrei") || r.includes("não encontrei"),
  );
  if (!hasActionFailure) return;

  // Remove chat results que contenham confirmações falsas
  for (let i = results.length - 1; i >= 0; i--) {
    if (actions[i]?.type === "chat" || actions[i]?.type === "unknown") {
      results.splice(i, 1);
    }
  }
}

export async function processMessageTest(
  userId: string,
  text: string,
): Promise<{ actions: Record<string, unknown>[]; response: string }> {
  const { actions, usage: _usage } = await classifyMessage(text, userId);

  resolveWeekdayInActions(actions, text);
  resolveRelativeDateInActions(actions, text, getServerDate());
  applyDeterministicOverrides(actions, text);

  for (const a of actions) {
    if (a.type === "event" && a.recurrenceEnd) delete a.recurrenceEnd;
  }

  // Split compound toggle_habit/complete_task (safety net)
  for (let i = actions.length - 1; i >= 0; i--) {
    const a = actions[i];
    const nameField = a.type === "toggle_habit" ? "habitName" : a.type === "complete_task" ? "taskTitle" : null;
    if (nameField && typeof a[nameField] === "string") {
      const name = (a[nameField] as string).trim();
      const parts = name.split(/\s+e\s+|,\s+/i).map((p: string) => p.trim()).filter((p: string) => p.length >= 2);
      if (parts.length > 1) {
        const expanded = parts.map((p: string) => ({ ...a, [nameField]: p }));
        actions.splice(i, 1, ...expanded);
      }
    }
  }

  // Deduplicate toggle_habit actions that resolve to the same habit
  if (actions.filter(a => a.type === "toggle_habit").length > 1) {
    const userHabits = await prisma.habit.findMany({ where: { userId }, select: { id: true, name: true, category: true } });
    const seenIds = new Set<string>();
    for (let i = actions.length - 1; i >= 0; i--) {
      const a = actions[i];
      if (a.type !== "toggle_habit" || typeof a.habitName !== "string") continue;
      const match = findBestMatch(userHabits.map(h => ({ id: h.id, name: h.name })), a.habitName as string);
      if (!match) continue;
      if (seenIds.has(match.id)) {
        actions.splice(i, 1);
      } else {
        seenIds.add(match.id);
        a.habitName = match.name;
      }
    }
  }

  // Camada 3: Reclassificação — se GPT retornou check_in mas mensagem tem hábitos, converte
  await reclassifyCheckInAsHabits(actions, text, userId);

  const checkInIdx = actions.findIndex((a) => a.type === "check_in");
  if (checkInIdx > 0) {
    const [ci] = actions.splice(checkInIdx, 1);
    actions.unshift(ci);
  }

  // Check pending deletion
  const pending = pendingDeletions.get(userId);
  if (pending && Date.now() < pending.expiresAt) {
    const normalized = text.toLowerCase().trim();
    if (/^(sim|confirma|s|yes|pode|bora|isso|confirmo|ok|isso mesmo)$/i.test(normalized)) {
      pendingDeletions.delete(userId);
      const res = await executePendingDeletion(pending, userId);
      return { actions: [{ type: "_confirm_delete" }], response: res };
    } else if (/^(n[aã]o|nao|cancela|nope|deixa|para|negativo)$/i.test(normalized)) {
      pendingDeletions.delete(userId);
      return { actions: [{ type: "_cancel_delete" }], response: "Ok, cancelado! ✅" };
    }
    pendingDeletions.delete(userId);
  }

  const results: string[] = [];
  for (const action of actions) {
    if (action.type === "chat" || action.type === "unknown") {
      results.push(generateTextResponse(action));
    } else {
      results.push(await executeAction(action, userId));
    }
  }

  // Camada 2: Anti-contradição — remove chat results quando ação falhou
  stripContradictoryChatResults(actions, results);

  return { actions, response: results.filter(r => r && r.trim()).join("\n\n") };
}
