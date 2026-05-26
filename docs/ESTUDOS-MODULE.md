# Módulo de Estudos — Plano de Implementação

> Novo módulo do Lumeon para organização de estudos, adaptável a vários tipos de
> estudante (vestibular, concurso, faculdade, escola, autodidata). Segue o
> **encanamento de módulo** já existente (registro em `modules.ts`, aba no
> bottom-nav, widget no dashboard, XP/badges, onboarding adaptativo) — mas com
> domínio 100% próprio.

**Status:** 🟡 Em construção · Iniciado em 2026-05-25
**Owner:** Lucas

---

## 1. Visão

> Um módulo onde o estudante cadastra o que precisa estudar, o app organiza o
> cronograma (**manual ou via IA**), cronometra as sessões e — diferencial —
> agenda **revisões automáticas** pra fixar o conteúdo.

A adaptabilidade a vários perfis vem de um **onboarding/wizard** que detecta o
tipo de estudante e ajusta vocabulário e defaults.

### Insight central
IA e manual são **duas portas de entrada pro mesmo plano**. Ambas produzem a
mesma estrutura de dados (matérias, tópicos, pesos, cronograma). Depois de
criado, tudo entra no **mesmo motor de execução** (sessões, revisões, progresso).

```
   [Wizard IA] ──────►  ┌─────────────────────┐
                        │   PLANO DE ESTUDOS  │ ──► [Motor de execução]
   [Montar manual] ───► │ matérias·tópicos·   │       sessões · revisões
                        │ pesos·cronograma    │       progresso · ajuste
                        └─────────────────────┘
```

---

## 2. Decisões travadas (revisar com o Lucas se necessário)

| # | Decisão | Escolha | Justificativa |
|---|---------|---------|---------------|
| D1 | Modo de organização | **Ciclo de estudos** no MVP; cronograma semanal na Fase 5 | Ciclo é mais flexível, cobre concurso/vestibular/autodidata e é o que a IA monta melhor |
| D2 | Profundidade do conteúdo | **Matérias + Tópicos** desde o MVP | Tópicos dão poder (cobertura, revisão por tópico) e a IA preenche sozinha — não pesa pro usuário |
| D3 | Revisão espaçada | **Fase 3** (schema já preparado na Fundação) | É o diferencial de retenção, mas exige cron+notificações; não pode atrasar o MVP |
| D4 | Stack de IA | `gpt-4.1-nano` (JSON mode), com opção de subir pra `gpt-4.1-mini` | Mesmo motor do plano de treino; reusa `ai-usage.ts` (limites+log+custo) |
| D5 | Cronômetro | Cronômetro próprio simples no MVP | Evita acoplar ao Pomodoro agora; integração opcional depois |

---

## 3. Anatomia de um plano de estudos (referência de domínio)

As 7 variáveis que todo plano conecta:
1. **Objetivo + prazo** — para quê e até quando (data da prova)
2. **Conteúdo** — matérias e tópicos
3. **Peso / prioridade** — quanto cada matéria importa / dificuldade percebida
4. **Tempo disponível** — horas/dias por semana
5. **Distribuição** — ciclo (fila rotativa) ou cronograma semanal (grade fixa)
6. **Método** — teoria, exercícios, revisão, simulado
7. **Revisão** — espaçada (1d/7d/30d) pra combater a curva do esquecimento

Por cima: **acompanhamento** (cobertura de conteúdo, tempo estudado, % de acerto).

---

## 4. Modelo de dados (Prisma)

| Entidade | Papel |
|----------|-------|
| **StudyPlan** | Container: objetivo, tipo de estudante, data-alvo, modo (ciclo/semanal), origem (IA/manual), horas/semana, estratégia |
| **StudySubject** | Matéria/disciplina: nome, cor, peso, dificuldade, posição |
| **StudyTopic** | Assunto dentro da matéria: status (todo/studying/done/mastered) |
| **StudySession** | Execução real: matéria, tópico, tempo, tipo, questões/acertos |
| **StudyReview** | Revisão espaçada agendada de um tópico (intervalo, stage, status) |

Relações no `User`: `studyPlans`, `studySessions`, `studyReviews`.

---

## 5. O Wizard de IA

**Input (passos adaptativos):** objetivo/tipo → detalhe + data-alvo → conteúdo
(IA pré-popula p/ ENEM, extrai de edital colado p/ concurso, ou lista manual) →
dificuldades → tempo disponível → momento (zero/revisão/reta final).

**Output (JSON):** matérias com peso · tópicos · ciclo montado no tempo
disponível · metas · estratégia textual · (Fase 3) revisões iniciais.

**Stack:** `openai.chat.completions.create`, `model: gpt-4.1-nano`,
`response_format: { type: "json_object" }`, `temperature: 0.7`,
`max_tokens: 4000`. Limite mensal por usuário via `canUseStudyPlanAi` +
`logAiUsage` (clones dos do treino). Plano gerado é 100% editável + endpoint de
`adjust` ("refaz priorizando X").

---

## 6. Gamificação

Novos `REWARDS` em `src/lib/constants.ts` (valores a calibrar):
- `STUDY_SESSION_COMPLETE` — concluir sessão de estudo
- `STUDY_TOPIC_DONE` — marcar tópico como concluído
- `STUDY_REVIEW_DONE` — completar uma revisão agendada
- `STUDY_GOAL_WEEK` — bater meta semanal de horas

Badges: primeiro estudo, primeira matéria, plano criado, streak de estudo,
X horas acumuladas, mestre de matéria (todos os tópicos `mastered`).

---

## 7. Fases de implementação

### Fase 0 — Fundação 🏗️ ✅
- [x] Models Prisma: StudyPlan, StudySubject, StudyTopic, StudySession, StudyReview
- [x] Relações no `User` (studyPlans, studySessions, studyReviews)
- [x] `prisma db push` + `prisma generate` — aplicado em produção (tabelas verificadas)
- [x] `src/types/estudos.ts` (tipos do domínio + input do wizard)
- [x] Registrar módulo em `src/lib/modules.ts` (ModuleId, MODULES, ALL_MODULE_IDS, perfis)

### Fase 1 — Plano manual (CRUD) ✅
- [x] API: `/api/estudos/plan` (GET/POST + [id] PATCH/DELETE), `/subjects`, `/topics`
- [x] `src/server/estudos/serialize.ts` (models Prisma → DTOs)
- [x] Tela `/estudos` (page + layout c/ ModuleGuard + estudos-client): criar plano,
      matérias (cor/peso/dificuldade), tópicos com status clicável, barra de progresso
- [x] Entrada na navegação: `tab-context`, `bottom-nav`, `sidebar`, `app-shell`, i18n nav (pt/en/es)
- ⏳ Sub-tabs (Plano · Histórico) movidas pra Fase 2 (Histórico só existe com sessões)
- ⚠️ Não testado em navegador (build/deploy não executado sem pedido) — só type-check + DB

### Fase 2 — Execução + progresso ✅
- [x] API: `/api/estudos/sessions` (GET/POST), `/stats`
- [x] Registrar sessão (matéria/tópico, tempo, tipo, questões/acertos) + cronômetro
- [x] Tela de progresso (cobertura de tópicos + tempo estudado por matéria + histórico)
- [x] Widget no dashboard (`estudos-widget.tsx`) ligado em desktop + mobile
- [x] Gamificação: XP/coins por sessão (`constants.ts`) + 5 badges (`badges.ts`)

### Fase 3 — Revisão espaçada ⭐ ✅ (core)
- [x] API: `/api/estudos/reviews` (GET due) + `[id]` (PATCH done/skipped)
- [x] Gerar revisões automaticamente após estudar um tópico (1/7/30/90d, incremental)
- [x] Tela "Revisões de hoje" (`study-reviews.tsx`) com badge de contagem
- ⏳ Cron diário + notificação `study_review` no `notification-engine` → Fase 5 (canal)

### Fase 4 — Wizard IA ✅ (validado end-to-end)
- [x] `src/server/estudos/generateStudyPlan.ts` (gpt-4.1-nano, JSON mode, retry)
- [x] `canUseStudyPlanAi` + `STUDY_PLAN_MONTHLY_LIMIT` em `ai-usage.ts` + enum `AiUsageType`
- [x] API: `/api/estudos/plan/generate` (gate de uso, admin isento, persiste tudo)
- [x] Wizard UI (`study-wizard.tsx`, 3 passos adaptativos + edital p/ concurso)
- [x] Matérias do ENEM inferidas pela IA / parsing de edital colado
- ⏳ Endpoint `/adjust` ("refaz priorizando X") — roadmap

**MVP entregue = Fases 0 → 4** (plano manual + IA + execução + progresso + revisão).

### Fase 5 — Extras (pós-MVP / roadmap) — recomendado APÓS testar o núcleo
- [ ] **Cronograma semanal** (2º modo de organização; schema já tem `organization`)
- [ ] **Simulados + desempenho por matéria** (% de acerto; dados já coletados em sessões)
- [ ] **Anotações/materiais por tópico** (campo `notes` já existe no schema)
- [ ] **Integração agenda/Google Calendar** (provas, prazos viram eventos) — toca módulo agenda
- [ ] **WhatsApp/Notificações** (registrar estudo + lembrete de revisão pela Lu) — toca canais
- [ ] **Endpoint `/adjust`** do plano por IA

> Estes itens tocam outros módulos (agenda, canais/WhatsApp) ou ampliam superfície.
> Recomendação de engenharia: validar Fases 0–4 em uso real antes de investir aqui.

---

## 8. Notas de segurança
- **NUNCA** rodar `db:reset` / `--force-reset` / DROP — banco de produção.
- Aplicar schema com `prisma db push` (aditivo), sempre com OK do Lucas.
- Não fazer build/deploy sem pedido explícito.
