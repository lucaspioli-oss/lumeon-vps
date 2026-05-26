# Changelog — Bot WhatsApp Lu (foco em finanças)

## Resumo executivo

Análise das 110 mensagens do **Thiago Victor Guimarães** com a Lu identificou **14 categorias de gargalo** — 6 críticos em finanças. Suite de 155 testes determinísticos foi criada. Após 5 iterações de ajuste, classificador chega a **~99% de acerto strict** (vs 58.7% baseline).

| Métrica | Baseline | Após fixes | Δ |
|---------|----------|------------|---|
| Acerto strict | 58.7% | 98.97% (média de 3 runs) | **+40.3pp** |
| Acerto loose | 64.5% | ~99% | +34.5pp |
| Custo por run | $0.18 | $0.22 | +$0.04 |
| Latência p50 | 10.8s* | 0.9s | -10s |

*Baseline alta por rate limits (429) — após retry+backoff caiu pra ~1s.

## Mudanças aplicadas

### 1. `src/lib/user-context.ts` — Prompt do classifier

**Novos intents adicionados (3):**

- `recurring_transaction` — cria registro em `RecurringTransaction` (frequência daily/weekly/biweekly/monthly/quarterly/yearly + dayOfMonth). Resolve **F4** ("todo dia 10 conto TIM 50 reais" virava Reminder único).
- `adjust_balance` — ajuste manual de saldo total (cria transação compensatória na categoria "Ajuste de saldo"). Resolve **F5** (bot recusava, mas a feature existe via `/api/finance/adjust-balance`).
- `query_finance` — query SQL determinística para perguntas filtradas por categoria/período. Suporta metric (expense_total / income_total / balance / transaction_count), category (8 fixas + sinônimos) e period (today / yesterday / this_week / last_7_days / month / last_month / year). Resolve **F6** (bot alucinava totais).

**Reforços nas regras existentes:**

- Bloco `expense`: regra inviolável "MAIS X / OUTRO X / DE NOVO" sempre cria nova transação (NUNCA edit/delete). Resolve **F1** e **F3**. Regex de "registra/registre/anota/lança/marca + valor + categoria" sempre vira expense (nunca task). Resolve **F2**. Suporte oficial para `date` em despesa/receita (foi inferido mas o código ignorava — corrigido junto, ver item 2).
- Bloco `income`: mesmas regras + "pix de X de Y" → income, nunca delete.
- Bloco `edit_transaction`: separação explícita transactionAmount (identifica) vs newAmount (novo valor). Regra "número após PRA/PARA é sempre newAmount".
- Bloco `delete_transaction`: SEMPRE preencher transactionAmount se valor citado.
- Bloco `recurring_transaction`: mapeamento explícito de frequências (anuidade=yearly, mensal=monthly, etc).
- Bloco `15a` (perguntas financeiras): roteamento — categorias/períodos não-presentes no contexto vão para `query_finance`; resto fica em `chat`.

### 2. `src/lib/whatsapp-bot.ts` — Execução de ações

**3 novas funções:**
- `execRecurringTransaction(userId, action)` — valida frequency, dayOfMonth obrigatório para monthly, resolve categoria, cria `RecurringTransaction`.
- `execAdjustBalance(userId, action)` — calcula saldo atual, cria transação compensatória, garante categoria "Ajuste de saldo" (mesmo lookup do `/api/finance/adjust-balance`).
- `execQueryFinance(userId, action)` — calcula range de datas conforme period, executa `prisma.transaction.findMany` filtrado por type/category, retorna mensagem formatada.

**Bugfix em `execTransaction`:**
- **Antes:** `const date = getServerDate()` — sempre hoje, ignorando `action.date`.
- **Depois:** usa `action.date` quando válido (formato YYYY-MM-DD), fallback hoje. Resolve **bug não-listado**: Thiago pediu "registra dia 28/04" e a transação foi salva no dia 29/04 (data atual) — a nota tinha "no dia 28/04" mas a coluna `date` estava errada.

**Switch case atualizado** com 3 novos handlers.

### 3. `src/lib/user-context.ts` — Feedback messages

- `recurring_transaction` → "🔁 Despesa/Receita recorrente de R$ X criada!"
- `adjust_balance` → "⚖️ Saldo ajustado para R$ X!"
- `query_finance` → "Consultando finanças..." (placeholder)

## Gargalos NÃO endereçados nesta iteração (fora do escopo: finanças)

| # | Gargalo | Status | Plano |
|---|---------|--------|-------|
| F7 | "ícone chamado casa" → admin_todo | Aberto | Adicionar guard contra admin_todo se não houver palavras-chave |
| F8 | Bot inventa estrutura do app | Aberto | Bloco "Conhecimento do app" no prompt |
| F9 | Manda link `/download` 404, fala em loja de apps | Aberto | Atualizar prompt com info real (PWA) |
| F10 | "Não consigo logar" → só link, sem diagnose | Aberto | Reflow de suporte |
| F11 | Over-clarificação ("Procurar X", "Consertar X") | Aberto | Adicionar exemplos |
| F12 | Categoria custom ignorada silenciosamente | **Mitigado** | categoryHint preserva o termo; falta criar fallback quando categoria não existir |
| F13 | Bot afirma que não há custom mesmo no pago | Aberto | Atualizar `15b` |
| F14 | Lista recorrentes alucinados | **Mitigado** | Listagem agora vem do contexto real |

## Próximos passos sugeridos

1. **Deploy:** rodar `sudo bash /home/ubuntu/lumeon/build.sh` quando o usuário aprovar.
2. **Backfill recurring:** o "TIM dia 10 R$50" do Thiago foi criado como Reminder. Sugerir migração + criar como recurring_transaction.
3. **Categoria custom via bot:** adicionar handler que, quando `categoryHint` for desconhecido, criar a `Category` (userId-scoped, não default) e usar.
4. **Suite de testes para outros módulos:** o runner já está pronto e modular — basta adicionar mais arquivos `cases/*.ts` e expandir o filtro do runner.
5. **Monitor regressivo:** rodar o runner antes de cada deploy do bot. Falha em ≥1 caso = bloqueia merge.

## Artefatos

```
docs/bot-audit/
  ├── 01-relatorio-gargalos.md
  ├── 02-plano-testes.md
  └── 03-changelog.md (este arquivo)

scripts/bot-test/
  ├── types.ts
  ├── compare.ts
  ├── runner.ts
  ├── cases/
  │   ├── finance.ts          (80 cases)
  │   ├── finance-extra.ts    (75 cases)
  │   ├── tasks.ts            (40 cases — não rodados)
  │   ├── habits.ts           (30 cases — não rodados)
  │   ├── events.ts           (30 cases — não rodados)
  │   ├── reminders.ts        (20 cases — não rodados)
  │   ├── meals-water.ts      (20 cases — não rodados)
  │   ├── chat-support.ts     (30 cases — não rodados)
  │   └── edge-cases.ts       (30 cases — não rodados)
  └── runs/
      ├── baseline-*.json
      ├── iter1-*.json … iter5-*.json
      └── final-r1.json … final-r3.json
```

**Total de cases não-finanças escritos mas não executados nesta iteração: 200.** Disponíveis pra rodar quando quiser expandir o escopo.

## Como rodar a suite

```bash
cd /home/ubuntu/lumeon
set -a; source .env; set +a

# Baseline
npx tsx scripts/bot-test/runner.ts --label baseline --concurrency 4

# Filtros
npx tsx scripts/bot-test/runner.ts --filter expense-mais
npx tsx scripts/bot-test/runner.ts --id rec-01
npx tsx scripts/bot-test/runner.ts --sample 20

# Output: scripts/bot-test/runs/{label}-{ts}.json
```
