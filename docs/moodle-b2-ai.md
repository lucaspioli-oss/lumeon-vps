# Moodle "Conteúdo estruturado" — Etapa 2 (B2): IA + download + cronograma

Aditivo sobre o B1 (estruturação por `modname` → `CourseMaterial`/`CourseActivity`). O B2
lê os documentos (plano de ensino, slides, enunciados) por IA e extrai o **cronograma**
(`CourseScheduleItem`), além de um proxy de download autenticado.

Status: **implementado e validado contra dados reais (PMI3340 / PMI3339)**. Ainda **não
deployado** em blue/green (aguardando OK).

---

## 1. O que mudou no modelo de dados

Migration idempotente: `prisma/sql/moodle_ai_setup.sql` (rodar via `psql "$DATABASE_URL" -f ...`).
**Já aplicada em produção** (1 jun 2026).

- **`CourseScheduleItem`** (nova tabela): cronograma extraído por IA.
  `{ id, studySubjectId, moodleCourseId, type(lecture|exam|deadline|holiday|other),
  title, date, endDate?, description?, source(syllabus_ai|moodle), sourceMaterialId?,
  confidence?(0..1), createdAt, updatedAt }`. `onDelete: Cascade` por `studySubjectId` e por
  `sourceMaterialId`.
- **`ScheduleItemSource`** (novo enum Postgres): `syllabus_ai | moodle`.
- **`AiUsageType`** ganhou o valor **`moodle_doc_analyze`** (gating/custo).
- **`MoodleCourse.aiAnalyzedAt`** (nova coluna): timestamp do último drain de IA.

As colunas de IA do `CourseMaterial` (`aiStatus/aiProcessedAt/aiSummary/aiDocType/
contentHash/timemodified`) **já existiam** desde o B1 — B2 só as preenche.

> ⚠️ A migration usa `ALTER TYPE ... ADD VALUE` **fora de transação** (autocommit) e o
> resto em `BEGIN/COMMIT`. Tudo `IF NOT EXISTS`/guards → idempotente e não-destrutivo.

---

## 2. Arquitetura (espelha o B1: núcleo puro + wrapper com DI)

| Arquivo | Papel |
|---|---|
| `src/server/moodle/file-fetch.ts` | `fetchMoodleFile()` — download binário anti-SSRF (host == site, redirect só mesmo host), limite ~20 MB (Content-Length **e** streaming), timeout, `&token=`. `fetch` injetável. |
| `src/server/moodle/doc-text.ts` | `extractText()` — PDF (pdf-parse v2, 15 primeiras págs), DOCX (mammoth), PPTX (officeparser), texto. PDF sem camada de texto → `empty` (skip). `detectFormat()` puro. Libs pesadas em `import()` dinâmico. |
| `src/server/moodle/ai-core.ts` | **Núcleo PURO** (`@/`-free): prompt, parse tolerante, `normalizeAiDate` (pt-BR/ISO), `mapAnalysisToScheduleItems`, `deriveContentStatus`, `materialContentChanged`, e a orquestração (`processClaimedMaterial`, `drainProcessable`, `drainSubject`, `reanalyzeSubject`) com I/O injetado. |
| `src/server/moodle/ai.ts` | Wrapper de produção: liga Prisma/OpenAI(`gpt-4.1-nano`)/decrypt/fetch/extract/gating. Exporta `runMoodleAiDrain`, `drainMoodleSubject`, `reanalyzeMoodleSubject`. |
| `src/lib/ai-usage.ts` | `canUseMoodleDocAnalyze(userId, subjectId)` + `MOODLE_DOC_ANALYZE_MONTHLY_LIMIT = 120` (teto **por disciplina/mês**, via `metadata.subjectId`). |

**Enfileira no import/sync, processa no cron:** materiais nascem `aiStatus='pending'`
(import) e voltam a `pending` no resync quando `timemodified` muda
(`materialContentChanged`); o cron drena.

### Dedup / idempotência
- Por material: a reanálise/processamento faz `DELETE WHERE sourceMaterialId=X` antes de
  reinserir os `CourseScheduleItem` daquele material.
- Por conteúdo: após extrair o texto, compara `sha256` com `contentHash`. Igual (mesmo que
  `timemodified` tenha mudado) → fecha `done` **sem chamar a IA** e mantém o cronograma.
- Concorrência: `claimMaterial` (`pending`→`processing`) é atômico; `processing` "stale"
  (>15 min) é reivindicado no próximo drain (nunca trava).

### Status determinístico (regra do envelope)
`deriveContentStatus(materiais)`:
- algum `pending|processing` → **`analyzing`**
- todos `done|skipped` → **`ready`**
- algum `error` com outros ok → **`partial`**
- todos `error` → **`error`**
- sem materiais → **`ready`**

O endpoint deriva isso **ao vivo** dos `aiStatus` (a menos que o B1 ainda esteja
`structuring`). Nunca fica preso em `analyzing` (too-large/SSRF/formato não suportado/PDF
escaneado → `skipped`; só falha de rede/parse/IA vira `error`).

---

## 3. Cron de IA

Rota: `POST|GET /api/cron/moodle-ai` (Bearer `CRON_SECRET`, igual ao `moodle-sync`).
Drena um lote (`?batch=`, default 12, máx 50) de materiais `pending`+`processing` stale.

**Crontab (root)** — adicionar (a cada 10 min; @devops aplica):

```
0,10,20,30,40,50 * * * * curl -fsS --max-time 120 -H "Authorization: Bearer $CRON_SECRET" https://lumeonapp.com/api/cron/moodle-ai >> /var/log/lumeon-moodle-ai.log 2>&1
```

(usa o mesmo `CRON_SECRET` do `moodle-sync 0 */6`.)

---

## 4. Contratos para o Flutter (F3 / F4)

### F3 — "Analisar de novo"

```
POST /api/estudos/subjects/{subjectId}/reanalyze
Auth: sessão (cookie/JWT NextAuth) — mesmo das demais rotas /estudos
Body: (nenhum)

200/202 (202):
  { "status": "analyzing" | "ready", "materialsQueued": <int> }

Erros:
  401 { "error": "Unauthorized" }
  404 { "error": "Matéria não encontrada" }            // inexistente ou de outro user
  404 { "error": "Matéria não vinculada a um curso Moodle" }
  500 { "error": "Falha ao reanalisar" }
```

Comportamento: reseta **todos** os materiais da disciplina para `pending` (limpa
`contentHash`/resultado), devolve `202` na hora com `status:"analyzing"`, e dispara o
processamento em background (o cron `moodle-ai` é a rede de segurança). O app deve
**pollar** `GET .../moodle-content` enquanto `status ∈ {structuring, analyzing}`.

### F4 — abrir/baixar arquivo do material

```
GET /api/estudos/materials/{materialId}/file
Auth: sessão

200: binário (stream)
  Content-Type: <mime do arquivo>
  Content-Disposition: inline; filename="..."; filename*=UTF-8''...
  Cache-Control: private, no-store, max-age=0

Erros (JSON):
  401 { "error": "Unauthorized" }
  404 { "error": "Material não encontrado" }            // inexistente/de outro user
  404 { "error": "Conexão Moodle não encontrada" }
  400 { "error": "Material sem arquivo para download (link externo ou sem anexo)." }
  400 { "error": "Download bloqueado por segurança." } // anti-SSRF
  413 { "error": "Arquivo muito grande para download." } // > 20 MB
  502 { "error": "Não conseguimos baixar o arquivo do Moodle." }
```

Valida ownership (material → disciplina → plano do user), decifra o token da conexão
server-side e faz proxy via `fetchMoodleFile` (o **wstoken nunca chega ao cliente**).
Para `kind == "link"` (url externa) o app deve abrir `moodleUrl`/`fileUrl` direto, não o proxy.

### Envelope `GET .../moodle-content` (inalterado em shape; `schedule` agora preenchido)

```
{ status, materials[], activities[], schedule[] }
```
`schedule[]` = `CourseScheduleItemDTO` (ver `src/types/estudos.ts`), datas ISO 8601 UTC.
Datas de aula sem hora saem ao **meio-dia UTC** (`T12:00:00Z`) para evitar off-by-one em
UTC-3 ao exibir só a data.

---

## 5. Validação (dados reais, 1 jun 2026)

`PMI3340 - Engenharia de Perfuração (2025)`, 26 materiais:
- `analyzing` (26 pending) → drain (45 s) → **`ready`** (`done:18, skipped:8`).
- **14 itens de cronograma** extraídos (aulas, listas de exercícios, entrega de projeto)
  com datas reais + `confidence`.
- Skipped legítimos: 2 links, 5 PDFs escaneados (capítulos de livro sem camada de texto —
  OCR fora da v1), 1 `.zip` (formato não suportado / 22 MB > limite).
- Resync não reprocessa material `done` inalterado (dedup por `contentHash`).
- Proxy `/file` (núcleo): baixou um PDF real de 15,3 MB com mime correto.

`PMI3339` (10 materiais): drain → **`ready`** (`done:10`), 41 schedule items no total das duas.

### Testes
`node --import tsx --test --test-force-exit src/server/moodle/*.test.ts` — verdes.
Novos: `ai-core.test.ts` (29), `file-fetch.test.ts` (13), `doc-text.test.ts` (4). B1 intacto.
`--test-force-exit` é necessário só porque `@/lib/rate-limit` mantém um `setInterval`
(não-unref'd, pré-existente do B1).
`npx tsc --noEmit`: **0 erros** nos arquivos do B2 (o repo tem erros pré-existentes e builda
com `typescript.ignoreBuildErrors`).

---

## 6. Dependências adicionadas

`pdf-parse@^2` (class-based: `new PDFParse({data}).getText({first})`), `mammoth@^1`,
`officeparser@^7` (`parseOffice(buffer)` → AST → `.toText()`).

---

## 7. Pendências / próximos passos

- **Deploy blue/green** (não feito — aguarda OK; `sudo bash build.sh`).
- Adicionar a linha do crontab `moodle-ai` (via @devops).
- OCR de PDFs escaneados (fora da v1; hoje viram `skipped`).
- Ano inferido pela IA pode errar quando o documento omite o ano (visto 1 item 2024 numa
  disciplina 2025) — aceitável na v1; `confidence` ajuda a UI a sinalizar.
