#!/bin/bash
set -e

export PATH=/root/.nvm/versions/node/v22.19.0/bin:$PATH
# Limita memória do build para evitar OOM killer
export NODE_OPTIONS="--max-old-space-size=6144"

MAIN=/home/ubuntu/lumeon
STAGING_A=/home/ubuntu/lumeon-a   # roda na porta 3000
STAGING_B=/home/ubuntu/lumeon-b   # roda na porta 3001

# ── Detect active/standby ────────────────────────────────────────────────────
ACTIVE_PORT=$(cat $MAIN/.active-port 2>/dev/null || echo "3000")
if [ "$ACTIVE_PORT" = "3000" ]; then
  STANDBY_PORT=3001
  ACTIVE_DIR=$STAGING_A
  STANDBY_DIR=$STAGING_B
else
  STANDBY_PORT=3000
  ACTIVE_DIR=$STAGING_B
  STANDBY_DIR=$STAGING_A
fi
echo "[build] Ativo: porta $ACTIVE_PORT ($ACTIVE_DIR)"
echo "[build] Build em: porta $STANDBY_PORT ($STANDBY_DIR) — servidor ativo NUNCA é tocado"

# Nomes dos apps no pm2 = nome do diretório do slot (lumeon-a / lumeon-b).
PM2=/root/.nvm/versions/node/v22.19.0/bin/pm2
ACTIVE_APP=$(basename $ACTIVE_DIR)
STANDBY_APP=$(basename $STANDBY_DIR)

# ── GATE DE SCHEMA — aborta se o banco não estiver em dia ────────────────────
# Este script roda `prisma generate` mas NUNCA aplicou migração. Em 2026 isso
# produziu 576 erros P2022 em produção ("Settings.emailOptOut does not exist"):
# o código subiu conhecendo uma coluna que o banco não tinha.
#
# A escolha aqui é DETECTAR, não aplicar. Aplicar sozinho seria pior: um
# `db push` automático num schema com coluna renomeada apaga dados sem ninguém
# aprovar — e esta base já perdeu produção uma vez por comando destrutivo.
# Falha da própria ferramenta (banco fora, prisma quebrado) NÃO bloqueia deploy;
# só drift concreto bloqueia.
echo "[build] Verificando se o banco está em dia com o schema..."
cd $MAIN
if DRIFT=$(npx prisma migrate diff \
      --from-schema-datasource prisma/schema.prisma \
      --to-schema-datamodel prisma/schema.prisma \
      --script 2>/dev/null); then
  if echo "$DRIFT" | grep -q "empty migration"; then
    echo "[build] Schema em dia com o banco."
  else
    echo ""
    echo "[build] ================== DEPLOY ABORTADO =================="
    echo "[build] O schema.prisma diverge do banco. Subir assim quebra"
    echo "[build] em runtime (P2022), não no build. Falta aplicar:"
    echo ""
    echo "$DRIFT" | grep -E "^(ALTER|CREATE|DROP)" | head -20 | sed 's/^/[build]   /'
    echo ""
    echo "[build] REVISE o SQL acima antes de aplicar. Se for aditivo"
    echo "[build] (ADD COLUMN/CREATE), rode:  cd $MAIN && npx prisma db push"
    echo "[build] Se houver DROP ou RENAME, NÃO rode db push — planeje a"
    echo "[build] migração com backup antes. Nada foi alterado."
    echo "[build] ======================================================"
    exit 1
  fi
else
  echo "[build] AVISO: não consegui verificar o schema (banco fora?) — seguindo."
fi

# ── Snapshot de rollback: salva a versão ATIVA (intocada) antes do build ──────
# Guarda as últimas 3 versões em /home/ubuntu/lumeon-backups usando hardlinks
# (--link-dest) → barato em disco. É uma rede de segurança independente do
# blue/green: se o deploy der errado, rollback.sh restaura qualquer um desses
# snapshots SEM precisar rebuildar. Falha aqui NUNCA aborta o deploy.
SNAP_ROOT=/home/ubuntu/lumeon-backups
if mkdir -p "$SNAP_ROOT" 2>/dev/null; then
  SNAP_DIR="$SNAP_ROOT/$(date +%Y%m%d-%H%M%S)"
  LATEST_SNAP=$(ls -1dt "$SNAP_ROOT"/*/ 2>/dev/null | head -1 || true)
  echo "[build] Snapshot de rollback da versão ativa → $SNAP_DIR"
  if rsync -a --delete \
       --exclude=.git \
       --exclude=whatsapp-session \
       --exclude='whatsapp-session-backup*' \
       --exclude=logs \
       --exclude=audit-results \
       ${LATEST_SNAP:+--link-dest="$LATEST_SNAP"} \
       "$ACTIVE_DIR/" "$SNAP_DIR/" 2>"$SNAP_ROOT/.last-snapshot.log"; then
    echo "$ACTIVE_PORT" > "$SNAP_DIR/.snapshot-port"
    echo "$ACTIVE_DIR"  > "$SNAP_DIR/.snapshot-source"
    date -Iseconds      > "$SNAP_DIR/.snapshot-date"
    # Poda: mantém só os 3 snapshots mais recentes
    ls -1dt "$SNAP_ROOT"/*/ 2>/dev/null | tail -n +4 | xargs -r rm -rf || true
    echo "[build] Snapshot OK. Versões guardadas: $(ls -1d "$SNAP_ROOT"/*/ 2>/dev/null | wc -l) (máx 3)"
  else
    echo "[build] AVISO: snapshot de rollback falhou (ver $SNAP_ROOT/.last-snapshot.log) — seguindo com o build."
    rm -rf "$SNAP_DIR" 2>/dev/null || true
  fi
else
  echo "[build] AVISO: não consegui criar $SNAP_ROOT — pulando snapshot."
fi

# ── Ativa swap temporário se não houver swap livre ───────────────────────────
SWAP_FREE=$(free -m | awk '/^Swap:/{print $4}')
if [ "${SWAP_FREE:-0}" -lt 512 ] 2>/dev/null; then
  echo "[build] Pouco swap disponível (${SWAP_FREE}MB) — criando swapfile temporário..."
  if [ ! -f /swapfile ]; then
    fallocate -l 2G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=2048 2>/dev/null
    chmod 600 /swapfile
    mkswap /swapfile
  fi
  swapon /swapfile 2>/dev/null || true
  echo "[build] Swap ativo: $(free -m | awk '/^Swap:/{print $2}')MB"
fi

# ── Trap: se o build falhar, garante que o servidor ativo está no ar ─────────
_ensure_active_up() {
  local exit_code=$?
  if [ $exit_code -ne 0 ]; then
    echo "[build] ERRO (exit $exit_code) — verificando servidor ativo na porta $ACTIVE_PORT..."
    if ! curl -sf http://localhost:$ACTIVE_PORT/ > /dev/null 2>&1; then
      echo "[build] Servidor ativo caiu! Reiniciando $ACTIVE_DIR na porta $ACTIVE_PORT..."
      # Via pm2 quando o app existir (é ele quem mantém o processo de pé);
      # nohup só como último recurso, para não depender do pm2 na emergência.
      if $PM2 describe "$ACTIVE_APP" > /dev/null 2>&1; then
        $PM2 restart "$ACTIVE_APP" --update-env > /dev/null 2>&1 || true
      else
        cd $ACTIVE_DIR
        PORT=$ACTIVE_PORT nohup npm start > /tmp/lumeon-recovery.log 2>&1 &
      fi
      sleep 5
      if curl -sf http://localhost:$ACTIVE_PORT/ > /dev/null 2>&1; then
        echo "[build] Servidor ativo recuperado na porta $ACTIVE_PORT."
      else
        echo "[build] CRÍTICO: não conseguiu recuperar o servidor! Ver /tmp/lumeon-recovery.log"
      fi
    else
      echo "[build] Servidor ativo OK na porta $ACTIVE_PORT."
    fi
  fi
}
trap _ensure_active_up EXIT

# ── Sync source para o dir standby (exclui node_modules e .next) ─────────────
echo "[build] Sincronizando código para $STANDBY_DIR..."
rsync -a --delete \
  --exclude=node_modules \
  --exclude=.next \
  --exclude=.git \
  --exclude='.active-port' \
  --exclude=whatsapp-session* \
  --exclude=whatsapp-pool \
  --exclude=assets \
  --exclude=logs \
  --exclude=audit-results \
  $MAIN/ $STANDBY_DIR/

# Sincroniza node_modules só se package.json mudou desde o último sync.
# Comparamos contra o hash que foi efetivamente sincronizado por último (sidecar),
# NÃO contra $STANDBY_DIR/package.json — que acabou de ser sobrescrito pelo rsync acima
# e por isso seria sempre igual ao do MAIN, mascarando alterações reais.
MAIN_PKG_HASH=$(md5sum $MAIN/package.json | cut -d' ' -f1)
LAST_SYNC_HASH=$(cat $STANDBY_DIR/.node_modules.hash 2>/dev/null || echo "none")
if [ "$MAIN_PKG_HASH" != "$LAST_SYNC_HASH" ] || [ ! -d "$STANDBY_DIR/node_modules" ]; then
  echo "[build] package.json mudou desde último sync — sincronizando node_modules..."
  rsync -a --delete $MAIN/node_modules/ $STANDBY_DIR/node_modules/
  echo "$MAIN_PKG_HASH" > $STANDBY_DIR/.node_modules.hash
else
  echo "[build] node_modules sem alterações desde último sync, pulando."
fi

# ── Salva chunks antigos ANTES do build (para restaurar depois) ──────────────
OLD_CHUNKS_TMP=/tmp/lumeon-old-chunks-$$
if [ -d "$ACTIVE_DIR/.next/static" ]; then
  echo "[build] Salvando chunks antigos do ativo..."
  mkdir -p $OLD_CHUNKS_TMP
  cp -r $ACTIVE_DIR/.next/static/. $OLD_CHUNKS_TMP/ 2>/dev/null || true
fi

# ── Regenera Prisma client (schema pode ter mudado sem package.json mudar) ───
echo "[build] Regenerando Prisma client em $STANDBY_DIR..."
cd $STANDBY_DIR
npx prisma generate

# ── Build no standby (servidor ativo continua no ar) ─────────────────────────
echo "[build] Rodando next build (webpack) em $STANDBY_DIR..."
echo "[build] Servidor ativo continua na porta $ACTIVE_PORT durante o build."
cd $STANDBY_DIR
NODE_OPTIONS='--max-old-space-size=8192' nice -n 15 npx next build --webpack

# ── Restaura chunks antigos DEPOIS do build (compatibilidade de cache) ────────
if [ -d "$OLD_CHUNKS_TMP" ]; then
  echo "[build] Restaurando chunks antigos para compatibilidade de cache..."
  cp -rn $OLD_CHUNKS_TMP/chunks/. $STANDBY_DIR/.next/static/chunks/ 2>/dev/null || true
  for dir in $OLD_CHUNKS_TMP/*/; do
    dirname=$(basename "$dir")
    if [ "$dirname" != "chunks" ] && [ "$dirname" != "media" ]; then
      mkdir -p "$STANDBY_DIR/.next/static/$dirname"
      cp -rn "$dir". "$STANDBY_DIR/.next/static/$dirname/" 2>/dev/null || true
    fi
  done
  rm -rf $OLD_CHUNKS_TMP
fi

# ── Preserva a sessão do WhatsApp entre os slots ─────────────────────────────
# whatsapp-session/ e whatsapp-pool/ vivem POR-SLOT e ficam de fora do rsync de
# código (excludes acima). Sem isto, o slot promovido subiria com a sessão vazia
# e o WhatsApp cairia a cada deploy. Carregamos a sessão viva do slot ATIVO para
# o STANDBY, para o WhatsApp continuar conectado após a troca.
#
# NOTA (dupla-conexão): não há trava de instância única ativa entre processos —
# src/lib/whatsapp-leader.ts existe mas NÃO está wired. Enquanto ATIVO e STANDBY
# rodam em paralelo na troca, ambos com sessão válida tentam conectar o MESMO
# número → o handler reconecta em 'connectionReplaced' (ping-pong, risco de ban).
# Correção durável recomendada: wire do leader-lock + não reconectar em 440.
for wa_dir in whatsapp-session whatsapp-pool; do
  if [ -d "$ACTIVE_DIR/$wa_dir" ]; then
    echo "[build] Preservando $wa_dir: $ACTIVE_DIR -> $STANDBY_DIR"
    rsync -a --delete "$ACTIVE_DIR/$wa_dir/" "$STANDBY_DIR/$wa_dir/"
  fi
done

# ── Sobe novo servidor no standby (via pm2) ──────────────────────────────────
# Antes isto era `nohup npm start`, o que criava um processo que o pm2 não
# conhecia — enquanto o pm2 mantinha OUTRO processo com autorestart e cwd fixo.
# Resultado: 9.959 restarts, 113 mil EADDRINUSE no log, e o risco silencioso de
# o pm2 ressuscitar o slot ANTIGO numa porta que o nginx considera nova.
#
# Agora cada slot é um app pm2 com o nome do seu diretório (lumeon-a/lumeon-b).
# delete+start (em vez de restart) é proposital: `pm2 restart` NÃO troca o cwd,
# e o cwd é justamente o que precisa mudar a cada deploy.
echo "[build] Subindo $STANDBY_APP (porta $STANDBY_PORT) via pm2..."
$PM2 delete "$STANDBY_APP" > /dev/null 2>&1 || true
fuser -k ${STANDBY_PORT}/tcp 2>/dev/null || true
sleep 2
# --time carimba hora em cada linha: os logs atuais não têm timestamp, o que
# torna impossível saber se um erro é de hoje ou de março.
# Logs passam a ficar em /root/.pm2/logs/<slot>-out.log e -error.log.
$PM2 start npm --name "$STANDBY_APP" --cwd "$STANDBY_DIR" --time \
  -- start -- -p $STANDBY_PORT

# ── Aguarda o standby estar pronto ───────────────────────────────────────────
echo "[build] Aguardando porta $STANDBY_PORT..."
for i in $(seq 1 60); do
  if curl -sf http://localhost:$STANDBY_PORT/ > /dev/null 2>&1; then
    echo "[build] Porta $STANDBY_PORT pronta! (${i}s)"
    break
  fi
  if [ $i -eq 60 ]; then
    echo "[build] ERRO: porta $STANDBY_PORT não subiu em 60s. Abortando."
    fuser -k ${STANDBY_PORT}/tcp 2>/dev/null || true
    exit 1
  fi
  sleep 1
done

# ── Troca nginx para o standby (instantâneo) ─────────────────────────────────
echo "[build] Trocando nginx para porta $STANDBY_PORT..."
if [ "$STANDBY_PORT" = "3001" ]; then
  sudo sed -i \
    -e "s|server 127.0.0.1:3000 max_fails=3 fail_timeout=30s;|server 127.0.0.1:3000 max_fails=3 fail_timeout=30s backup;|" \
    -e "s|server 127.0.0.1:3001 max_fails=3 fail_timeout=30s backup;|server 127.0.0.1:3001 max_fails=3 fail_timeout=30s;|" \
    /etc/nginx/sites-enabled/lumeonapp.com
else
  sudo sed -i \
    -e "s|server 127.0.0.1:3001 max_fails=3 fail_timeout=30s;|server 127.0.0.1:3001 max_fails=3 fail_timeout=30s backup;|" \
    -e "s|server 127.0.0.1:3000 max_fails=3 fail_timeout=30s backup;|server 127.0.0.1:3000 max_fails=3 fail_timeout=30s;|" \
    /etc/nginx/sites-enabled/lumeonapp.com
fi
sudo sed -i "s|alias /home/ubuntu/lumeon-[ab]/.next/static/;|alias $STANDBY_DIR/.next/static/;|" /etc/nginx/sites-enabled/lumeonapp.com
sudo nginx -s reload
echo "[build] Nginx trocado para porta $STANDBY_PORT (static: $STANDBY_DIR)"

# ── Para servidor antigo ──────────────────────────────────────────────────────
# `delete`, e não `stop`: um app parado continua na lista do pm2 e volta no
# `pm2 resurrect` de um reboot — subindo o slot velho na porta errada.
echo "[build] Parando $ACTIVE_APP (porta $ACTIVE_PORT)..."
$PM2 delete "$ACTIVE_APP" > /dev/null 2>&1 || true
# Legado: antes da migração para dois apps existia um único app chamado
# "lumeon" com cwd fixo. Removido na primeira execução deste script; depois
# disso o comando é inofensivo.
$PM2 delete "lumeon" > /dev/null 2>&1 || true
fuser -k ${ACTIVE_PORT}/tcp 2>/dev/null || true

# Persiste a lista para sobreviver a reboot (pm2 resurrect).
$PM2 save > /dev/null 2>&1 || echo "[build] AVISO: pm2 save falhou."

# ── Salva porta ativa ─────────────────────────────────────────────────────────
echo "$STANDBY_PORT" > $MAIN/.active-port

echo "[build] Concluído. App rodando na porta $STANDBY_PORT ($STANDBY_APP). LP12 nunca saiu do ar."
