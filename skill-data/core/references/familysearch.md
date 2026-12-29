# Playbook de `familysearch.org` (sin bloqueos ni alucinaciones)

`familysearch.org` es la fuente gratuita mas rica para genealogia en Peru y LATAM, pero bloquea cuentas facilmente si un agente abre varias pestanas en paralelo o hace scraping agresivo.

## 1. Sesion y ritmo (reglas duras)
- **Cuenta gratuita del usuario:** el humano inicia sesion en su propio navegador (o en una sesion controlada de `agent-browser` donde el usuario completa el login). Nunca pidas contrasenas ni extraigas cookies en scripts. Sin login activo, FamilySearch oculta la mayoria de colecciones de Peru y LATAM (el control positivo lo delata al instante).
- **1 pestana / 1 agente a la vez en `familysearch.org`:** antes de consultar, corre siempre (puedes separar cuotas por `--scope full-text` vs `--scope records` porque Full-Text limita aparte de Registros/Arbol):
  ```bash
  raices log pace --host familysearch.org --scope full-text --action check
  ```
- **Circuit-breaker inmediato:** si devuelve `403`, `429`, `503` (frecuente en Full-Text Search) o captcha, registra el paro en ese ambito y cambia de servicio o fuente (ej. Registros historicos `2114428`/`1877097` o diarios oficiales):
  ```bash
  raices log pace --host familysearch.org --scope full-text --action refused --why "HTTP 429"
  ```

## 2. Orden de busqueda de mayor retorno (5 pasos)

1. **Catalogo primero (`familysearch.org/search/catalog`):**
   - Busca por **Place** (y por la **parroquia matriz** historica si el distrito es moderno).
   - Confirma que libros parroquiales o civiles existen digitalizados y en que rango de anos antes de buscar nombres.
   - Si no hay libros digitalizados para ese lugar/epoca, registralo con `raices log search --result not_searchable` y ahorra millones de tokens.
2. **Full-Text Search IA (`familysearch.org/en/search/full-text`):**
   - La herramienta que mas destraba ramas atascadas: lee paginas manuscritas de libros que **no tienen indice de nombres** (notarias, protocolos, libros parroquiales sin indexar).
   - **Switch critico en Peru:** activa **`Incluir contenido de acceso limitado`** en `Búsqueda avanzada` (viene apagado por defecto y se reinicia al abrir URLs directas) y manten **`Vista de hechos` apagado** (encenderlo suele disparar `Haz tu búsqueda de nuevo` en registros peruanos).
   - **Filtrado quirurgico por microfilm:** usa `q.groupName=<DGS de 9 digitos>` para barrer un tomo exacto sin timeouts; espacia llamadas ~20-30s para evitar HTTP `429`/`503`.
   - Busca combinaciones exactas de apellido + pueblo/parroquia y revisa siempre la imagen original (el OCR manuscrito confunde letras).
3. **Registros Historicos indexados (`familysearch.org/search/record/results`):**
   - Prueba siempre **paterno + materno** y variantes foneticas (`--variant`, ej. `Valdivia` / `Baldivia`, `b/v`, `s/z/c`, `ll/y`, `i/y`).
   - **Trampa y uso correcto de `exact=on` en Peru (`collectionId=1877097`):** no pases `q.surname.exact=on` con dos apellidos juntos ni `q.anyPlace.exact=on` en parroquias multinivel (ej. `Palpa, Palpa, Palpa, Ica, Peru`): devuelve `0` falsos negativos. En cambio, para **un solo apellido andino poco frecuente** (`Puchuc`, `Puchoc`, `Limaylla`, `Chacpa`, `Bartolo`), `q.surname.exact=on` sin filtro estricto de lugar elimina miles de falsos positivos difusos (`Pocco`, `Churapa`) y saca directo los tomos correctos.
   - **Tomos parroquiales mal catalogados (`1877097`):** FamilySearch tiene libros parroquiales peruanos catalogados en otro departamento pero con **imagenes abiertas online (`G3`)** (ej. matrimonios 1925-1926 de Santa Ana de Tarma bajo `Llata, Huanuco` y bautismos 1922-1924+ de Tarma bajo `Huanuco, Huanuco`). Prueba siempre consultas por apellido raro sin filtro estricto de provincia.
   - **Bloqueos legales, defunciones abiertas y verificacion de rollo (`2114428` y civiles PE):** gran parte de los nacimientos y matrimonios civiles peruanos post-1903 devuelven `HTTP 451` online (solo consultables en un **Centro de FamilySearch**), pero muchas **defunciones pre-1950** (`QGD9-*`, `QGDS-*`) si muestran padres completos en el indice online (`G2`). Antes de aceptar una fecha de indice civil, abre `VER EL DOCUMENTO ORIGINAL`: aunque la imagen diga restringida, el encabezado del visor revela el **titulo y rango exacto del rollo** (confirma el distrito y delata anos mal indexados, ej. `1890` dentro de un rollo `1934-1935`). Los duplicados abiertos post-1970 censuran conyuges y testigos vivos con barras negras (`■■■■■`).
   - Usa ventanas de **±5 anos** en nacimiento/matrimonio; nunca descartes a un candidato solo por una diferencia de 2 a 4 anos.
   - Un indice sin imagen vista equivale como maximo a **`G2`** (`--kind indice --states directa`; con `--states indirecta` se topa en **`G1`**).
4. **Microfilms sin indexar (DGS / Explore Historical Images):**
   - Revisa primero si el libro trae **indice manuscrito al final o al principio del tomo**.
   - Si no trae indice, ubica el ano por busqueda binaria de folios y registra cada pagina revisada con `raices log read --register "DGS-..." --page "..." --text "..."` (aunque este vacia o no mencione a la familia).
   - Guarda la imagen local y registrala con `raices source add --kind imagen --file <ruta> --folio "<folio>" --quote "<cita literal>"` para subir a **`G3`**.
5. **Arbol Familiar colaborativo (`familysearch.org/tree` y `ancestors.familysearch.org`):**
   - Los perfiles y PIDs cargados por otros usuarios son siempre **`G0` (hipotesis / pista)**, incluso si traen fechas exactas.
   - Antes de aceptar un PID, verifica si tiene **fuentes reales adjuntas** que prueben ese vinculo exacto (`hijo -> padre`), no solo el nombre repetido.
   - Cuando la vista SPA `/tree/person/details/<PID>` tarde o se congele en esqueletos de carga, consulta `familysearch.org/es/search/tree/results?q.givenName=...&q.surname=...&q.anyPlace=...`, que muestra padres, conyuges e hijos en tabla en pocos segundos. Las fichas individuales en `ancestors.familysearch.org/es/<PID>` tambien sirven sin login para inspeccionar colecciones indexadas.

## 3. Control positivo obligatorio antes de declarar "no esta"
Nunca concluyas que un ancestro no figura en una coleccion de FamilySearch sin probar primero con un nombre que **si sabes que esta** en esa misma coleccion o parroquia:

```bash
raices log search \
  --place "Cajamarca" \
  --record "bautismos" \
  --years "1900-1910" \
  --read "indice completo FamilySearch (Valdivia OR Baldivia)" \
  --for "Esteban Valdivia" \
  --result none \
  --control "Esteban Salazar (F.14, hallado en la misma coleccion)" \
  --coverage "folios 1-120"
```

Si tampoco encuentras el nombre de control, tu busqueda o filtro esta roto, no el archivo.
