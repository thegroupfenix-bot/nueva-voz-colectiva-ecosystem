#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")"
[[ -t 0 && "$PWD" == "$HOME/domains/corporacionnuevavozcolectiva.org/nvc-private" && ! -L . && "$(pwd -P)" == "$PWD" ]] || exit 1
chmod 700 .
tmp=$(mktemp .smtp.XXXXXXXX)
trap 'rm -f -- "$tmp"; unset password confirm' EXIT
read -r -s -p 'Clave de noreply (no se muestra): ' password
echo
read -r -s -p 'Repite la clave: ' confirm
echo
[[ -n "$password" && "$password" == "$confirm" ]] || { echo 'No coinciden. Sin cambios.'; exit 1; }
printf '%s' "$password" > "$tmp"
chmod 600 "$tmp"
mv -fT -- "$tmp" smtp.secret
echo 'Secreto guardado. Ejecuta php comprobar.php.'
