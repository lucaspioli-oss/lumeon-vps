/**
 * Ferramentas por CONCEITO (tool schemas).
 *
 * Substituem o enum de ~40 ações + regras de verbo do bot legado. A semântica
 * que decide a classificação vive nas DESCRIÇÕES (critérios universais), não em
 * listas de palavras pt-BR — por isso funciona em qualquer idioma. Os args são
 * tipados; datas são ABSOLUTAS (o modelo recebe a data de hoje e resolve
 * "amanhã"/"tomorrow"/"mañana" sozinho — adeus aos resolvers de data por regex).
 */

import type { ToolDef } from "./llm";

const str = (description: string) => ({ type: "string", description });
const num = (description: string) => ({ type: "number", description });
const dateField = (description: string) => ({
  type: "string",
  description: `${description} Formato ABSOLUTO YYYY-MM-DD (resolva relativos como amanhã/tomorrow a partir da data de hoje informada).`,
});

export const TOOLS: ToolDef[] = [
  // ────────────────────────────── NUTRIÇÃO ──────────────────────────────
  {
    name: "log_meal",
    description:
      "Registrar algo que o usuário COMEU ou BEBEU (passado ou agora). Inclui refeições, lanches, bebidas E SUPLEMENTOS consumidos como nutrição (whey, hydro protein, shake, barra de proteína, vitamina líquida, creatina em água). " +
      "SINAL FORTE: se há uma QUANTIDADE de nutriente medida ('20g de proteína', '300 kcal', '500ml'), é nutrição — NÃO é criação de hábito nem remédio. " +
      "Exemplos: 'tomei um hydro protein de 20g de proteína', 'comi 100g de frango', 'I had eggs for breakfast', 'jantar: leite e whey 30g'. " +
      "Estime mealType pela hora/contexto se não dito. Deixe macros nulos se não der pra estimar — o sistema reestima a partir da descrição.",
    parameters: {
      type: "object",
      properties: {
        mealType: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack"], description: "Tipo da refeição. Suplemento/lanche avulso → snack." },
        description: str("Descrição do que foi consumido, fiel ao texto (ex: 'hydro protein 20g de proteína')."),
        date: dateField("Data do consumo. Omita para hoje."),
        caloriesKcal: num("Total de kcal, se claramente informado. Senão omita."),
        proteinG: num("Proteína total (g), se informado (ex: '20g de proteína' → 20)."),
        carbsG: num("Carboidrato total (g), se informado."),
        fatG: num("Gordura total (g), se informado."),
      },
      required: ["mealType", "description"],
    },
  },
  {
    name: "manage_meal",
    description:
      "Editar ou excluir uma refeição JÁ REGISTRADA. NÃO use para registrar nova refeição (use log_meal). op=edit muda descrição/qualidade; op=delete remove a refeição do tipo informado.",
    parameters: {
      type: "object",
      properties: {
        op: { type: "string", enum: ["edit", "delete"] },
        mealType: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack"] },
        description: str("Nova descrição (op=edit)."),
        quality: { type: "string", enum: ["healthy", "ok", "heavy"], description: "Nova qualidade (op=edit)." },
      },
      required: ["op", "mealType"],
    },
  },
  {
    name: "log_water",
    description:
      "Registrar consumo de água. op=add adiciona; op=remove subtrai (só com verbo explícito de remoção: 'tira', 'errei'). 'mais/outro copo/+500' é SEMPRE add. 1 copo≈250ml, 1 garrafa≈500ml, 1 litro=1000ml.",
    parameters: {
      type: "object",
      properties: {
        op: { type: "string", enum: ["add", "remove"] },
        milliliters: num("Quantidade em ml (default 250 se não especificado)."),
      },
      required: ["op", "milliliters"],
    },
  },

  // ────────────────────────────── HÁBITOS ──────────────────────────────
  {
    name: "manage_habit",
    description:
      "Gerencia hábitos (rotinas RECORRENTES). " +
      "op=create SOMENTE quando o usuário pede para ESTABELECER uma rotina repetida ('quero meditar todo dia', 'cria hábito de academia', 'me cobra água diariamente'). " +
      "NUNCA crie hábito a partir de um relato de algo feito/consumido UMA vez no passado ('tomei X', 'fiz Y hoje') — isso é log/marcação, não criação de rotina. " +
      "op=complete marca um hábito EXISTENTE como feito ('fiz academia', 'tomei o remédio', 'marca meditação'). op=uncomplete desfaz. op=edit/op=delete alteram/removem. " +
      "Para remédios/medicamentos recorrentes que JÁ existem, use op=complete (não create).",
    parameters: {
      type: "object",
      properties: {
        op: { type: "string", enum: ["create", "complete", "uncomplete", "edit", "delete"] },
        habitName: str("Nome do hábito (para complete/uncomplete/edit/delete). Aproximado é ok — o sistema casa por similaridade/ID."),
        date: dateField("Data alvo da marcação. Omita para hoje."),
        // create / edit fields
        name: str("Nome do hábito a criar ou novo nome (op=edit)."),
        icon: str("Emoji adequado (💊 remédio, 💪 treino, 📚 leitura, 🧘 meditação, 💧 água, 🏃 corrida). Default 🎯."),
        category: { type: "string", enum: ["general", "medicine"], description: "medicine para remédio/medicamento/vitamina recorrente." },
        dailyFrequency: num("Vezes por dia (default 1)."),
        monthlyGoal: num("Meta mensal de dias (default 30)."),
        time: str("Horário HH:MM, se houver."),
      },
      required: ["op"],
    },
  },

  // ────────────────────────────── TAREFAS ──────────────────────────────
  {
    name: "manage_task",
    description:
      "Gerencia tarefas/to-dos: algo a FAZER uma vez, sem bloco de horário na agenda. op=create ('preciso ligar pro banco', 'comprar remédio'), complete ('terminei o relatório'), undo, edit, delete. " +
      "NÃO confunda com evento (compromisso agendado) nem com refeição. 'já almocei' NÃO é tarefa — é log_meal (ou complete de hábito de refeição se existir).",
    parameters: {
      type: "object",
      properties: {
        op: { type: "string", enum: ["create", "complete", "undo", "edit", "delete"] },
        taskTitle: str("Título atual da tarefa (para complete/undo/edit/delete)."),
        title: str("Título a criar ou novo título (op=edit)."),
        date: dateField("Data da tarefa. Omita para hoje."),
        priority: { type: "string", enum: ["low", "medium", "high"] },
      },
      required: ["op"],
    },
  },

  // ────────────────────────────── EVENTOS ──────────────────────────────
  {
    name: "manage_event",
    description:
      "Gerencia eventos/compromissos na AGENDA (bloco de tempo, com ou sem horário). Sinais: 'reunião', 'consulta', 'agenda X', 'coloca na agenda', título + data/hora. " +
      "Ex: 'reunião Guilherme às 15h', 'consulta nutri dia 24/06 às 10h', 'dentista dia 20'. SEM horário e SEM recorrência → allDay=true (não pergunte hora). op=create/edit/delete.",
    parameters: {
      type: "object",
      properties: {
        op: { type: "string", enum: ["create", "edit", "delete"] },
        title: str("Título do evento (ou novo título em edit)."),
        eventTitle: str("Título atual para localizar (edit/delete)."),
        startDate: dateField("Data do evento."),
        startTime: str("Horário HH:MM. Omita se não houver (vira allDay)."),
        endTime: str("Fim HH:MM. Omita → start+1h."),
        allDay: { type: "boolean", description: "true se sem horário específico." },
        category: { type: "string", enum: ["pessoal", "trabalho", "saúde", "lazer"] },
        recurrence: { type: "string", enum: ["daily", "weekly", "biweekly", "monthly"], description: "Omita se não recorrente." },
        weekdays: str("Dias da semana p/ recurrence=weekly: '0,1,..6' (Dom=0). Só se múltiplos dias."),
      },
      required: ["op"],
    },
  },

  // ────────────────────────────── LEMBRETES ──────────────────────────────
  {
    name: "manage_reminder",
    description:
      "Gerencia lembretes/avisos: notificação pontual, conta a pagar, 'me lembra de X'. Diferente de evento (não é bloco de agenda) e de tarefa (é um aviso/alerta). " +
      "op=create ('me lembra de pagar aluguel dia 10', 'conta de luz 150 vence dia 20'), resolve ('paguei o aluguel'), edit, delete.",
    parameters: {
      type: "object",
      properties: {
        op: { type: "string", enum: ["create", "resolve", "edit", "delete"] },
        title: str("Título do lembrete (ou novo título em edit)."),
        reminderTitle: str("Título atual para localizar (resolve/edit/delete)."),
        note: str("Descrição/observação."),
        amount: num("Valor associado, se houver."),
        dueDate: dateField("Data de vencimento."),
      },
      required: ["op"],
    },
  },

  // ────────────────────────────── FINANÇAS ──────────────────────────────
  {
    name: "record_transaction",
    description:
      "Registra/gerencia dinheiro. QUALQUER valor monetário relatado entra aqui — inclusive formatos como 'R$10,00', '39,00', '1.350'. " +
      "op=expense (gastei/paguei/comprei/'X reais de Y'), op=income (recebi/ganhei/pix de/caiu/salário). " +
      "'mais/outro/de novo' + valor = SEMPRE nova transação (nunca edit/delete). " +
      "op=recurring (fixa/mensal/assinatura), op=transfer (entre contas), op=adjust_balance (ajustar saldo p/ valor alvo), op=edit/op=delete só com pedido EXPLÍCITO de corrigir/excluir.",
    parameters: {
      type: "object",
      properties: {
        op: { type: "string", enum: ["expense", "income", "recurring", "transfer", "adjust_balance", "edit", "delete"] },
        amount: num("Valor (sempre positivo). Aceite vírgula decimal: 'R$10,00' → 10."),
        note: str("Descrição (ex: 'gasolina', 'pizza', 'pix da Maria')."),
        date: dateField("Data. Omita para hoje."),
        categoryHint: str("Categoria provável (ex: 'Transporte', 'Alimentação')."),
        // recurring
        frequency: { type: "string", enum: ["daily", "weekly", "biweekly", "monthly", "quarterly", "yearly"] },
        dayOfMonth: num("Dia do mês (op=recurring monthly)."),
        txType: { type: "string", enum: ["expense", "income"], description: "Para op=recurring." },
        // transfer
        fromAccount: str("Conta de origem (op=transfer)."),
        toAccount: str("Conta de destino (op=transfer)."),
        // adjust
        targetBalance: num("Saldo alvo (op=adjust_balance)."),
        // edit
        newAmount: num("Novo valor (op=edit)."),
        newNote: str("Nova descrição (op=edit)."),
      },
      required: ["op"],
    },
  },

  // ────────────────────────────── DIA ──────────────────────────────
  {
    name: "manage_day",
    description:
      "Check-in/check-out do dia. op=checkin ('bom dia', 'iniciar o dia'), checkout ('encerrar o dia', 'boa noite'), undo_checkin, undo_checkout. " +
      "Pergunta tipo 'como tá meu dia?' NÃO é check-in — use query(domain=today).",
    parameters: {
      type: "object",
      properties: { op: { type: "string", enum: ["checkin", "checkout", "undo_checkin", "undo_checkout"] } },
      required: ["op"],
    },
  },

  // ────────────────────────────── CONSULTAS ──────────────────────────────
  {
    name: "query",
    description:
      "Consultas de LEITURA (não muda nada). domain=today lista hábitos/tarefas/eventos/refeições/água; domain=finance (totais/categoria/período); domain=training; domain=study. Use para 'quais minhas tarefas?', 'quanto gastei essa semana?', 'resumo do dia'.",
    parameters: {
      type: "object",
      properties: {
        domain: { type: "string", enum: ["today", "finance", "training", "study"] },
        filter: { type: "string", enum: ["all", "tasks", "habits", "events", "water", "meals"], description: "Para domain=today." },
        date: { type: "string", enum: ["today", "tomorrow", "yesterday"], description: "Para domain=today." },
        metric: str("Para finance/training/study (ex: expense_total, by_category)."),
        category: str("Filtro de categoria (finance)."),
        period: str("Período (today, this_week, last_7_days, month, year)."),
      },
      required: ["domain"],
    },
  },

  // ────────────────────────────── CORREÇÃO / UNDO ──────────────────────────────
  {
    name: "correct_last",
    description:
      "Use quando o usuário CORRIGE ou DESFAZ algo que VOCÊ acabou de fazer nas mensagens anteriores — NÃO execute o pedido como um comando novo. " +
      "Gatilhos: 'isso não é X, é Y', 'na verdade era...', 'errei', 'desfaz isso', 'apaga o que você criou', 'não era pra marcar'. " +
      "Ex: depois de criar o hábito 'Hydro Protein', o usuário diz 'hydro protein é um whey, não um hábito' → mode=replace, targetKind=habit, replacement=log_meal. " +
      "mode=undo só reverte a última ação; mode=replace reverte E executa a ação correta (replacement).",
    parameters: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["undo", "replace"] },
        targetKind: { type: "string", enum: ["habit", "habit_completion", "task", "event", "reminder", "meal", "transaction", "water"], description: "Que tipo de entidade recente corrigir. Omita para a última ação." },
        replacement: {
          type: "object",
          description: "Ação correta a executar (mode=replace): { tool: nome, args: {...} } usando QUALQUER ferramenta deste conjunto.",
          properties: {
            tool: str("Nome da ferramenta correta (ex: 'log_meal')."),
            args: { type: "object", description: "Args da ferramenta correta.", additionalProperties: true },
          },
          required: ["tool", "args"],
        },
        note: str("Explicação curta do que o usuário corrigiu."),
      },
      required: ["mode"],
    },
  },

  // ────────────────────────────── NAVEGAÇÃO / CHAT ──────────────────────────────
  {
    name: "navigate",
    description: "Abrir uma página do app a pedido do usuário ('abre minhas finanças', 'vai pro treino').",
    parameters: {
      type: "object",
      properties: {
        page: { type: "string", enum: ["today", "month", "finance", "meals", "training", "room", "tools", "profile", "settings", "agenda", "ranking", "social", "messages"] },
      },
      required: ["page"],
    },
  },
  {
    name: "chat",
    description:
      "Conversa, perguntas, motivação, suporte, OU pedir o dado que falta para executar uma ação (ex: 'gastei no mercado' sem valor → pergunte quanto). " +
      "Também para mensagens fora de escopo, saudações simples sem intenção de check-in, e quando nada deve ser executado. NÃO invente dados do app.",
    parameters: {
      type: "object",
      properties: {
        response: str("Resposta em pt-BR (ou no idioma do usuário), curta e natural, sem markdown pesado."),
      },
      required: ["response"],
    },
  },
];

/** Conjunto de nomes válidos — usado para validar `replacement.tool` em correct_last. */
export const TOOL_NAMES = new Set(TOOLS.map((t) => t.name));
