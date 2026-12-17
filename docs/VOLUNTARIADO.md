# Voluntariado · Entorno de prueba

Base main 394447e, production 523145e. El portal carecía de receptor, cuentas, base y política publicada. La diferencia entre los árboles públicos son seis documentos internos. Ningún secreto de repositorio apareció en la consulta de nombres. Los MX apuntan a Hostinger. Los correos visibles de contacto, prensa y cooperación no acreditan disponibilidad, permisos de envío ni destinatario.

## Configuración privada

En un entorno aislado con HTTPS, PHP 8.2+, PDO SQLite, sesiones y mail habilitados, definir NVC_PRIVATE (ruta absoluta exclusiva fuera de cualquier directorio publicado, permisos 0700), NVC_FROM (remitente autorizado), NVC_TO (destino confirmado), NVC_POLICY_SHA256 (hash SHA-256 del HTML aprobado en politica-datos.html). No incluir datos privados ni secretos en Git. Conservar la política y autorización versionadas fuera del sitio. La base voluntariado.sqlite y sesiones se crean en NVC_PRIVATE. Asegurar persistencia entre despliegues. Configurar eliminación de sesiones caducadas y restricciones de acceso al servidor.

La confirmación de contacto acredita escritura en SQLite. mail solo informa aceptación del transporte. Verificar entrega, remitente, SPF/DKIM, rebotes y capacidad del plan antes de habilitar. Las filas contacts.notified=0 necesitan atención manual. El acceso y la recuperación son por código de uso único, sin contraseñas. El portal privado se genera en Participa tras autenticación. Los datos solo viajan por POST con no-store. No se modificó el service worker.

## Pruebas reproducibles

En Windows con PHP_BIN apuntando a php.exe y Playwright disponible ejecutar node tests/portal.cjs desde la raíz. Usa Chrome, carpeta temporal, SMTP de loopback, direcciones .invalid y política ficticia. No ejecutar con un servidor de correo externo. La promoción administrativa existe solo en la base temporal de prueba. No promover cuentas reales sin validar identidad y territorio. El ámbito sigue país/departamento/municipio/localidad, segmentos rawurlencode, por ejemplo Colombia/76/76834.

## Pendientes de producción

- Confirmar infraestructura y buzones, validar política, definir tratamiento de menores, plazos y atención de solicitudes, probar entrega en alojamiento privado. Revisar concurrencia de SQLite, recuperación y límites con tráfico esperado.
- Completar administración de roles con auditoría, gestión de solicitudes y borrado efectivo, notificaciones y reintentos, equipos territoriales persistentes y métricas con umbrales de privacidad. Validar permisos de los siete roles y separación de administración por programa.
- La formación se registra como jornada. El certificado es un folio en el panel. Faltan cursos con contenidos, certificado exportable, validación de identidad gráfica de Somos 42 y pruebas físicas en iPhone y Android. La página privada usa estilos existentes.
- Revisar actualizaciones DIVIPOLA desde [DANE](https://www.datos.gov.co/d/gdxc-w37w). El conjunto descargado tiene 1122 registros, 33 divisiones y 42 municipios del Valle. Exterior admite texto libre.
- La consulta de HTML público de partidorepublicano.co mostró búsqueda etiquetada, formularios, canonical y Open Graph. No se accedió a cuentas, expedientes ni código privado. No se confirmaron seguimiento ni organización internos. No reutilizar contenido ni datos políticos.
- No publicar este borrador. Al aprobar, trasladar solo archivos públicos desde portal a una rama basada en production. Nunca copiar docs, tests, sesiones o base.
