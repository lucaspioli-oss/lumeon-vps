#!/bin/bash
# rollback.sh — restaura uma versão anterior salva por build.sh (snapshot de rollback).
#
# Uso:
#   sudo bash rollback.sh            # restaura o snapshot MAIS RECENTE (versão anterior)
#   sudo bash rollback.sh list       # lista snapshots disponíveis
#   sudo bash rollback.sh 20260618-143000   # restaura um snapshot específico (nome do dir)
#
# Reverte CÓDIGO/BUILD (código + .next + node_modules), reusando a infra blue/green:
# sobe no slot standby, faz health check, troca o nginx e só então derruba a versão
# com problema. O servidor no ar NÃO é tocado até o swap dar certo.
#
# ⚠️ NÃO reverte migrações de banco. As migrações do projeto são aditivas/
# backward-compatible, então a versão anterior roda sobre o schema atual sem quebrar.
set -e
export PATH=/root/.nvm/versions/node/v22.19.0/bin:$PATH

MAIN=/home/ubuntu/lumeon
STAGING_A=/home/ubuntu/lumeon-a   # porta 3000
STAGING_B=/home/ubuntu/lumeon-b   # porta 3001
SNAP_ROOT=/home/ubuntu/lumeon-backups

# ── Modo list ────────────────────────────────────────────────────────────────
if [ "$1" = "list" ] || [ "$1" = "--list" ]; then
  echo "Snapshots disponíveis em $SNAP_ROOT (mais recente primeiro):"
  if ! ls -1d "$SNAP_ROOT"/*/ >/dev/null 2>&1; then
    echo "  (nenhum — rode um build.sh para gerar o primeiro)"
    exit 0
  fi
  for d in $(ls -1dt "$SNAP_ROOT"/*/); do
    when=$(cat "$d/.snapshot-date" 2>/dev/null || stat -c '%y' "$d" | cut -d'.' -f1)
    port=$(cat "$d/.snapshot-port" 2>/dev/null || echo "?")
    size=$(du -sh "$d" 2>/dev/null | cut -f1)
    echo "  $(basename "$d")  | data: $when | porta orig: $port | tam: $size"
  done
  exit 0
fi

# ── Escolhe o snapshot a restaurar ───────────────────────────────────────────
if [ -n "$1" ]; then
  SNAP="$1"
  [ -d "$SNAP" ] || SNAP="$SNAP_ROOT/$1"
else
  SNAP=$(ls -1dt "$SNAP_ROOT"/*/ 2>/dev/null | head -1 || true)
fi
if [ -z "$SNAP" ] || [ ! -d "$SNAP" ]; then
  echo "[rollback] ERRO: snapshot não encontrado. Veja 'sudo bash rollback.sh list'."
  exit 1
fi
SNAP=${SNAP%/}
echo "[rollback] Restaurando snapshot: $SNAP"
[ -f "$SNAP/.snapshot-date" ] && echo "[rollback] Data do snapshot: $(cat "$SNAP/.snapshot-date")"

# ── Detecta active/standby ───────────────────────────────────────────────────
ACTIVE_PORT=$(cat $MAIN/.active-port 2>/dev/null || echo "3000")
if [ "$ACTIVE_PORT" = "3000" ]; then
  STANDBY_PORT=3001; ACTIVE_DIR=$STAGING_A; STANDBY_DIR=$STAGING_B
else
  STANDBY_PORT=3000; ACTIVE_DIR=$STAGING_B; STANDBY_DIR=$STAGING_A
fi
echo "[rollback] Ativo agora: porta $ACTIVE_PORT ($ACTIVE_DIR)"
echo "[rollback] Subindo a versão restaurada na porta $STANDBY_PORT ($STANDBY_DIR) — ativo intocado até o swap."

# ── Trap de segurança: se algo falhar, garante o ativo atual no ar ───────────
_ensure_active_up() {
  local ec=$?
  if [ $ec -ne 0 ]; then
    echo "[rollback] ERRO (exit $ec) — verificando ativo na porta $ACTIVE_PORT..."
    if ! curl -sf http://localhost:$ACTIVE_PORT/ >/dev/null 2>&1; then
      echo "[rollback] Ativo caiu! Reiniciando $ACTIVE_DIR na porta $ACTIVE_PORT..."
      cd $ACTIVE_DIR
      PORT=$ACTIVE_PORT nohup npm start >/tmp/lumeon-recovery.log 2>&1 &
      sleep 5
      if curl -sf http://localhost:$ACTIVE_PORT/ >/dev/null 2>&1; then
        echo "[rollback] Ativo recuperado."
      else
        echo "[rollback] CRÍTICO: não recuperou o ativo! Ver /tmp/lumeon-recovery.log"
      fi
    else
      echo "[rollback] Ativo OK na porta $ACTIVE_PORT (nada foi trocado)."
    fi
  fi
}
trap _ensure_active_up EXIT

# ── Restaura o snapshot no standby (preserva estado de runtime do slot) ───────
# Excluímos whatsapp-session/logs/.active-port para não sobrescrever runtime.
echo "[rollback] Copiando snapshot → $STANDBY_DIR..."
rsync -a --delete \
  --exclude=.git \
  --exclude=whatsapp-session \
  --exclude='whatsapp-session-backup*' \
  --exclude=logs \
  --exclude=audit-results \
  --exclude='.active-port' \
  "$SNAP/" "$STANDBY_DIR/"

# ── Sobe o servidor restaurado no standby ────────────────────────────────────
echo "[rollback] Subindo servidor na porta $STANDBY_PORT..."
fuser -k ${STANDBY_PORT}/tcp 2>/dev/null || true
sleep 1
cd $STANDBY_DIR
PORT=$STANDBY_PORT nohup npm start > /tmp/lumeon-rollback.log 2>&1 &

echo "[rollback] Aguardando porta $STANDBY_PORT..."
for i in $(seq 1 60); do
  if curl -sf http://localhost:$STANDBY_PORT/ >/dev/null 2>&1; then
    echo "[rollback] Porta $STANDBY_PORT pronta! (${i}s)"
    break
  fi
  if [ $i -eq 60 ]; then
    echo "[rollback] ERRO: porta $STANDBY_PORT não subiu em 60s (ver /tmp/lumeon-rollback.log). Abortando — ativo segue no ar."
    fuser -k ${STANDBY_PORT}/tcp 2>/dev/null || true
    exit 1
  fi
  sleep 1
done

# ── Troca nginx para o standby (instantâneo) ─────────────────────────────────
echo "[rollback] Trocando nginx para porta $STANDBY_PORT..."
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
echo "[rollback] Nginx apontando para porta $STANDBY_PORT (static: $STANDBY_DIR)"

# ── Para o servidor antigo (a versão que estava com problema) ────────────────
echo "[rollback] Parando porta $ACTIVE_PORT (versão revertida)..."
fuser -k ${ACTIVE_PORT}/tcp 2>/dev/null || true

# ── Atualiza porta ativa ─────────────────────────────────────────────────────
echo "$STANDBY_PORT" > $MAIN/.active-port

echo "[rollback] Concluído. App rodando na versão restaurada (porta $STANDBY_PORT)."
echo "[rollback] Snapshot usado: $SNAP"
