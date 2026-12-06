#!/usr/bin/env bash
# Guarda como parche los cambios que hiciste a mano en archivos del código base.
# Uso: soul/make-patch.sh <nombre> <archivo> [archivo...]
# Ejemplo: soul/make-patch.sh 010-grupos-whatsapp src/providers/chat-sdk/whatsapp.ts
set -euo pipefail
cd "$(dirname "$0")/.."

if [ $# -lt 2 ]; then
  echo "Uso: soul/make-patch.sh <nombre> <archivo> [archivo...]" >&2
  exit 1
fi
name=$1
shift
case "$name" in
  *[!a-z0-9-]* | "") echo "El nombre solo puede tener minúsculas, números y guiones." >&2; exit 1 ;;
esac
for path in "$@"; do
  case "$path" in
    soul/*) echo "$path está en soul/: no necesita parche." >&2; exit 1 ;;
  esac
done

out="soul/patches/$name.patch"
mkdir -p soul/patches
git diff --full-index HEAD -- "$@" > "$out"
if [ ! -s "$out" ]; then
  rm -f "$out"
  echo "Esos archivos no tienen cambios respecto del último commit." >&2
  exit 1
fi
echo "Parche guardado en $out."
echo "Compruébalo con: git checkout HEAD -- $* && node soul/apply.mjs"
