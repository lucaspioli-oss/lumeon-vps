import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { prisma } from "@/lib/db";
import { openai } from "@/lib/openai";



export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.email || !isAdmin(session.user.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { message, history } = await request.json();
  if (!message || typeof message !== "string") {
    return NextResponse.json({ error: "Message required" }, { status: 400 });
  }

  // Fetch all todos for context
  const todos = await prisma.adminTodo.findMany({
    orderBy: [{ status: "asc" }, { priority: "asc" }, { position: "asc" }],
  });

  const todosContext = todos.map((t, i) => {
    const parts = [
      `${i + 1}. [${t.status.toUpperCase()}] [${t.priority}] [${t.category}] "${t.title}"`,
    ];
    if (t.description) parts.push(`   Descrição: ${t.description}`);
    if (t.completedAt) parts.push(`   Concluído em: ${new Date(t.completedAt).toLocaleDateString("pt-BR")}`);
    parts.push(`   Criado em: ${new Date(t.createdAt).toLocaleDateString("pt-BR")}`);
    return parts.join("\n");
  }).join("\n\n");

  const statusSummary = todos.reduce<Record<string, number>>((acc, t) => {
    acc[t.status] = (acc[t.status] || 0) + 1;
    return acc;
  }, {});

  const systemPrompt = `Você é a assistente de gerenciamento de projeto do Lumeon. Você tem acesso completo à lista de tarefas (todos) do projeto.

RESUMO:
- Total: ${todos.length} itens
- Pendente: ${statusSummary["todo"] || 0}
- Em Andamento: ${statusSummary["in_progress"] || 0}
- Testando: ${statusSummary["testing"] || 0}
- Concluído: ${statusSummary["done"] || 0}
- Ideias: ${statusSummary["idea"] || 0}

CATEGORIAS: feature (Funcionalidade), testing (Verificação), infra (Infraestrutura), marketing (Marketing), design (Design/UI), optimization (Otimização)
PRIORIDADES: critical (Crítica), high (Alta), medium (Média), low (Baixa)
STATUSES: todo (Pendente), in_progress (Em Andamento), testing (Testando), done (Concluído), idea (Ideia)

LISTA COMPLETA DE TAREFAS:
${todosContext}

INSTRUÇÕES:
- Responda sempre em português brasileiro
- Seja concisa e direta
- Se perguntarem se algo já existe, busque na lista acima e responda com precisão
- Se perguntarem o que fazer em seguida, priorize por: critical > high > medium > low, e status todo > in_progress
- Pode sugerir novas tarefas, reorganizar prioridades, ou analisar o progresso
- Se o usuário pedir para criar/editar/excluir tarefas, diga que essa funcionalidade ainda não está disponível pela IA — ele deve usar a aba de tarefas
- Use formatação simples (sem markdown pesado), listas com "•" ou "→"`;

  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: systemPrompt },
  ];

  // Add conversation history (last 10 messages)
  if (Array.isArray(history)) {
    for (const msg of history.slice(-10)) {
      if (msg.role === "user" || msg.role === "assistant") {
        messages.push({ role: msg.role, content: msg.content });
      }
    }
  }

  messages.push({ role: "user", content: message });

  const completion = await openai.chat.completions.create({
    model: "gpt-4.1-nano",
    messages,
    temperature: 0.4,
    max_tokens: 1000,
  });

  const reply = completion.choices[0]?.message?.content || "Não consegui processar sua pergunta.";

  return NextResponse.json({ reply });
}
