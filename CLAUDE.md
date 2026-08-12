# Lumeon — instruções do projeto para o Claude

App de produtividade/gamificação em produção: **lumeonapp.com**. Pendências e histórico vivem na memória persistente global — conferir antes de mexer.

## Stack

- Next.js 16, projeto em `src/`, Prisma + PostgreSQL 17 local (127.0.0.1:5432, role `lumeon`, senha em `/root/lumeon-db.pw`), NextAuth (JWT).
- Supabase SÓ para Realtime (presença/chat/broadcast) — os dados ficam no Postgres local.
- Stripe (web) + Apple IAP (iOS) · WhatsApp Cloud API oficial (`whatsapp.ts` é a fachada; Baileys morto em `legacy/`) · Resend (e-mails).
- App mobile é Flutter (repo GitHub `lumeon-vps` = espelho do web para referência; `.blend` e PII fora do git).

## Produção / deploy

- Blue/green nas portas 3000/3001: `sudo bash build.sh` — **SÓ com pedido explícito do Lucas**.
- Os slots rodam como apps **PM2 do root** (`lumeon-a`/`lumeon-b`), gerenciados pelo build.sh. Nunca registrar o working tree no pm2 nem criar apps por fora; restart de emergência = `pm2 restart` do slot indicado em `.active-port`.
- ⚠️ O deploy leva o **working tree inteiro** (histórico de deploys sem commit). Nunca deixar trabalho pela metade em arquivos que o build compila.
- `build.sh` tira snapshot pré-build (guarda 3); `rollback.sh` restaura sem rebuild — **não reverte DB**.
- `.env` da raiz é a fonte de env vars. Gates de versão do app (soft/hard) são env GLOBAIS e só podem apontar para build JÁ publicado na loja — usar as skills `lumeon-update-soft`/`lumeon-update-hard`.

## Banco

- Migrations: `prisma db push` (sem flags) ou `prisma migrate deploy`. Comandos destrutivos são bloqueados por hook (apagaram a produção em 17/03/2026).
- ⚠️ `next dev` no working tree dispara crons contra o DB de PRODUÇÃO, e o Prisma CLI ignora `DATABASE_URL` exportada no shell — para desenvolver, usar banco descartável (receita na memória `pitfall_dev_server_hits_prod_db`).

## Pegadinhas conhecidas

- `npm run lint` está QUEBRADO no Next 16 — não usar como gate; a validação real é o build.
- Middleware precisa estar em `src/middleware.ts` (na raiz o Next não compila e o paywall fica inerte). `instrumentation.ts` quebra o build. `planStatus` do JWT não atualiza sozinho após mudança de plano.
- Timezone: cálculos de "hoje" em UTC zeram contagens entre 21h e 23h59 BRT — sempre calcular em `America/Sao_Paulo`.
- Scripts que editam muitos arquivos em massa: caçar vírgula dupla e redeclaração de variável ANTES de buildar (já quebrou build 2×).
- `sharp` pinado em 0.34.5 — não subir de versão.
- APIs protegidas retornam 403 `PLAN_INACTIVE` (gate em ~130 rotas) — o Flutter precisa tratar.
- Contas cortesia têm `plan: active` sem Stripe nem IAP — não confundir com pagante em relatórios de receita. Receita "verdade" = Stripe (Purchase do Gerenciador Meta é fantasma; IAP Apple não aparece no dash).

## Convenções

- Commits convencionais (`feat:`, `fix:`…); commit/push só quando o Lucas pedir (push é sempre decisão dele).
- Strings de UI em pt-BR com acentuação perfeita; design distintivo, nunca genérico; modais com X não fecham no backdrop.
