# Capas ilustradas de disciplina

Thumbnail quadrado (44px na lista) gerado por IA e guardado num **banco global
compartilhado entre todos os alunos**: "Cálculo I" é gerado uma vez para o produto
inteiro; o segundo aluno que importar Cálculo recebe a mesma imagem, custo zero.

O nome da matéria é **sempre texto do app**, nunca da imagem — modelo de imagem erra
letra. A arte é 100% ilustração, sem nenhum caractere.

## Contrato com o app

`StudySubject` serializado ganha **um** campo, em todas as rotas que o devolvem:

```jsonc
{ "id": "…", "name": "Cálculo Diferencial e Integral I", "coverUrl": "https://lumeonapp.com/media/covers/ab/9f2c1d0e4b7a.webp" }
```

`coverUrl` é nullable. O app trata `null`, string vazia e qualquer valor que não comece
com `http` como "sem capa" e desenha o selo derivado do nome. **`coverStatus` não é
exposto** — não há spinner de capa no cliente: o selo já é o estado de espera.

Rotas que serializam com a capa: `GET /api/estudos/plan`, `POST /api/estudos/plan`,
`POST /api/estudos/subjects`, `PATCH /api/estudos/subjects/[id]`,
`POST /api/moodle/connections/[id]/courses/[moodleCourseId]/import`.

## Os quatro degraus

| # | Caminho | Custo |
|---|---------|-------|
| 1 | `SubjectCoverAlias.slug` bate | 0 |
| 2 | `SubjectCover.topicSlug` bate | 0 |
| 3 | embedding do tema, cosseno ≥ 0.88 | ~US$0,0000002 |
| 4 | gera imagem nova | ~US$0,006 |

Toda variação de nome resolvida vira alias (degraus 2, 3 e 4) — é isso que faz o custo
tender a zero: o vocabulário de nomes de disciplina é finito e repetitivo.

**Limiar 0.88, conservador de propósito.** Reuso errado é pior que gerar de novo: uma
matéria de Direito com ilustração de engenharia é bug visível, e gerar à toa custa menos
de um centavo. Toda passagem pelo degrau 3 loga `subject_cover.similarity` com
`(labelNovo, labelAchado, similaridade, decisao)` — é esse log que calibra o limiar
depois de algumas centenas de disciplinas reais.

```bash
# Antes de mexer no limiar (read-only, só embeddings, não gera imagem):
npx tsx scripts/calibrate-cover-similarity.ts
```

**Sem pgvector nesta VPS** (verificado: 45 extensões disponíveis, nenhuma `vector`) — o
cosseno roda em JS sobre `SubjectCover.embedding` (JSONB). O banco é pequeno por
natureza; se um dia passar de alguns milhares de capas, aí sim vale instalar pgvector.

**Concorrência:** os degraus 3 e 4 rodam sob `pg_advisory_xact_lock(hashtext(slug))`, e
o degrau 2 é refeito dentro do lock. Dois alunos importando "Cálculo I" ao mesmo tempo
produzem **uma** imagem e dois vínculos.

## Onde a capa é resolvida

`resolveSubjectCover(subjectId, theme?)` é idempotente (sai na hora se já houver
`coverId`) e **nunca lança** — a capa é cosmética e não pode derrubar a análise dos
materiais, que é a feature de verdade.

- **Fim da Etapa 2** (`moodle/ai.ts` → `onSubjectAnalyzed`) — caminho principal, com o
  tema que a IA extraiu do plano de ensino (`subjectTopic` + `coverObjects`).
- **Import do curso** — rede de segurança para curso sem material analisável.
- **Criação manual** (`POST /estudos/subjects` e o wizard em `POST /estudos/plan`) — o
  tema sai da normalização determinística do nome.
- **Cron** `/api/cron/subject-covers` — pega o que ficou para trás (teto batido, falha
  do modelo, matéria criada antes desta feature).

Nunca no caminho síncrono do request: a geração leva 10–25s.

## Custo e tetos

`gpt-image-2`, 1024×1024, quality `low` (~US$0,006/imagem), reduzido para WebP 512²
antes de gravar. O destino é um thumb de 44px — `medium` custaria ~4× sem ganho visível.

| Teto | Valor | Onde |
|------|-------|------|
| Por conta, mensal | 10 | `SUBJECT_COVER_MONTHLY_LIMIT_PER_USER` |
| Global, diário | 25 | `SUBJECT_COVER_DAILY_GLOBAL_LIMIT` |

Dimensionados sobre o uso real (o produto inteiro gastou US$0,09 de IA nos 30 dias
anteriores a ago/2026). Estourar **não é erro**: a capa vira `skipped` e o app mostra o
selo derivado do nome. Falha do modelo (moderação, timeout) vira `failed`, loga e segue.

**Cache hit não consome cota** — é o ponto do banco global. Só o degrau 4 conta em
`AiUsageLog` (`type: subject_cover_generate`).

## Armazenamento e serving

Os arquivos ficam em `/home/ubuntu/lumeon-media/covers/<shard>/<hash12>.webp`, **fora**
do diretório de deploy — dentro de `lumeon-a/` ou `lumeon-b/` sumiriam no próximo
blue/green. Configurável por `COVERS_MEDIA_DIR`.

O nome vem do sha256 do conteúdo → URL imutável → `max-age=31536000, immutable`.

Hoje o serving é a rota Next `/api/media/covers/[...key]` (path público `/media/covers/…`
via rewrite do `next.config.ts`). Para passar ao nginx — mais barato, não ocupa worker
do Node — basta adicionar ao server block e recarregar; a URL pública não muda, então
links já gravados continuam válidos:

```nginx
location /media/covers/ {
    alias /home/ubuntu/lumeon-media/covers/;
    add_header Cache-Control "public, max-age=31536000, immutable";
    access_log off;
    try_files $uri =404;
}
```

## Crontab

Uma vez por dia basta — o caminho principal é a Etapa 2, e o cron é só rede de segurança:

```cron
17 4 * * * curl -sS -X POST -H "Authorization: Bearer $CRON_SECRET" https://lumeonapp.com/api/cron/subject-covers >> /var/log/lumeon-subject-covers.log 2>&1
```

## Backfill

```bash
npx tsx scripts/backfill-subject-covers.ts              # dry-run: relatório de custo, não escreve nada
npx tsx scripts/backfill-subject-covers.ts --commit
npx tsx scripts/backfill-subject-covers.ts --commit --limit 5
```

O dry-run agrupa as matérias sem capa por slug canônico e separa o que resolve de graça
do que é imagem nova de verdade. O número mostrado é o **teto** do custo: o degrau 3
pode reduzi-lo reusando tema semelhante.

## Segurança do prompt

`subjectTopic` e `coverObjects` vêm do Moodle da instituição, passando por um LLM — são
texto de terceiro e entrada hostil por definição. `sanitizeForPrompt` descarta o valor
**inteiro** quando detecta marcador de injeção, URL ou caractere fora de
letra/espaço/hífen/vírgula, e o template cai no fallback determinístico do nome.
Descartar é deliberado: remendar texto adversarial é como sanitizar SQL na mão.

O `fullName` cru do Moodle **nunca** entra no prompt — só o rótulo canônico.

## Testes

```bash
npx tsx --test src/server/estudos/cover-core.test.ts   # 20 testes, sem rede
npx tsx --test src/server/moodle/ai-core.test.ts       # 36 testes (regressão da Etapa 2)
```
