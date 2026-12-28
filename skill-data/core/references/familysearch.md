# Playbook de `familysearch.org` (sin bloqueos ni alucinaciones)

`familysearch.org` es la fuente gratuita mas rica para genealogia en Peru y LATAM, pero bloquea cuentas facilmente si un agente abre varias pestanas en paralelo o hace scraping agresivo.

## 1. Sesion y ritmo (reglas duras)
- **Cuenta gratuita del usuario:** el humano inicia sesion en su propio navegador (o en una sesion controlada de `agent-browser` donde el usuario completa el login). Nunca pidas contrasenas ni extraigas cookies en scripts. Sin login activo, FamilySearch oculta la mayoria de colecciones de Peru y LATAM (el control positivo lo delata al instante).
- **1 pestana / 1 agente a la vez en `familysearch.org`:** antes de consultar, corre siempre:
  ```bash
  raices log pace --host familysearch.org --action check
  ```
- **Circuit-breaker inmediato:** si devuelve `403`, `429`, `503` (frecuente en Full-Text Search) o captcha, registra el paro global y cambia de fuente (ej. diarios oficiales):
  ```bash
  raices log pace --host familysearch.org --action refused --why "HTTP 503"
  ```

## 2. Orden de busqueda de mayor retorno (5 pasos)

1. **Catalogo primero (`familysearch.org/search/catalog`):**
   - Busca por **Place** (y por la **parroquia matriz** historica si el distrito es moderno).
   - Confirma que libros parroquiales o civiles existen digitalizados y en que rango de anos antes de buscar nombres.
   - Si no hay libros digitalizados para ese lugar/epoca, registralo con `raices log search --result not_searchable` y ahorra millones de tokens.
2. **Full-Text Search IA (`familysearch.org/en/search/full-text`):**
   - La herramienta que mas destraba ramas atascadas: lee paginas manuscritas de libros que **no tienen indice de nombres** (notarias, protocolos, libros parroquiales sin indexar).
   - Busca combinaciones exactas de apellido + pueblo/parroquia y revisa siempre la imagen original (el OCR manuscrito confunde letras).
3. **Registros Historicos indexados (`familysearch.org/search/record/results`):**
   - Prueba siempre **paterno + materno** y variantes foneticas (`--variant`, ej. `Valdivia` / `Baldivia`, `b/v`, `s/z/c`, `ll/y`, `i/y`).
   - Usa ventanas de **±5 anos** en nacimiento/matrimonio; nunca descartes a un candidato solo por una diferencia de 2 a 4 anos.
   - Un indice sin imagen vista equivale como maximo a **`G2`** (`--kind indice`).
4. **Microfilms sin indexar (DGS / Explore Historical Images):**
   - Revisa primero si el libro trae **indice manuscrito al final o al principio del tomo**.
   - Si no trae indice, ubica el ano por busqueda binaria de folios y registra cada pagina revisada con `raices log read --register "DGS-..." --page "..." --text "..."` (aunque este vacia o no mencione a la familia).
   - Guarda la imagen local y registrala con `raices source add --kind imagen --file <ruta> --folio "<folio>" --quote "<cita literal>"` para subir a **`G3`**.
5. **Arbol Familiar colaborativo (`familysearch.org/tree` y `ancestors.familysearch.org`):**
   - Los perfiles y PIDs cargados por otros usuarios son siempre **`G0` (hipotesis / pista)**, incluso si traen fechas exactas.
   - Antes de aceptar un PID, verifica si tiene **fuentes reales adjuntas** que prueben ese vinculo exacto (`hijo -> padre`), no solo el nombre repetido.
   - Las fichas individuales en `ancestors.familysearch.org/es/<PID>` se pueden leer sin login y son utiles para verificar que colecciones indexadas cubren una localidad (aunque el buscador en vivo sigue pidiendo sesion).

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
