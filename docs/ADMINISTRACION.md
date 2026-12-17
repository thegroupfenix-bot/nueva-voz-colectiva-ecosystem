# Operación de voluntariado · PR en pruebas

Este manual sustituye la configuración de correo inicial de VOLUNTARIADO.md. No lanzar el portal privado hasta completar las comprobaciones de alojamiento, datos y correo.

## Preparación del servidor

1. En un sitio de prueba separado confirmar HTTPS, PHP 8.2 o superior con PDO SQLite, OpenSSL, sesiones, salida TCP 465 y almacenamiento local duradero con bloqueo de archivos. Comprobar la raíz real del dominio. Crear un directorio privado fuera de todos los directorios servidos, restringido al usuario de PHP (0700). Configurar NVC_PRIVATE con su ruta absoluta. Nunca exponerlo mediante alias o enlaces simbólicos.
2. Instalar allí las dependencias con composer.json y composer.lock de la raíz mediante composer install --no-dev --no-plugins --no-scripts. Mantener vendor, SQLite y sesiones fuera de public_html. No desplegar la raíz de main.
3. En el directorio privado crear smtp.secret con permisos 0600 y escribir directamente en el servidor la contraseña del remitente noreply. No pegarla en chat, Git, variables del navegador ni comandos con historial. SMTP usa autenticación y TLS implícito en smtp.hostinger.com puerto 465. Configurar NVC_TO con el buzón institucional confirmado para formularios. La vinculación avisa a voluntarios. El buzón de dirección no recibe copias por defecto.
4. Completar y aprobar el texto de política, archivar una copia de cada versión, desplegar el HTML aprobado como politica-datos.html y configurar NVC_POLICY_SHA256 con el SHA-256 exacto de ese archivo. Las decisiones y registros se fechan en UTC. La activación requiere todos los parámetros anteriores. No usar archivos de prueba como política.
5. Probar con cuentas autorizadas y datos sintéticos. Verificar recepción y Authentication-Results en Gmail, Outlook y el buzón corporativo. El estado aceptado acredita respuesta SMTP, no entrega final. Para un rebote confirmado buscar la referencia del Message-ID en Correo, registrarla y verificar la supresión de futuros envíos. No bloquear destinatarios por errores transitorios.
6. Crear la primera cuenta verificando el correo y la identidad del responsable fuera del sistema. Un operador autorizado debe asignar el primer rol Superadministrador directamente en la base privada por ID verificado. No hay cuenta por defecto ni promoción automática. Registrar la operación. Restringir acceso a la consola y revisar rotación de secretos, retención y borrado antes del lanzamiento.

## Uso del panel

En Participa solicitar un código y utilizarlo en la misma sesión. El acceso sin contraseña también permite recuperar la cuenta. Caduca a los 10 minutos y admite cinco intentos. El perfil se comparte solo tras la autorización de cada programa. Las preferencias de promociones y encuestas son independientes. Las fotografías no se admiten en esta versión.

- Seleccionar programa, crear jornada y asignar categoría, fecha y ámbito. Vacío representa alcance general para administradores. Ejemplos territoriales Colombia/76 y Colombia/76/76834. La localidad se codifica como segmento URL. Los roles son centrales, comunes a ambos programas, y requieren adhesión al programa correspondiente. Limitar cargos a responsables autorizados para ambos.
- La coordinación puede validar horas de otros participantes desde el día de la actividad. La certificación requiere horas verificadas y está restringida al rol correspondiente. El certificado de texto incluye folio. Los reconocimientos se calculan mediante reglas sobre registros verificados.
- Crear una consulta indicando título, descripción, intervalo en hora colombiana y una pregunta por línea, separando alternativas con |. Los votos se acumulan por opción, con registro separado de participación para evitar duplicidad. No prometer anonimato absoluto. Se presentan resultados a gestores al cierre desde cinco respuestas. El CSV contiene índices y totales. No utilizar preguntas sensibles.
- Los retos se vinculan a una jornada del mismo ámbito y período. El avance acumula horas tras cinco participantes verificados. El muro requiere revisión por una persona autorizada distinta del autor. Rechazar datos personales y publicaciones inapropiadas. Los equipos pertenecen a la localidad.
- El superadministrador gestiona roles, estados de reclamos, devoluciones y auditoría. Marcar un trámite atendido no modifica ni borra datos. Verificar identidad y completar el trámite efectivo antes de cerrarlo. Gestionar plazos y respuesta por el canal de privacidad. El panel muestra hasta cien entradas recientes por listado de gestiones.
- No activar envíos masivos. El límite actual es 30 intentos por hora por dirección, incluyendo mensajes automáticos. No hay procesamiento automático de rebotes ni programador de campañas.

## Verificación local

Windows, Chrome, Playwright, Node con node:sqlite, PHP_BIN apuntando al PHP de prueba con vendor instalado al lado, y OpenSSL de Git para Windows. Ejecutar node tests/portal.cjs y node tests/agenda.cjs. El SMTP local usa un certificado efímero y destinatarios sintéticos. Los tests nunca requieren una clave corporativa.
