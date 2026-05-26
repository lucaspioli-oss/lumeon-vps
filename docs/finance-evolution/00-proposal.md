# Proposta — Evolução do Módulo de Finanças

**Pedidos do usuário:**
1. **Transferência entre contas** (não conta como entrada/saída no relatório)
2. **Múltiplas contas bancárias e cartões** (Nubank, C6, com saldo individual)
3. **Vincular transação a conta/cartão específico**
4. **Separar PF de PJ** (CPF vs CNPJ) — *opcional, opt-in*
5. **Editar transferências e categorias** (bug real reportado)
6. *(Mencionado de passagem)* Hábitos conectados a metas

**Princípio:** **zero quebra** do que existe. Tudo aditivo. Quem nunca tocar nas novas features continua usando o app igualzinho.

---

## Estado atual — o que já existe vs falta

### ✅ Já no schema (mas sem UI)

| Modelo | Campos | Status |
|--------|--------|--------|
| `BankAccount` | name, type, balance, initialBalance, color, emoji, isDefault, archived | Pronto, **0 UI** |
| `CreditCard` | name, brand, lastDigits, creditLimit, closingDay, dueDay | Pronto + **API existe** + **0 UI** |
| `CreditCardInvoice` | monthYear, totalAmount, paid, dueDate | Pronto |
| `BalanceAdjustment` | bankAccountId, oldBalance, newBalance, delta | Pronto |
| `Transaction.bankAccountId` | FK opcional | **"reservado — uso futuro"** (não preenchido) |
| `Transaction.creditCardId` | FK opcional | **"reservado — uso futuro"** (não preenchido) |
| `FinanceTag` + `TransactionTag` | tags livres | Pronto |
| `Category` com `userId` opcional | categorias custom | Pronto |

### ❌ Falta no schema

- `Transaction.type` aceita só `"income"` e `"expense"` → **adicionar `"transfer"`**
- `Transaction.toBankAccountId` (destino da transferência) — campo novo
- `BankAccount.scope` (`"personal" | "business"`) — campo novo, default `"personal"`
- `CreditCard.scope` (idem)
- `RecurringTransaction.bankAccountId` + `scope` — pra recorrências saberem qual conta debitar
- `Settings.showBusinessFinances` — toggle global pra mostrar/esconder PJ na UI

### ❌ Falta na UI

- Tela "Contas e Cartões" em `/finance` (CRUD)
- Seletor de conta no form de nova transação
- Form de "Nova transferência" (de qual conta → pra qual conta)
- Toggle PF/PJ no dashboard (visível só se opt-in ativo)
- Edição de categoria via clique na transação
- Edição de transferência (precisa atualizar 2 lados, ou 1 record com 2 FKs)

---

## Proposta — Arquitetura

### Decisão 1: Como representar transferências

**3 alternativas avaliadas:**

| Opção | Como | Prós | Contras |
|-------|------|------|---------|
| A. 2 transactions ligadas via `transferGroupId` | despesa em A + receita em B | simples, granular | 2 records pra 1 ação; relatórios precisam excluir |
| B. 1 transaction `type: "transfer"` + `fromAccountId`/`toAccountId` | um record só | semântica limpa | type novo afeta todos os filtros |
| **C. (escolhida)** 1 transaction `type: "transfer"` + `bankAccountId` (origem) + `toBankAccountId` (destino) | reusa campo existente | mínima mudança no schema | filtros de receita/despesa precisam de `WHERE type IN ('income','expense')` |

**Por quê C:** menos campos novos, semântica natural ("a transação saiu da bankAccountId e entrou em toBankAccountId"), e os relatórios já filtram por type. O fix nos relatórios é trivial.

**Como fica:**
```ts
Transaction {
  type: "transfer"             // novo valor
  amount: 500
  bankAccountId: "nubank-id"   // origem
  toBankAccountId: "c6-id"     // destino (NOVO campo)
  categoryId: "transferencia"  // categoria especial "Transferência" (auto-criada)
  date: "2026-04-30"
  note: "Pagamento do cartão"
}
```

**Saldo das contas:** ao salvar uma transfer:
- `bankAccount.balance` -= amount (origem)
- `toBankAccount.balance` += amount (destino)
- Transação NÃO entra em "total de despesas" nem "total de receitas" do mês.

### Decisão 2: Multi-conta sem quebrar quem já usa

**Migration faseada:**

1. **Backfill automático:** ao deploy, rodar uma migration que:
   - Cria `BankAccount { name: "Carteira", type: "checking", isDefault: true, initialBalance: 0 }` pra cada user que ainda não tem nenhuma.
   - Atualiza todas as `Transaction` com `bankAccountId = null` para apontar pra essa "Carteira" do user.

2. **API:** ao criar nova transação SEM `bankAccountId`, o servidor preenche com a conta `isDefault` do user. **Nada muda pra quem não usa multi-conta.**

3. **UI:** dashboard mostra **saldo total agregado** (soma de todas as contas) + breakdown opcional. Só quem cria 2+ contas vê o seletor.

### Decisão 3: PF/PJ — opt-in via setting

**Princípio:** invisível pra quem não quer.

```ts
Settings {
  showBusinessFinances: false  // default off
}

BankAccount {
  scope: "personal"  // ou "business"
}

CreditCard {
  scope: "personal"
}
```

**Comportamento:**
- `showBusinessFinances: false` (default): **toda UI esconde o conceito de scope**. Filtros somam tudo. Form de nova conta nem mostra campo "scope".
- `showBusinessFinances: true`: aparece toggle no header `[ Pessoal | Trabalho | Tudo ]`. Form de nova conta tem dropdown "Tipo: Pessoal / Trabalho / Cartão de crédito". Relatórios filtram por scope.

**Migration:** todas as contas/cards existentes ficam com `scope: "personal"`. Ninguém é forçado a nada.

**Por quê não usar workspaces separados:** complexidade enorme (auth, troca de contexto, dashboards duplicados). Scope no nível da conta é suficiente — quem quer separar PF/PJ cria contas distintas e o dashboard filtra.

### Decisão 4: Editar transferências e categorias

**Edit de transferência:**
- Endpoint `PATCH /api/finance/transactions/[id]` aceita atualizar `amount`, `bankAccountId`, `toBankAccountId`, `note`, `date`.
- Ao alterar amount/contas, **reverter o efeito antigo** nos saldos e **aplicar novo**: subtrai do antigo `from`, soma no antigo `to`, soma no novo `from`, subtrai no novo `to`.
- Em uma única transação Prisma (atomic).

**Edit de categoria:**
- Já existe: `PATCH /api/finance/transactions/[id]` com `{ categoryId }`.
- O que faltava era UI — clicar na transação no dashboard abre modal de edição.

---

## Fases de implementação (sem quebrar nada)

### Fase 0 — Decisões e revisão (você aprova)
**Tempo:** já. Esta proposta.

### Fase 1 — Schema + Migration + Backend (3 dias)

**Schema changes:**
```diff
model Transaction {
+  toBankAccountId  String?  // destino da transferência
+  toBankAccount    BankAccount? @relation("TransferDestination", fields: [toBankAccountId], references: [id], onDelete: SetNull)
}

model BankAccount {
+  scope            String   @default("personal") // personal | business
+  transfersIn      Transaction[] @relation("TransferDestination")
}

model CreditCard {
+  scope            String   @default("personal")
}

model RecurringTransaction {
+  bankAccountId    String?
+  bankAccount      BankAccount? @relation(fields: [bankAccountId], references: [id], onDelete: SetNull)
+  scope            String   @default("personal")
}

model Settings {
+  showBusinessFinances  Boolean @default(false)
}
```

**Migrations:**
1. Schema migration (adiciona campos, todos opcionais/com default)
2. Data migration: cria "Carteira" default + backfill de transactions
3. Data migration: cria categoria "Transferência" (per-user) + emoji ↔️

**Backend changes:**
- `src/lib/finance-engine.ts` (criar): funções utilitárias `applyTransactionEffect`, `revertTransactionEffect` que atualizam saldos das contas atomicamente. Reutilizadas em create/update/delete.
- `src/app/api/finance/bank-accounts/route.ts` (criar): GET (lista), POST (cria)
- `src/app/api/finance/bank-accounts/[id]/route.ts` (criar): GET, PATCH, DELETE (archive)
- `src/app/api/finance/transactions/route.ts` (atualizar): aceitar `type: "transfer"`, validar `toBankAccountId`, executar lógica de transferência
- `src/app/api/finance/transactions/[id]/route.ts` (atualizar): suportar edit de transfers (revert+apply atomicamente)
- `src/app/api/finance/summary/route.ts` (atualizar): filtros excluem `type = "transfer"` em totals; agrupa saldo por conta
- `/api/finance/recurring/run` (atualizar): respeita bankAccountId

**Bot WhatsApp:**
- Novo intent `transfer`: "transferi 500 do Nubank pro C6" → `{ type: "transfer", amount: 500, fromAccount: "Nubank", toAccount: "C6" }`
- Atualizar `execTransaction` pra aceitar transfer
- Edit support pra category: "muda categoria daquela despesa pra Saúde"

### Fase 2 — UI (3-4 dias)

**Componentes novos:**
1. `<AccountSelector />` — dropdown com avatar/cor das contas, "+ Nova conta" inline
2. `<TransferForm />` — modal/sheet com 2 dropdowns (de → para), valor, data, nota
3. `<AccountCard />` — card com saldo, ícone, ações (editar, arquivar)
4. `<ScopeToggle />` — `[Pessoal | Trabalho | Tudo]` no header (visível só se `showBusinessFinances`)

**Páginas:**
- `/finance/contas` — lista de contas, com saldo individual, total e botão "+ Nova conta"
- `/finance/cartoes` — já tem API; criar UI análoga
- `/finance` (dashboard): adicionar card "Suas contas" com mini-breakdown
- Form de nova transação: adicionar dropdown "Conta" (default = isDefault, ocultável se só tem 1 conta)
- `/settings`: novo toggle "Separar finanças pessoais e PJ"

**UX guiding:**
- Usuário com 0 contas extras: UI atual, nada muda. Form de nova transação não mostra seletor (tudo cai na "Carteira" automaticamente).
- Usuário cria 1ª conta extra: aparece seletor com aviso suave "Agora você pode escolher de qual conta saiu cada transação".
- Usuário ativa "PF/PJ": ao criar nova conta, dropdown adiciona campo "Tipo: Pessoal / Trabalho". Toggle aparece no header.

### Fase 3 — Edits e refinamento (2 dias)

- Edit modal de transação completo (amount, conta, data, categoria, nota, tags)
- Edit de transferências (com revert/apply automático)
- Bot: edit categoria + edit transferência via voz/texto

### Fase 4 — *(futuro, opcional)* Hábitos → Metas

A sugestão tangencial sobre conectar hábitos com metas:
- Novo modelo `HabitGoalLink { habitId, goalId, valuePerCompletion }`
- Ao completar hábito, incrementa `goal.currentValue`
- UI: ao criar/editar meta, opção "Vincular hábito que avança esta meta"
- Visual: barra de progresso anima quando hábito é checkado

Isso é grande e sai do escopo financeiro — proponho **deixar pra depois**, focar nas 3 features principais primeiro.

---

## Riscos e mitigações

| Risco | Mitigação |
|-------|-----------|
| Backfill de transactions falha em volume | Migration roda em batches de 1000 + transação Prisma. Logs por user. Se falhar pra X user, retry isolado. |
| Saldo das contas dessincroniza | Único caminho de update via `applyTransactionEffect`. Job noturno reconcilia: `sum(amount) per account` vs `account.balance`. Alerta se delta > 0.01. |
| Usuário fica confuso com seletor de conta | Default "Carteira" é suficiente. Seletor só aparece se ele criar 2ª conta. UI esconde scope se não opt-in. |
| Bot interpreta "transferi 500" errado | Suite de testes (já temos) recebe ~30 cases de transfer. Validar antes de deploy. |
| Quebra finance-summary do Pluggy legado | Filtros já existem (`source != "pluggy_legacy"`). Validar com query antes do deploy. |
| Ricardo's e do Thiago ficam com saldo errado | Eles têm pouquíssimas transações. Monitorar pós-deploy. |

---

## O que precisa de aprovação sua antes de começar

1. ✅/❌ **Estrutura geral** descrita acima
2. ✅/❌ **Decisão C para transfer** (1 record com `type=transfer` + `toBankAccountId`)
3. ✅/❌ **Scope opt-in via Settings** (não é multi-workspace)
4. ✅/❌ **Backfill automático "Carteira"** no deploy
5. ✅/❌ **Hábitos → Metas fica pra depois** (Fase 4)
6. ✅/❌ **Total ~8-10 dias de implementação** (Fase 1 backend + Fase 2 UI + Fase 3 edits)

Quer que eu detalhe alguma parte? Mude alguma decisão? Ou pode partir pra Fase 1?
