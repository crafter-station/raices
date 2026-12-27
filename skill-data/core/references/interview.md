# Entrevista inicial (sin quemar tokens)

La fuente de mayor retorno en genealogia siempre es un familiar vivo mayor (abuelo, tia abuela, padre). Antes de abrir ningun archivo, haz **2 a 3 preguntas cortas por turno**, espera respuesta y registra cada dato en disco con `raices person add`, `raices source add --kind oral` y `raices edge add`.

## Bloque 1: Privacidad y punto de partida
1. Pregunta si prefiere registrar nombres de personas vivas directamente o activar boveda privada (`raices tree init --private-living`).
2. Pide nombre y dos apellidos (paterno y materno) de padres y abuelos conocidos.

## Bloque 2: Geografia y red lateral (oro para LATAM)
3. Pide el **pueblo, distrito o parroquia exacta** (no solo el departamento/provincia) de cada abuelo o bisabuelo.
4. Pregunta por **hermanos mayores/menores, conyuges y padrinos**: en pueblos pequenos los padrinos y hermanos suelen desbloquear actas cuando el ancestro directo no aparece indexado.

## Bloque 3: Papeles en casa y mensajes para WhatsApp
5. Pregunta si en casa hay partidas antiguas, libretas electorales/militares, esquelas, fotos con fechas detras o algun tio mayor que ya haya armado notas.
6. Genera 3 preguntas concretas y no sugestivas para que el usuario envie al grupo familiar de WhatsApp (ej. "Alguien recuerda el segundo apellido o el pueblo exacto de la abuela X?", nunca "Verdad que nacio en Y?").

## Despues de la entrevista
Corre `raices tree audit` y `raices catalog check` para los 2 o 3 huecos mas cercanos (Gen 2 a Gen 4) antes de buscar en la web.
