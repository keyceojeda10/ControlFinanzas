#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════
# scripts/deploy-externo.sh — Despliegue oficial con build local + swap atómico
#
# Por qué existe (#12):
#   Compilar Next.js 15 directamente en el VPS compite por RAM con MariaDB y
#   las dos instancias PM2 `cf` (puerto 3002). Compilar localmente y transferir
#   solo `.next/` reduce el tiempo de despliegue a ~20s con 0 presión de RAM
#   y rollback automático si `/login` no contesta 200 tras el reload.
#
# Uso:
#   bash scripts/deploy-externo.sh                # flujo completo seguro
#   CF_SKIP_BUILD=1 bash scripts/deploy-externo.sh # si `.next` ya está recién compilado
# ═══════════════════════════════════════════════════════════════════════════
set -euo pipefail

VPS_HOST="${CF_VPS_HOST:-root@69.62.87.141}"
VPS_DIR="${CF_VPS_DIR:-/home/control-finanzas}"
APP_URL="${CF_APP_URL:-https://app.control-finanzas.com}"

echo "===== DEPLOY EXTERNO · CONTROL FINANZAS ====="

# 1. Confirmar que estamos en la raíz del proyecto
if [ ! -f package.json ] || [ ! -f prisma/schema.prisma ]; then
  echo "ERROR: Ejecuta este script desde la raíz del repositorio." >&2
  exit 1
fi

# 2. Compilar en local (a menos que CF_SKIP_BUILD=1)
if [ "${CF_SKIP_BUILD:-0}" != "1" ]; then
  echo ">> [1/5] Compilando Next.js en local (npx next build)..."
  npx next build
else
  echo ">> [1/5] Usando build local existente (CF_SKIP_BUILD=1)"
  if [ ! -d .next ]; then
    echo "ERROR: No existe .next/. Quita CF_SKIP_BUILD=1." >&2
    exit 1
  fi
fi

# 3. Subir código al remoto main
echo ">> [2/5] Publicando commit a origin/main..."
git push origin HEAD:main

# 4. Transferir artefacto .next a staging en VPS
echo ">> [3/5] Transfiriendo .next/ al VPS (.next-staging)..."
rsync -az --delete --exclude='cache' .next/ "${VPS_HOST}:${VPS_DIR}/.next-staging/"

# 5. Swap atómico + reload PM2 + verificación con rollback automático
echo ">> [4/5] Swap atómico y recarga graceful en VPS..."
ssh "${VPS_HOST}" bash -s -- "${VPS_DIR}" "${APP_URL}" <<'REMOTE'
set -euo pipefail
VPS_DIR="$1"
APP_URL="$2"
cd "${VPS_DIR}"

git pull --ff-only origin main

# Verificar si hay cambios de esquema pendientes (solo lectura, no modifica BD)
SQL_PENDIENTE="$(npx prisma migrate diff \
  --from-config-datasource \
  --to-schema prisma/schema.prisma \
  --script 2>/dev/null || true)"
if [ -n "$SQL_PENDIENTE" ] && ! echo "$SQL_PENDIENTE" | grep -qi 'empty migration'; then
  echo "⚠ AVISO: Existen diferencias de esquema entre prisma/schema.prisma y MariaDB."
  echo "         Aplícalas manualmente antes de activar código que dependa de columnas nuevas."
fi

rm -rf .next-prev
if [ -d .next ]; then
  mv .next .next-prev
fi
mv .next-staging .next

pm2 reload cf --update-env
sleep 3

CODE_LOCAL="$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3002/login || echo "000")"
if [ "$CODE_LOCAL" != "200" ]; then
  echo "✖ ERROR: localhost:3002/login respondió ${CODE_LOCAL}. Ejecutando rollback a .next-prev..." >&2
  if [ -d .next-prev ]; then
    rm -rf .next-bad
    mv .next .next-bad
    mv .next-prev .next
    pm2 reload cf --update-env
  fi
  exit 1
fi

CODE_PUBLIC="$(curl -s -o /dev/null -w "%{http_code}" "${APP_URL}/login" || echo "000")"
DB_STATE="$(systemctl is-active mariadb || echo "inactive")"

echo ">> [5/5] Verificación post-despliegue:"
echo "   Commit VPS : $(git log -1 --oneline)"
echo "   MariaDB    : ${DB_STATE}"
echo "   Local 3002 : HTTP ${CODE_LOCAL}"
echo "   Público    : HTTP ${CODE_PUBLIC}"
pm2 jlist | node -e "
  const list = JSON.parse(require('fs').readFileSync(0, 'utf8'));
  const cf = list.filter(p => p.name === 'cf').map(p => ({ id: p.pm_id, status: p.pm2_env.status, restarts: p.pm2_env.restart_time }));
  console.log('   PM2 cf     :', JSON.stringify(cf));
  if (cf.length < 2 || cf.some(p => p.status !== 'online')) process.exit(1);
"
REMOTE

echo "===== DEPLOY EXTERNO COMPLETADO OK ====="
