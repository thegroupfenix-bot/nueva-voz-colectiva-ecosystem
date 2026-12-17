# Preparación privada en Hostinger

En hPanel abre Sitios web → Administrar el dominio → Avanzado → Acceso SSH. Usa el comando que muestra el panel en tu terminal. No compartas credenciales ni capturas de contraseñas. Verifica que el dominio usa esa cuenta y que public_html es su raíz. Si la ruta difiere, no ejecutes el instalador.

```bash
cd "$HOME/domains/corporacionnuevavozcolectiva.org" || exit 1
test -d public_html || exit 1
umask 077
mkdir -m 700 nvc-private
cd nvc-private
pwd -P
```

Si ya existe revisa propietario y permisos, no borres nada. Usa SFTP para copiar a nvc-private únicamente composer.json y composer.lock de la raíz del repositorio y los archivos ops/clave.sh y ops/comprobar.php, estos últimos directamente dentro de nvc-private. Usa finales de línea LF en el script. No subas la carpeta a public_html. En la sesión SSH ejecuta una línea a la vez y detente si alguna falla.

```bash
cd "$HOME/domains/corporacionnuevavozcolectiva.org/nvc-private" || exit 1
umask 077
chmod 700 .
composer2 install --no-dev --no-scripts --no-plugins --prefer-dist
php comprobar.php --local
bash clave.sh
php comprobar.php
```

Escribe dos veces la contraseña del buzón noreply cuando lo solicite el script. No aparece en pantalla. El archivo smtp.secret es texto privado con permisos 0600, no cifrado. El segundo chequeo prueba TLS y autenticación sin enviar mensajes. No crea tablas en la base real. Solo comparte las líneas OK o FALLO. La CLI puede usar una configuración PHP distinta a la web.

## Habilitación posterior

Solo cuando esté aprobada y desplegada la política definitiva, revisar su contenido y calcular su hash desde el directorio privado con `sha256sum ../public_html/politica-datos.html`. Tras comprobar que coincide con el documento aprobado guardar los 64 caracteres hexadecimales en policy.sha256, permisos 0600. No generar el hash de un borrador. El receptor usa por defecto el directorio hermano nvc-private y ese archivo cuando no existen NVC_PRIVATE ni NVC_POLICY_SHA256.

Antes de abrir el registro, comprobar en un entorno HTTPS restringido con el mismo PHP web que la acción estado del receptor devuelve la versión aprobada y que las pruebas de registro y entrega son satisfactorias. Si open_basedir bloquea la ruta solicitar a Hostinger acceso restringido a esa carpeta. No mover secretos a la raíz pública. La configuración de correo no acredita entrega en buzones externos.

## Ensayo por túnel privado

Usar la rama codex/preparacion-hostinger. Copiar también ops/router.php y ops/prueba-privada.sh a nvc-private. Copiar portal/ como nvc-private/ensayo/ con participa.html directamente dentro de ensayo. Copiar ops/AVISO-ENSAYO.html como ensayo/politica-datos.html exclusivamente en ese directorio. No mover el ensayo al portal real.

Si Hostinger permite el reenvío local de puertos, iniciar desde el equipo propio la conexión SSH de hPanel añadiendo antes del usuario la opción -L 127.0.0.1:18764:127.0.0.1:18764. En la sesión remota entrar en nvc-private y ejecutar bash prueba-privada.sh. Tras la comprobación de SMTP se imprime una clave temporal de ensayo que no se debe compartir. Abrir http://127.0.0.1:18764/participa.html en Chrome en el equipo propio, usuario ensayo y esa clave temporal. El tráfico remoto pasa por SSH. Probar exclusivamente cuentas autorizadas. Hay envíos reales. Detener con Ctrl+C. La base del ensayo es independiente y queda en la ruta privada indicada. Retirarla conforme al procedimiento de conservación institucional.

Si no se permite el túnel, solicitar un entorno restringido del proveedor. No abrir puertos públicos. El ensayo no valida por sí mismo la configuración de PHP web, que debe comprobarse aparte.

## Tareas de voluntariado

Con PHP web ya validado y esquema.php instalado en public_html, colocar tareas.php en nvc-private, fuera de la web. Ejecutar php tareas.php --migrate desde ese directorio con el mismo usuario de PHP. Revisar permisos y propietario del archivo SQLite. Programar con rutas absolutas del intérprete verificado y del archivo privado cada 15 minutos con el argumento --run. No activar en un entorno de ensayo con destinatarios reales.

Desde Administración central habilitar explícitamente recordatorios, certificados o reconocimientos por programa. Los certificados se emiten solo para horas ya validadas. Los recordatorios se limitan al día anterior y requieren avisos habilitados. Los estados de encuestas y retos se calculan al consultar y responder, usando fecha colombiana. No dependen del cron para impedir votos fuera de plazo.

La cola de avisos programados limita los reintentos a tres. Revisar manualmente estados sending interrumpidos antes de reencolar para evitar duplicados. Los mensajes de acceso se envían inmediatamente, sin almacenar códigos recuperables en la cola. Las sesiones con más de 24 horas sin actualización se retiran del directorio privado dedicado. El acceso autenticado vence a los 30 minutos.
