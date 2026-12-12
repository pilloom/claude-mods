#!/usr/bin/env bash
# Hace que el motor escriba .claude-plugin/types/ de un mod, sin login. Es para
# el CI, en Linux: el `script` de macOS lleva otros argumentos.
#
#   bash scripts/generar-tipos.sh plugins/<nombre>
#
# El motor solo los escribe al cargar el mod en una sesión interactiva: ni
# `plugin validate`, ni `plugin test`, ni `-p`, ni `--init-only` lo hacen. Así
# que se abre una en un terminal simulado, se espera a los ficheros y se cierra.
set -euo pipefail

mod=$(cd "${1:?uso: generar-tipos.sh plugins/<nombre>}" && pwd)
raiz=$(pwd)
tipos=$mod/.claude-plugin/types
tope=60

# Un HOME de usar y tirar: aquí se da por aceptada la confianza en la carpeta, y
# eso no debe acabar en el ~/.claude.json de nadie.
casa=$(mktemp -d)
sesion=
limpiar() {
  if [ -n "$sesion" ]; then
    kill "$sesion" 2>/dev/null || true
    wait "$sesion" 2>/dev/null || true
  fi
  rm -rf "$casa" 2>/dev/null || true
}
trap limpiar EXIT

# La clave es falsa y la API apunta a un puerto local cerrado: la sesión solo
# tiene que arrancar, no hablar con nadie.
clave=sk-falsa-000000000000000000000
CLAVE=$clave RAIZ=$raiz node -e '
  const { CLAVE, RAIZ } = process.env
  console.log(JSON.stringify({
    hasCompletedOnboarding: true,
    theme: "dark",
    customApiKeyResponses: { approved: [CLAVE.slice(-20)], rejected: [] },
    projects: { [RAIZ]: { hasTrustDialogAccepted: true, allowedTools: [] } },
  }))
' > "$casa/.claude.json"

completos() {
  local f
  for f in tsconfig.json claude-code/index.d.ts claude-code-tools/index.d.ts claude-code-mcp/index.d.ts; do
    [ -s "$tipos/$f" ] || return 1
  done
}

# Los de una carga anterior harían pasar por buena una sesión que no arrancó.
rm -rf "$tipos"

# La entrada es una tubería que nadie cierra: con un fin de fichero, la sesión
# se iría antes de escribir nada.
mkfifo "$casa/entrada"
exec 3<>"$casa/entrada"
env -i HOME="$casa" PATH="$PATH" TERM=xterm-256color SHELL=/bin/bash MOD="$mod" DEPURACION="$casa/depuracion.log" \
  ANTHROPIC_API_KEY="$clave" ANTHROPIC_BASE_URL=http://127.0.0.1:9 \
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 DISABLE_AUTOUPDATER=1 \
  script -qec 'stty cols 140 rows 45; exec claude --debug-file "$DEPURACION" --plugin-dir "$MOD"' "$casa/pantalla.log" \
  <&3 >/dev/null 2>&1 &
sesion=$!

for ((i = 0; i < tope; i++)); do
  if completos; then
    sleep 1 # por si el último fichero está a medio escribir
    echo "Tipos generados en $tipos"
    exit 0
  fi
  kill -0 "$sesion" 2>/dev/null || break
  sleep 1
done

echo "::error::No se generaron los tipos de $(basename "$mod"): no es un error de tipos, es que la sesión interactiva no llegó a escribirlos."
echo "--- depuración"
tail -n 40 "$casa/depuracion.log" 2>/dev/null || true
echo "--- pantalla"
tail -c 3000 "$casa/pantalla.log" 2>/dev/null | tr -d '\000-\010\013-\037' || true
exit 1
