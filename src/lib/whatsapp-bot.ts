import { proto } from "@whiskeysockets/baileys";
import { prisma } from "@/lib/db";
import { sendMessageToJid, downloadAudio, downloadMedia } from "@/lib/whatsapp";
import { getUserContext, getSystemPrompt, generateTextResponse, resolveWeekdayInActions, resolveRelativeDateInActions } from "@/lib/user-context";
import { getActiveDate, getServerDate, getServerYesterday } from "@/lib/server-date";
import { calculateLevel } from "@/lib/levels";
import { REWARDS, getStreakMultiplier } from "@/lib/constants";
import { getRecentHistory, saveMessages } from "@/lib/lu-history";
import { logAiUsage, calculateNanoCostCents, calculateWhisperCostCents } from "@/lib/ai-usage";
import { isAdmin } from "@/lib/admin";
import { logAudit } from "@/lib/audit";
import { toFile } from "openai";
import { openai } from "@/lib/openai";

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
  type: "delete_habit" | "delete_event";
  resolvedId: string;
  resolvedName: string;
  expiresAt: number;
}
const pendingDeletions = new Map<string, PendingDeletion>();

// Pending photo meal estimate — keyed by userId
interface PendingMealEstimate {
  items: { name: string; estimatedPortion: string; caloriesKcal: number; macros: { proteinG: number; carbsG: number; fatG: number } }[];
  totals: { caloriesKcal: number; macros: { proteinG: number; carbsG: number; fatG: number } };
  suggestedQuality: string;
  description?: string;
  expiresAt: number;
}
const pendingMealEstimates = new Map<string, PendingMealEstimate>();

export async function handleIncomingMessage(msg: proto.IWebMessageInfo, jid: string) {
  const phone = jid.replace("@s.whatsapp.net", "");
  if (!phone || phone.length < 10) return;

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
          const user = await prisma.user.findFirst({
            where: { whatsappPhone: phone, whatsappVerified: true },
            select: { id: true },
          });
          userId = user?.id ?? null;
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
    const transcription = await openai.audio.transcriptions.create({
      file,
      model: "whisper-1",
      language: "pt",
    });
    const text = transcription.text?.trim();
    if (text && text.length > 0) {
      queue.texts.push(text);
    }
    // Log Whisper cost (non-blocking) — usando voice_transcribe até próximo build adicionar whatsapp_transcribe
    if (queue.userId) {
      logAiUsage({
        userId: queue.userId,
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

async function saveMealFromEstimate(userId: string, estimate: PendingMealEstimate): Promise<string> {
  const date = getServerDate();
  const now = new Date();
  const hour = now.getHours() - 3; // BRT offset (server is UTC)
  const adjustedHour = hour < 0 ? hour + 24 : hour;

  // Auto-detect meal type based on time of day
  let mealType: string;
  if (adjustedHour < 10) mealType = "breakfast";
  else if (adjustedHour < 14) mealType = "lunch";
  else if (adjustedHour < 17) mealType = "snack";
  else mealType = "dinner";

  const t = estimate.totals;

  try {
    const meal = await prisma.meal.create({
      data: {
        date,
        type: mealType,
        quality: estimate.suggestedQuality || "ok",
        note: estimate.description || "Estimativa por foto (WhatsApp)",
        caloriesKcal: t.caloriesKcal,
        proteinG: t.macros.proteinG,
        carbsG: t.macros.carbsG,
        fatG: t.macros.fatG,
        estimateSource: "photo",
        estimateJson: estimate as unknown as Record<string, unknown>,
        userId,
        items: {
          create: estimate.items.map((item) => ({
            name: item.name,
            portion: item.estimatedPortion,
            caloriesKcal: item.caloriesKcal,
            proteinG: item.macros.proteinG,
            carbsG: item.macros.carbsG,
            fatG: item.macros.fatG,
          })),
        },
      },
    });

    // XP
    const stats = await prisma.userStats.findUnique({ where: { userId } });
    if (stats) {
      const newXp = stats.totalXp + REWARDS.MEAL_REGISTER.xp;
      const { level, title } = calculateLevel(newXp);
      await prisma.userStats.update({
        where: { userId },
        data: { totalXp: { increment: REWARDS.MEAL_REGISTER.xp }, level, title },
      });
      logAudit({ userId, action: "xp_earn", amount: REWARDS.MEAL_REGISTER.xp, field: "totalXp", before: stats.totalXp, after: newXp, source: "whatsapp", detail: `Refeição por foto: ${mealType}` }).catch(() => {});
    }

    const mealLabels: Record<string, string> = {
      breakfast: "Café da manhã",
      lunch: "Almoço",
      dinner: "Jantar",
      snack: "Lanche",
    };
    return `${mealLabels[mealType]} registrado! 🍽️📸 ${t.caloriesKcal} kcal +${REWARDS.MEAL_REGISTER.xp} XP`;
  } catch (err: unknown) {
    if (err && typeof err === "object" && "code" in err && (err as { code: string }).code === "P2002") {
      const mealLabels: Record<string, string> = { breakfast: "café da manhã", lunch: "almoço", dinner: "jantar", snack: "lanche" };
      return `Você já registrou ${mealLabels[mealType] || "essa refeição"} hoje! ⚠️`;
    }
    throw err;
  }
}

async function handlePhotoEstimate(
  msg: proto.IWebMessageInfo,
  phone: string,
  queue: UserQueue,
  caption?: string,
) {
  // Resolve user
  let userId = queue.userId;
  if (!userId) {
    const user = await prisma.user.findFirst({
      where: { whatsappPhone: phone, whatsappVerified: true },
      select: { id: true },
    });
    if (!user) return;
    userId = user.id;
    queue.userId = userId;
  }

  try {
    await sendMessageToJid(queue.jid, "📸 Analisando sua refeição...");

    const buffer = await downloadMedia(msg);
    const imageBase64 = `data:image/jpeg;base64,${buffer.toString("base64")}`;

    const { estimateFromPhoto } = await import("@/server/meals/estimateFromPhoto");
    const { result, usage } = await estimateFromPhoto({
      imageBase64,
      description: caption,
      plateSize: "medium",
    });

    // Log AI usage
    logAiUsage({
      userId,
      type: "meal_estimate_photo",
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      metadata: { source: "whatsapp" },
    }).catch(() => {});

    // Format response
    const itemLines = result.items.map(
      (i) => `• ${i.name} (${i.estimatedPortion}) — ${i.caloriesKcal} kcal`
    );
    const t = result.totals;
    const quality = result.suggestedQuality;
    const qualityEmoji = quality === "healthy" ? "🥗" : quality === "heavy" ? "🍔" : "🍽️";

    let response = `${qualityEmoji} *Estimativa da refeição:*\n\n`;
    response += itemLines.join("\n");
    response += `\n\n*Total: ${t.caloriesKcal} kcal*`;
    response += `\nProteína: ${t.macros.proteinG}g | Carbs: ${t.macros.carbsG}g | Gordura: ${t.macros.fatG}g`;
    response += `\n\n✅ Deseja registrar essa refeição? Responda *sim* ou *não*.`;

    // Save pending estimate for confirmation
    pendingMealEstimates.set(userId, {
      items: result.items,
      totals: t,
      suggestedQuality: quality || "ok",
      description: caption,
      expiresAt: Date.now() + 5 * 60 * 1000, // 5 min
    });

    await sendMessageToJid(queue.jid, response);
  } catch (err) {
    console.error("[whatsapp-bot] Photo estimate error:", err);
    await sendMessageToJid(
      queue.jid,
      "Não consegui analisar a foto 😕 Tente enviar outra imagem mais nítida, ou descreva a refeição por texto."
    );
  }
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

    // Check for pending meal photo estimate confirmation
    const pendingMeal = pendingMealEstimates.get(userId);
    if (pendingMeal) {
      if (Date.now() > pendingMeal.expiresAt) {
        pendingMealEstimates.delete(userId);
      } else {
        const normalized = mergedText.toLowerCase().trim();
        if (/^(sim|confirma|s|yes|pode|bora|isso|confirmo|ok|isso mesmo|pode ser|registra|salva|adiciona)$/i.test(normalized)) {
          pendingMealEstimates.delete(userId);
          const confirmResult = await saveMealFromEstimate(userId, pendingMeal);
          await sendMessageToJid(jid, confirmResult);
          prisma.settings.updateMany({ where: { userId }, data: { activityVersion: { increment: 1 } } }).catch(() => {});
          saveMessages({ userId, channel: "whatsapp", userMessage: mergedText, assistantMessage: confirmResult, actions: [{ type: "meal" }] }).catch(() => {});
          return;
        } else if (/^(n[aã]o|nao|cancela|nope|deixa|para|negativo|n)$/i.test(normalized)) {
          pendingMealEstimates.delete(userId);
          const cancelResult = "Ok, refeição descartada! ✅";
          await sendMessageToJid(jid, cancelResult);
          saveMessages({ userId, channel: "whatsapp", userMessage: mergedText, assistantMessage: cancelResult, actions: null }).catch(() => {});
          return;
        }
        // Neither yes nor no → clear pending and continue normally
        pendingMealEstimates.delete(userId);
      }
    }

    // Classify merged text with history context
    const { actions, usage } = await classifyMessage(mergedText, userId);

    // Post-process: resolve weekday from original text (deterministic, overrides LLM)
    resolveWeekdayInActions(actions, mergedText);
    // Post-process: resolve relative dates ("daqui a N dias", "semana que vem")
    resolveRelativeDateInActions(actions, mergedText, getServerDate());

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

    // Deduplicate toggle_habit actions that resolve to the same habit (especially medicines)
    if (actions.filter(a => a.type === "toggle_habit").length > 1) {
      const userHabits = await prisma.habit.findMany({ where: { userId }, select: { id: true, name: true, category: true } });
      const seenIds = new Set<string>();
      let medicineSeen = false;
      for (let i = actions.length - 1; i >= 0; i--) {
        const a = actions[i];
        if (a.type !== "toggle_habit" || typeof a.habitName !== "string") continue;
        const match = findBestMatch(userHabits.map(h => ({ id: h.id, name: h.name })), a.habitName as string);
        if (!match) continue;
        const hab = userHabits.find(h => h.id === match.id);
        if (hab?.category === "medicine") {
          if (medicineSeen) { actions.splice(i, 1); continue; }
          medicineSeen = true;
          a.habitName = match.name; // Use full exact name
        } else if (seenIds.has(match.id)) {
          actions.splice(i, 1);
        } else {
          seenIds.add(match.id);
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

async function execToggleHabit(userId: string, habitName: string, targetDate?: string): Promise<string> {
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

  // When ANY medicine is toggled, mark ALL medicine habits at once
  if (isMedicine) {
    const medicines = habits.filter((h) => h.category === "medicine");
    const checkInPrefix = autoCheckedIn ? "Check-in automático feito! ☀️\n" : "";
    return await execToggleAllMedicines(userId, medicines, date, dateLabel, isToday, checkInPrefix);
  }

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

async function execCompleteTask(userId: string, taskTitle: string): Promise<string> {
  const date = getServerDate();

  // Find task by fuzzy title match (all uncompleted tasks)
  const tasks = await prisma.task.findMany({
    where: { userId, completed: false },
  });

  const task = findBestMatch(tasks.map((t) => ({ id: t.id, name: t.title })), taskTitle);
  if (!task) {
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

  const lastHabit = await prisma.habit.findFirst({
    where: { userId },
    orderBy: { position: "desc" },
    select: { position: true },
  });

  await prisma.habit.create({
    data: {
      name: action.name as string,
      icon: (action.icon as string) || "🎯",
      monthlyGoal: (action.monthlyGoal as number) || 30,
      dailyFrequency: (action.dailyFrequency as number) || 1,
      category: (action.category as string) || "general",
      time: (action.time as string) || ((action.category as string) === "medicine" ? "08:00" : null),
      position: (lastHabit?.position ?? -1) + 1,
      userId,
    },
  });

  return `Hábito "${action.name}" ${action.icon || "🎯"} criado! 🎯`;
}

async function execTransaction(userId: string, action: Record<string, unknown>): Promise<string> {
  const amount = Number(action.amount);
  if (!amount || amount <= 0) {
    const label = action.type === "income" ? "a receita" : "a despesa";
    return `Para registrar ${label}, preciso do valor. Quanto foi?`;
  }

  const date = getServerDate();
  const type = action.type as string;
  const categoryHint = (action.categoryHint as string) || "Outros";

  // Find category by name (user's or default)
  let category = await prisma.category.findFirst({
    where: {
      name: { equals: categoryHint, mode: "insensitive" },
      OR: [{ userId }, { isDefault: true }],
    },
  });

  // Fallback to "Outros"
  if (!category) {
    category = await prisma.category.findFirst({
      where: {
        name: "Outros",
        OR: [{ userId }, { isDefault: true }],
      },
    });
  }

  if (!category) {
    return "Erro: categoria financeira não encontrada.";
  }

  await prisma.transaction.create({
    data: {
      type,
      amount,
      date,
      note: (action.note as string) || null,
      categoryId: category.id,
      userId,
    },
  });

  // XP
  const stats = await prisma.userStats.findUnique({ where: { userId } });
  if (stats) {
    const newXp = stats.totalXp + REWARDS.TRANSACTION_REGISTER.xp;
    const { level, title } = calculateLevel(newXp);
    await prisma.userStats.update({
      where: { userId },
      data: { totalXp: { increment: REWARDS.TRANSACTION_REGISTER.xp }, level, title },
    });
    logAudit({ userId, action: "xp_earn", amount: REWARDS.TRANSACTION_REGISTER.xp, field: "totalXp", before: stats.totalXp, after: newXp, source: "whatsapp", detail: `Transação: R$${amount.toFixed(2)}` }).catch(() => {});
  }

  const label = type === "expense" ? "Despesa" : "Receita";
  const formatted = amount.toFixed(2).replace(".", ",");
  return `${label} de R$ ${formatted} registrada! 💰 +${REWARDS.TRANSACTION_REGISTER.xp} XP`;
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
  const quality = action.quality as string || "ok";

  try {
    await prisma.meal.create({
      data: {
        date,
        type: mealType,
        quality,
        note: (action.description as string) || null,
        userId,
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
  return `${mealLabels[mealType] || "Refeição"} registrado! 🍽️ +${REWARDS.MEAL_REGISTER.xp} XP`;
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
  if (!matched) return `Não encontrei um evento chamado "${eventTitle}".`;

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
  if (action.time !== undefined) data.time = action.time || null;
  if (action.category) data.category = action.category;

  if (Object.keys(data).length === 0) return "Nenhuma alteração informada para o hábito.";

  await prisma.habit.update({ where: { id: matched.id }, data });

  const changes: string[] = [];
  if (data.name) changes.push(`nome: "${data.name}"`);
  if (data.dailyFrequency) changes.push(`frequência: ${data.dailyFrequency}x/dia`);
  if (data.time) changes.push(`horário: ${data.time}`);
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

async function execDeleteTransaction(userId: string, action: Record<string, unknown>): Promise<string> {
  const note = action.transactionNote as string;
  const amount = action.transactionAmount ? Number(action.transactionAmount) : null;
  if (!note && !amount) return "Para excluir uma transação, preciso da descrição ou do valor. Qual transação?";

  const date = getServerDate();
  const transactions = await prisma.transaction.findMany({
    where: { userId, date },
    orderBy: { createdAt: "desc" },
  });

  let matched: typeof transactions[0] | undefined;
  if (note) {
    matched = transactions.find((t) => {
      const n = (t.note || "").toLowerCase();
      const q = note.toLowerCase();
      return n.includes(q) || q.includes(n);
    });
  }
  if (!matched && amount) {
    matched = transactions.find((t) => t.amount === amount);
  }
  if (!matched) return "Não encontrei essa transação de hoje.";

  await prisma.transaction.delete({ where: { id: matched.id } });
  const label = matched.type === "expense" ? "Despesa" : "Receita";
  return `${label} de R$ ${matched.amount.toFixed(2).replace(".", ",")}${matched.note ? ` (${matched.note})` : ""} excluída! 🗑️`;
}

async function execEditTransaction(userId: string, action: Record<string, unknown>): Promise<string> {
  const note = action.transactionNote as string;
  const amount = action.transactionAmount ? Number(action.transactionAmount) : null;
  if (!note && !amount) return "Para editar uma transação, preciso da descrição ou do valor. Qual transação?";

  const date = getServerDate();
  const transactions = await prisma.transaction.findMany({
    where: { userId, date },
    orderBy: { createdAt: "desc" },
  });

  let matched: typeof transactions[0] | undefined;
  if (note) {
    matched = transactions.find((t) => {
      const n = (t.note || "").toLowerCase();
      const q = note.toLowerCase();
      return n.includes(q) || q.includes(n);
    });
  }
  if (!matched && amount) {
    matched = transactions.find((t) => t.amount === amount);
  }
  if (!matched) return "Não encontrei essa transação de hoje.";

  const data: Record<string, unknown> = {};
  if (action.newAmount) data.amount = Number(action.newAmount);
  if (action.newNote) data.note = action.newNote;

  if (Object.keys(data).length === 0) return "Nenhuma alteração informada para a transação.";

  await prisma.transaction.update({ where: { id: matched.id }, data });
  return `Transação atualizada! ✏️`;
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


function findBestMatch(items: { id: string; name: string }[], query: string): { id: string; name: string } | null {
  if (items.length === 0) return null;
  const q = normalize(query);

  // Exact match first
  for (const item of items) {
    if (normalize(item.name) === q) return item;
  }

  // Contains match
  for (const item of items) {
    if (normalize(item.name).includes(q) || q.includes(normalize(item.name))) return item;
  }

  // Word overlap match
  const qWords = q.split(/\s+/);
  let bestItem: { id: string; name: string } | null = null;
  let bestScore = 0;

  for (const item of items) {
    const itemWords = normalize(item.name).split(/\s+/);
    let score = 0;
    for (const qw of qWords) {
      for (const iw of itemWords) {
        if (iw.includes(qw) || qw.includes(iw)) {
          score += Math.min(qw.length, iw.length);
        }
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  return bestScore >= 3 ? bestItem : null;
}

function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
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
  } else if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
    targetDate = dateParam;
  }

  const isToday = targetDate === activeDate;
  const dateLabel = isToday ? "hoje" : targetDate === (() => { const d = new Date(activeDate + "T12:00:00"); d.setDate(d.getDate() + 1); return d.toISOString().slice(0, 10); })() ? "amanhã" : new Date(targetDate + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });

  // filter: "tasks" | "habits" | "events" | "water" | "all" (default: "all")
  const filter = (action.filter as string | undefined) || "all";
  const showTasks   = filter === "all" || filter === "tasks";
  const showHabits  = filter === "all" || filter === "habits";
  const showEvents  = filter === "all" || filter === "events";
  const showWater   = filter === "all" || filter === "water";

  // Fetch only what's needed
  const [habits, completions, tasks, events, waterIntake] = await Promise.all([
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
  ]);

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
      lines.push(`💧 Água hoje: ${waterMl}ml`);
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

  // Deduplicate toggle_habit actions that resolve to the same habit (especially medicines)
  if (actions.filter(a => a.type === "toggle_habit").length > 1) {
    const userHabits = await prisma.habit.findMany({ where: { userId }, select: { id: true, name: true, category: true } });
    const seenIds = new Set<string>();
    let medicineSeen = false;
    for (let i = actions.length - 1; i >= 0; i--) {
      const a = actions[i];
      if (a.type !== "toggle_habit" || typeof a.habitName !== "string") continue;
      const match = findBestMatch(userHabits.map(h => ({ id: h.id, name: h.name })), a.habitName as string);
      if (!match) continue;
      const hab = userHabits.find(h => h.id === match.id);
      if (hab?.category === "medicine") {
        if (medicineSeen) { actions.splice(i, 1); continue; }
        medicineSeen = true;
        a.habitName = match.name;
      } else if (seenIds.has(match.id)) {
        actions.splice(i, 1);
      } else {
        seenIds.add(match.id);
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
