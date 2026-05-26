# Plano de Testes — Bot WhatsApp Lu

## Objetivo
Cobrir **todos** os gargalos identificados em `01-relatorio-gargalos.md` com testes determinísticos. Cada teste tem entrada → expectativa de classificação. Loop até atingir ≥95% de acerto.

## Arquitetura

```
scripts/bot-test/
  ├── runner.ts              # Executa todos os cases, faz call ao classifier real, compara com expected
  ├── cases/
  │   ├── finance.ts         # ~80 casos (expense, income, recurring, balance, query)
  │   ├── tasks.ts           # ~40 casos (task, complete, edit, delete, undo)
  │   ├── habits.ts          # ~30 casos (habit, toggle, edit, delete, undo)
  │   ├── events.ts          # ~30 casos (event single, recurring, edit, delete)
  │   ├── reminders.ts       # ~20 casos (reminder, edit, resolve)
  │   ├── meals-water.ts     # ~20 casos
  │   ├── chat-support.ts    # ~30 casos (chat, suporte, conhecimento app)
  │   └── edge-cases.ts      # ~30 casos (compound, ambiguous, transcrição com erro)
  └── compare.ts             # Lógica de comparação: deep-equal flexível
```

**Total: ~280 cases** distribuídos em 8 arquivos.

## Critério de aprovação
- `match_strict`: tipo de ação + campos críticos batem 100%
- `match_loose`: tipo bate, campos secundários têm tolerância
- **Meta: ≥95% match_strict + ≥99% match_loose**

## Categorias de teste (cobertura mínima)

### 1. Finanças (~80 cases)
- **Expense básico** (15): "gastei X com Y", "paguei X de Y", "comprei Y por X", "torrei X em Y"
- **"Mais X" / "outro X" / "de novo"** (10): TODOS devem virar expense, NUNCA edit/delete
- **Income básico** (10): "recebi X", "ganhei X", "X pelo aplicativo", "caiu X na conta"
- **Categoria custom** (10): "vício", "pet", "presente", "doação"
- **Recurring** (10): "todo dia X", "todo mês", "toda segunda Y reais", "quinzenal"
- **Balance** (5): "ajusta saldo pra X", "meu saldo é X", "corrige saldo"
- **Delete/edit explícito** (10): "exclui aquela despesa", "era 50 não 30"
- **Query finance** (10): "quanto gastei de gasolina mês", "total alimentação 7 dias", "qual meu saldo"

### 2. Tasks (~40)
- **Criação direta** (15): "consertar X", "ligar pra Y", "comprar Z"
- **Compound** (5): "X, Y e Z" → 3 tasks
- **Com data** (10): "amanhã", "sexta", "dia 20", "semana que vem"
- **Edit/delete/undo** (10)

### 3. Habits (~30)
- **Toggle** (10): "marca X", "fiz X", "tomei remédio"
- **Multi-habit toggle** (5): "marca tomar sol e corrida"
- **Criação** (5): "quero hábito de meditar"
- **Edit/delete/undo** (10)

### 4. Events (~30)
- **Single sem hora** (5): "dentista dia 20" → allDay
- **Single com hora** (5): "reunião 15h"
- **Recurring** (10): "toda segunda às 18h", "quinzenal"
- **Multi-weekday** (5): "ter e qui às 10h"
- **Edit/delete** (5)

### 5. Reminders (~20)
- "me lembra de X", "conta de luz vence dia X", edit, resolve

### 6. Meals/Water (~20)
- Refeições, água, undo

### 7. Chat/Suporte (~30)
- "como acesso?", "não consigo logar", "tem app?", "como funciona X?"
- Conhecimento do app: páginas, features

### 8. Edge cases (~30)
- Transcrição com erro ("Loom" pra "Lu")
- Múltiplas mensagens em batch
- Mensagens vagas
- Reply a mensagem específica
- Confirmações curtas
- Negações curtas

## Métricas a coletar

Para cada run:
- `pass_strict_count / total`
- `pass_loose_count / total`
- `failures_by_category` — onde concentra
- `failures_by_intent` — qual intent falha mais
- `actual_vs_expected` log completo das falhas
- `classification_latency_p50` / `p95` (ms)
- `cost_estimate` ($) baseado em prompt+completion tokens

## Loop de melhoria

1. **Run baseline** (sem nenhum fix) → measura status quo
2. Aplicar **P0 fixes** (regex guards, novas intents) → re-run
3. Aplicar **P1 fixes** (knowledge block) → re-run
4. Aplicar **P2 fixes** (polimento) → re-run
5. Loop até ≥95% strict

Cada iteração cria um arquivo `runs/run-N-YYYYMMDD-HHMM.json` com resultados.
