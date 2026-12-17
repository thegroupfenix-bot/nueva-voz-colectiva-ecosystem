#!/usr/bin/env bash
# Ejecutar por SSH desde nvc-private, nunca dentro del sitio web.
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")"
[[ "$(pwd -P)" == "$HOME/domains/corporacionnuevavozcolectiva.org/nvc-private" ]] || exit 1
php comprobar.php
[[ -d ensayo && ! -L ensayo && -f ensayo/solicitudes.php && ! -L ensayo/solicitudes.php ]] || exit 1
tmp=$(mktemp -d "$PWD/prueba.XXXXXXXX")
chmod 700 "$tmp"
trap 'echo "Ensayo terminado. Base aislada en $tmp"' EXIT
ln -s "$PWD/vendor" "$tmp/vendor"
export NVC_TEST_SECRET="$PWD/smtp.secret"
export NVC_TEST_AUTH="$(php -r 'echo bin2hex(random_bytes(24));')"
router="$PWD/router.php"
mkdir "$tmp/web"
cp -R ensayo/. "$tmp/web/"
cd "$tmp/web"
[[ -f politica-datos.html && -s politica-datos.html ]] || { echo 'Falta el documento de prueba.'; exit 1; }
export NVC_PRIVATE="$tmp"
export NVC_POLICY_SHA256="$(sha256sum politica-datos.html | cut -d ' ' -f1)"
export NVC_TO='info@corporacionnuevavozcolectiva.org'
echo 'Solo para pruebas con cuentas autorizadas. Detener con Ctrl+C.'
php -r 'echo "Acceso temporal local. Usuario ensayo, clave ",getenv("NVC_TEST_AUTH"),PHP_EOL;'
php -S 127.0.0.1:18764 -t . "$router"
