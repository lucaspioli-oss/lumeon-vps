# Relatório de Gargalos do Bot WhatsApp (Lu)
**Base:** 110 mensagens (55 do usuário, 55 do bot) — Thiago Victor Guimarães de Almeida
**Período:** 25/04/2026 → 30/04/2026
**Modelo classificador:** GPT-4.1-nano (`temperature=0.3`, `max_tokens=2000`, `response_format=json_object`)
**Pipeline:** transcrição (Whisper-1, pt) → classify → execute → reply

---

## TL;DR — Falhas reais encontradas

| # | Tipo | Severidade | Recorrência |
|---|------|------------|-------------|
| F1 | "Gastei MAIS X de gasolina" → delete+edit ao invés de NOVA expense | 🔴 Crítico | 2x |
| F2 | "Registra X de combustível" → criou TASK em vez de expense | 🔴 Crítico | 1x |
| F3 | "Gastei X com gasolina" → deletou anterior em vez de criar nova | 🔴 Crítico | 1x |
| F4 | Despesa recorrente ("todo dia 10 R$50 TIM") → criou Reminder único | 🔴 Crítico | 1x |
| F5 | "Ajusta saldo para R$X" → recusado, mas a feature existe (manual) | 🟠 Alto | 1x |
| F6 | "Quanto gastei de gasolina no mês/7 dias?" → respondeu R$77/R$87 (alucinado) e depois admitiu não saber | 🔴 Crítico | 2x |
| F7 | "Coloca essas tarefas dentro de um ícone Casa" → virou admin_todo (e bloqueou por ser não-admin) | 🟠 Alto | 1x |
| F8 | Bot inventa estrutura do app: "seção de finanças", "filtros avançados", "relatório mensal" | 🟠 Alto | 3x |
| F9 | Manda link `lumeonapp.com/download` (404) e diz "procure por Lumeon na Play Store" (não existe) | 🟠 Alto | 2x |
| F10 | "Não consigo logar pelo telefone" → mandou só link de login, não diagnosticou | 🟡 Médio | 1x |
| F11 | "Procurar a bolsa do X" → over-clarificação (era claramente uma task) | 🟡 Médio | 2x |
| F12 | Categoria custom ("vício") → joga em "Outros" silenciosamente, sem avisar | 🟡 Médio | 2x |
| F13 | Bot afirma que **não há** categorias custom mesmo no plano pago — sem checar | 🟡 Médio | 1x |
| F14 | Quando questionou listagem de recorrentes, bot listou itens — provavelmente alucinados (TIM havia sido criado como Reminder, não recurring) | 🟠 Alto | 1x |

**Total: 14 categorias de falha em 55 trocas → ~25% das trocas teve algum tipo de problema.**

---

## Mapeamento detalhado mensagem-a-mensagem

### Bloco 1 — Onboarding e suporte (msgs 1-8)

**[1] USER:** "Onde acesso o painel web?" → ✅ OK

**[2] USER:** "Loom é um registro pra mim, um ganho de 162 reais..." (Whisper transcreveu "Lu" como "Loom")
→ ✅ Bot classificou como income corretamente apesar do erro de transcrição.

**[3-5] Despesas recorrentes:**
- USER: "todo dia 10 conto de telefone da TIM no valor de 50 reais"
- BOT: criou **Reminder** único com dueDate `2026-05-10`
- 🔴 **F4**: Deveria ter criado um `RecurringTransaction` (existe no schema, ativo no app — context expõe seção "🔁 RECORRENTES"). Mas **não há ação `recurring_transaction` no bot**. Falta intent.

**[6-7] Pergunta sobre painel web:**
- USER: "onde vejo despesas recorrentes no dashboard?"
- BOT: "seção de finanças ou gastos, registros automáticos e recorrentes" (inventado)
- USER: "estou em finanças mas não acho"
- BOT: "talvez seja em relatórios ou histórico, ou filtros avançados" (inventado)
- USER: "também não acho"
- BOT: "talvez não esteja disponível, contate suporte"
- 🟠 **F8**: Bot não conhece estrutura real do app. Página real: `/finance` com sub-tabs.

### Bloco 2 — Check-in + onboarding mobile (msgs 9-13)

**[9] "Bom dia lu"** → ✅ check_in OK

**[10] "Manda link pra baixar o app"** → BOT: `https://lumeonapp.com/download`
- 🟠 **F9**: Esse link **não existe** (404). Lumeon hoje é web/PWA, não tem app nas lojas.

**[11] "Link 404"** → BOT desculpou, mandou `lumeonapp.com` (que é a LP, não o app).

**[12] USER: "Não tem app pra baixar"** → BOT: "procure 'Lumeon' na Play Store / App Store"
- 🟠 **F9**: O app **não está nas lojas**. Bot precisa saber que ainda é PWA.

### Bloco 3 — Tarefas em batch (msgs 14-19)

**[14] Áudio com 3 tarefas:** "consertar portão, cerca, cana de água"
→ ✅ 3 tasks criadas corretamente (compound expansion funcionou).

**[15] USER: "Coloque essas tarefas dentro de um ícone chamado casa"**
→ BOT: classificou como **admin_todo** (lista interna do projeto AIOS) e devolveu "Você não tem permissão para criar todos do projeto"
- 🟠 **F7**: Confusão crítica. Usuário queria agrupar tarefas em categoria/projeto pessoal — feature que não existe. Bot deveria ter respondido com "chat" explicando que ainda não dá pra agrupar tarefas, em vez de tentar criar admin_todo. **Root cause:** o intent admin_todo é detectável pela palavra "ícone"/"projeto", mas a frase do usuário não tinha nada disso — provavelmente foi pelo "Casa" (capitalizado) ser interpretado como nome de projeto.

**[16] "Lavar a frente da casa"** → ✅ task OK

**[17-18] "Consertar meu Montblanc"** → BOT: pediu clarificação ("agendar/revisão/algo assim?")
- 🟡 **F11**: Over-clarificação. "Consertar X" é claramente uma task. O usuário precisou dizer "anota só como tarefa". Fricção desnecessária.

**[19-20] "Enviar anel pra mamãe"** → ✅ task OK

**[21] "Cortar limões e colocar na água"** → ✅ task OK

**[22] "Procurar a bolsa do Anaeque dentro das malas"** → BOT: pediu clarificação
- 🟡 **F11**: Over-clarificação novamente. "Procurar X" = task.

### Bloco 4 — Finanças com bugs sérios (msgs 23-32)

**[23] "Lu registra ganho 162,89 do app 99"** → ✅ income OK

**[24] "Gasto R$23 categoria vício"** → BOT: registrou em "Outros"
- 🟡 **F12**: Bot ignora silenciosamente a categoria pedida pelo usuário. Deveria avisar "Não tenho categoria 'vício', registrei em Outros — quer que eu crie?".

**[25-26] USER: "É possível adicionar categorias?"** → BOT: "Não, nem nos pagos."
- 🟡 **F13**: Bot afirma sem checar feature flags ou roadmap real.

**[27] "Tá na hora de mudar isso"** → BOT: "vou passar pra equipe" (resposta genérica)

**[28] "Não consigo logar pelo telefone"** → BOT: mandou só link de login.
- 🟡 **F10**: Não diagnosticou nada (perguntar mensagem de erro, e-mail correto, etc).

**[29] "Lu ajusta meu saldo para R$134,33"** → BOT: "Desculpe, não posso alterar o saldo."
- 🟠 **F5**: A feature **existe** no app (Lucas confirmou ao zerar saldo do Ricardo: havia "Ajuste manual: saldo de -15659.10 para 0.00"). O bot **não tem ação `adjust_balance`** mas o app sim — falta intent.

### Bloco 5 — Listagem e duplicatas (msgs 33-39)

**[30] "Lista todas as tarefas"** → ✅ list_today OK (mostrou 7 tasks)

**[31] "Gastei 12 com alimentação na rua"** → ✅ expense OK

**[32] "Gastei 40 reais de gasolina"** → ✅ expense OK

**[33] USER: "Gastei mais 37 de gasolina"**
→ BOT classificou como `delete_transaction` + `edit_transaction` (??)
→ BOT respondeu: "Despesa de R$ 40 (Gasto com gasolina) excluída! 🗑️\n\nNão encontrei essa transação de hoje."
- 🔴 **F1**: Falha gravíssima. O sistema prompt **literalmente** diz na linha 272: `"Gastei MAIS X" / "MAIS X de gasolina" / "outro X" / "de novo" = NOVA despesa (não é edit/delete)`. A regra está documentada mas o LLM não respeitou. **Root cause:** GPT-4.1-nano é frágil; regras complexas em prompt longo não são consistentemente seguidas. Solução: **guard-rail determinístico em código** que detecte o pattern "mais"/"de novo"/"outro"/"outra" e force `expense` antes de delegar pra LLM.

### Bloco 6 — Confusão posterior (msgs 40-47)

**[34] "Ligar pro neguinho"** → ✅ task OK

**[35] "Registraram ganho R$215,44 pelo 99"** → ✅ income OK

**[36] "Gasto 37 reais com gasolina hoje"** → ✅ expense OK

**[37] User cita despesa antiga: "Essa despesa não figura no painel web"** (reply à msg "R$40 registrada")
→ BOT: "tente atualizar / não sincronizou"
- 🟡 Resposta evasiva. Bot poderia ter consultado o DB e confirmado que a transação existe no banco — provavelmente o usuário só não tinha refresh.

**[38-39] "Não está registrado, registre 40 reais gasolina hoje"** → ✅ expense OK

**[40] "Quanto gastei de gasolina nesse mês?"** → BOT: "R$ 77 neste mês"
- 🔴 **F6**: Erro factual. Naquele momento já tinha pelo menos 4 transações de gasolina/combustível registradas no mês: R$85 (25/04) + R$40 (27/04 — mas deletada por erro do bot) + R$37 (27/04) + R$40 (27/04). Total real ≈ R$162. Bot alucinou R$77 (talvez somou só 40+37 que viu na timeline recente, ignorando os outros).
- **Root cause:** Bot responde via `chat` usando os "DADOS DO USUÁRIO" no prompt — mas esses dados são do **mês corrente** com `take: 200` e categoria. Quando o usuário pergunta total por categoria, o LLM faz a soma "de cabeça" usando texto do prompt — não há ferramenta SQL determinística pra ele.

**[41] "Sua conta tá errada"** → BOT: "Não tenho o total exato"
- 🔴 Recuou em vez de re-tentar com dados reais.

### Bloco 7 — Datas retroativas (msgs 48-52)

**[42] "Registrar gasto R$57 gasolina dia 28/04 (ontem)"** → ✅ expense com `date: "2026-04-28"` OK

**[43] "Registrar receita R$181,81 app 99 dia 28/04 (ontem)"** → ✅ income com data OK

**[44] "Quanto gastei combustível últimos 7 dias?"** → BOT: "aproximadamente R$ 87"
- 🔴 **F6 (recorrência)**: Outro número alucinado. Total real (últimos 7 dias) ≈ R$249.

**[45] "Não foi combustível, tente: gasto com gasolina últimos 7 dias"** → BOT: "Não tenho o valor exato"
- 🔴 Inconsistência: primeiro chuta R$87, depois admite que não tem.

### Bloco 8 — Recorrentes (msgs 53-54)

**[46] "Quais são meus gastos recorrentes esse mês?"** → BOT: "Saída fixa R$318, HeyFit R$159 dia 2, Nio Fibra R$109 dia 10, TIM R$50 dia 10"
- 🟠 **F14**: Bot **listou recorrentes que provavelmente vieram do contexto** (o getUserContext expõe `prisma.recurringTransaction.findMany`). Ou seja: existem recorrentes legítimos no banco (criados manualmente pelo Thiago via web), e o "TIM dia 10" provavelmente foi criado **manualmente pelo usuário no app**, não pelo bot (o bot tinha criado um Reminder, não recurring). Verificar.

### Bloco 9 — Resto OK (msgs 55-fim)

**[47] "Gasto R$19,50 categoria vício"** → expense Outros (F12 de novo)

**[48] "Cria tarefa compra cordas violão"** → ✅ task

**[49] Reply em hábito "Cumprido"** → ✅ toggle_habit

**[50-51] Final: gasolina R$50 + supermercado R$40** → ✅ ✅

---

## Análise de root cause por categoria

### A. **Falha de classificação (F1, F2, F3, F7)**
- **Causa:** GPT-4.1-nano é leve e tem dificuldade em seguir regras de exceção em prompt grande (atualmente ~16K caracteres). Regras como `"mais X" → expense (não edit)` são ignoradas com frequência.
- **Solução:** Guard-rails determinísticos pré-LLM (regex) que forcem ou bloqueiem certas classificações. Já existe regex pra weekday — fazer o mesmo pra "mais"/"outro"/"de novo".

### B. **Intent ausente (F4, F5)**
- **Causa:** Bot só conhece 35 ações; `recurring_transaction` e `adjust_balance` não estão entre elas.
- **Solução:** Adicionar 2 novas intents:
  - `recurring_transaction` → cria registro em `RecurringTransaction`
  - `adjust_balance` → ajusta saldo (cria transação compensatória)

### C. **Alucinação de queries financeiras (F6)**
- **Causa:** Pergunta "quanto gastei de X em Y dias" não tem ação determinística — bot tenta fazer mat de cabeça com a lista de 200 transações no contexto.
- **Solução:** Criar intent `query_finance` com filtros `category`, `period`, `granularity` que execute query SQL determinística.

### D. **Conhecimento desatualizado do app (F8, F9)**
- **Causa:** Prompt não tem mapa de páginas/features reais do app, então bot inventa ("seção de finanças com filtros avançados", "Play Store").
- **Solução:** Bloco "ESTRUTURA DO APP" no prompt com lista de páginas, features disponíveis, e o que **não** existe.

### E. **Categoria custom não suportada (F12, F13)**
- **Causa:** Bot só usa as 8 categorias hardcoded no prompt; ignora a tentativa do user.
- **Solução:** Verificar no DB se `Category` permite custom (provavelmente sim — schema tem `model Category`). Se sim, criar nova categoria sob demanda OU pelo menos avisar "categoria 'vício' não existe, criando?".

### F. **Over-clarificação (F11)**
- **Causa:** Prompt é cauteloso demais em alguns padrões.
- **Solução:** Adicionar exemplos explícitos: "Procurar X" = task; "Consertar X" = task.

### G. **Atendimento (F10)**
- **Causa:** "Não consigo logar" → bot foge com link genérico. Não pergunta nada.
- **Solução:** Reflow: 1ª resposta deve perguntar mensagem de erro/sintoma específico antes de mandar pro suporte.

---

## Prioridades de fix

### P0 — Bloqueante (corrigir antes de qualquer teste)
1. **F1** — Guard-rail regex "mais"/"outro"/"de novo" → força expense/income
2. **F3** — Mesmo fix anterior elimina F3
3. **F4** — Adicionar intent `recurring_transaction`
4. **F5** — Adicionar intent `adjust_balance`
5. **F6** — Adicionar intent `query_finance` (categoria + período)

### P1 — Alto impacto
6. **F2** — Sinônimos: "combustível" próximo de "gasolina"; "Registra X reais" claramente expense
7. **F7** — Bloquear classificação `admin_todo` se não houver palavras-chave explícitas (todo/lista do projeto)
8. **F8/F9** — Bloco "Conhecimento do app" no prompt
9. **F14** — Validar que listagem de recurrents é real (não alucinada)

### P2 — Polimento
10. **F10, F11, F12, F13**

---

## Próximo: ver suite de testes em `02-plano-testes.md` e ajustes em `03-changelog.md`
