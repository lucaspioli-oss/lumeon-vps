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
      cd $ACTIVE_DIR
      PORT=$ACTIVE_PORT nohup npm start > /tmp/lumeon-recovery.log 2>&1 &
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
  --exclude=whatsapp-session \
  --exclude=whatsapp-session-backup* \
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

# ── Sobe novo servidor no standby ────────────────────────────────────────────
echo "[build] Subindo novo servidor na porta $STANDBY_PORT..."
fuser -k ${STANDBY_PORT}/tcp 2>/dev/null || true
sleep 1
PORT=$STANDBY_PORT nohup npm start > /tmp/lumeon-standby.log 2>&1 &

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
echo "[build] Parando servidor antigo na porta $ACTIVE_PORT..."
fuser -k ${ACTIVE_PORT}/tcp 2>/dev/null || true

# ── Salva porta ativa ─────────────────────────────────────────────────────────
echo "$STANDBY_PORT" > $MAIN/.active-port

echo "[build] Concluído. App rodando na porta $STANDBY_PORT. LP12 nunca saiu do ar."
