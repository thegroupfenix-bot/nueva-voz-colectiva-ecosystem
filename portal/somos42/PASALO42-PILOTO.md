# PÁSALO 42. Piloto operativo

PÁSALO 42 es una iniciativa gratuita, incluyente y apartidista de la Corporación Social Nueva Voz Colectiva dentro de SOMOS 42. Lema: «Haz el bien. Pásalo.» Mensaje central: «Un valluno ayuda a otro. El Valle entero cambia.»

## Flujo

1. La persona adulta ofrece ayuda, solicita apoyo o comunica un gesto ya realizado en `/somos42/pasalo42.html`. El formulario no acepta teléfonos, direcciones, documentos, enlaces ni archivos en el relato. Nadie debe enviar información de menores o terceros.
2. El caso se guarda en la base privada existente como `pendiente`. El equipo recibe aviso en el correo institucional configurado por `NVC_TO`. Si falla el aviso, el registro queda guardado y marcado como `notified=0`.
3. El equipo revisa identidad, pertinencia, consentimiento, necesidades y riesgo de fraude antes de coordinar contactos fuera de la página. Nunca publica el pedido, su relato ni sus contactos.
4. Desde la consola privada del servidor, `php pasalo42.php pendientes` permite revisar casos. Tras comprobar que el gesto ocurrió, `php pasalo42.php confirmar REF` genera un código P42 y aumenta la cifra pública. `php pasalo42.php rechazar REF` cierra un caso no válido. Una oferta sin realizar no se confirma. Una solicitud de ayuda tampoco cuenta como acción.
5. El código se comunica de forma privada a quien hizo el gesto. Su uso para enlazar el siguiente gesto es opcional. El público ve el total y cifras por territorio, nunca el código ni identidades.

## Lanzamiento

Publicación principal: «El bien empieza cerca. Una orientación, una hora de tu tiempo o un alimento pueden abrir una puerta para otra persona. PÁSALO 42 conecta gestos voluntarios en los 42 territorios. Haz el bien. Pásalo. #Pásalo42»

Video original de 20 segundos: una persona de Tuluá ayuda a organizar la hoja de vida de otra. Corte a una persona que ofrece una mentoría en Buenaventura. Cierre con manos que pasan un corazón luminoso, logo y enlace. Voz: «Alguien te dio una mano. Cuando puedas, pásala. Así comienza PÁSALO 42». Filmar situaciones propias con autorización de imagen. No representar casos reales sin permiso.

Reto voluntario: «Regala una hora de tu talento esta semana. Cuéntanos qué ofreciste. Si tu gesto se concreta, podremos sumarlo a la cadena con tu consentimiento». No condicionar apoyos a publicaciones, etiquetas ni retribuciones.

Testimonios: solicitar permiso separado, revocable y específico para imagen, voz, texto, canal y plazo. La persona que solicita ayuda puede participar sin aparecer en piezas públicas. No publicar datos de menores o personas vulnerables.

## Operación y expansión

El piloto recibe casos de los 42 territorios y muestra un mapa agregado. El equipo comienza la coordinación manual en territorios con voluntarios disponibles. Antes de ampliar el volumen, definir responsables, tiempos de revisión, protocolo de riesgo, trazabilidad de entrega y capacidad de respuesta. Revisar diariamente registros con `notified=0` y pendientes. Medir casos recibidos, validados, confirmados y rechazados sin divulgar datos personales.
