# Reglas epistemicas (`G0` a `G4`)

En `raices`, el campo `verified` no existe. El CLI calcula el grado de cada arista `hijo -> padre`:

| Grado | Que demuestra |
| :---: | :--- |
| **G0** | Hipotesis, pista o arbol colaborativo sin fuentes propias (aporta 0 grupos de independencia). |
| **G1** | Testimonio oral identificado (familiar vivo, entrevista), o indice/aviso oficial que solo infiere filiacion de forma indirecta (`--states indirecta`). Valioso, pero no sustituye una partida directa. |
| **G2** | Indice registral o aviso oficial (`El Peruano`, Boletin Oficial, indice de FamilySearch) con declaracion directa (`--states directa`) sin lectura visual del acta original, o imagen escaneada incompleta/indirecta. |
| **G3** | Imagen original escaneada y leida visualmente (`--kind imagen` con `--file` verificada por magic bytes + SHA-256 + `--folio` + `--quote` literal) que declara la filiacion de forma directa. |
| **G4** | `G3` + al menos **2 `independence_group` distintos** + **lectura ciega cross-family** con veredicto `agrees` + **control de homonimos/rivales `ok`** + **0 conflictos abiertos** (incluyendo tensiones de edad: progenitor `<15` anos, padre `>=55`, madre `>=45` o longevidad `>100` anos). |

## Grupo de independencia (`independence_group`)
Se define por **informante + acto de origen**, nunca por URL ni por sitio web:
- Un indice de FamilySearch y el escaneo del mismo folio son **un solo grupo** (no dos).
- Dos copias de la misma partida emitidas para dos tramites son **un solo grupo** (aunque conviene leer ambas porque a veces omiten un dato distinto).
- Un bautismo (declarado por el padre/padrino en 1905) y un matrimonio posterior (declarado por los novios/testigos en 1930) son **dos grupos independientes**.
- Una sucesion intestada declarada por herederos suele basarse en partidas presentadas por ellos: verifica que documento original la sustenta antes de contarla como segundo grupo.

## Regla del control positivo (`--control`)
Antes de registrar `"none"` / `"not found"` en `raices log search`, busca un nombre que **sepas** que existe en esa misma fuente. Si el control tampoco aparece, la fuente no es buscable o el indice esta roto: registra `--result "not_searchable"`.

## Lectura ciega (`verify blind` + `verify record`)
1. Corre `raices verify blind --source S-001 --out /tmp/blind-set` (limpia EXIF/XMP/IPTC y renombra a `01.jpg`).
2. Envia `/tmp/blind-set` a un modelo de **otra familia** (ej. si redactaste con Google Gemini, lee a ciegas con Anthropic Claude u OpenAI GPT) sin darle apellidos esperados ni notas.
3. Si las lecturas discrepan, registra `--verdict disagrees` (abre conflicto automatico) y resuelve ampliando la imagen o pidiendo revision humana, nunca votando.
