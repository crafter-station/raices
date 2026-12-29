---
name: peru
description: "Guia probada de archivos del Peru (siglos XVI-XXI): El Peruano como puente del siglo XX, estado de FamilySearch, deriva de parroquias matrices, AGN, AAL y plantillas de solicitud."
allowed-tools: Bash(raices:*), Bash(npx @crafter/raices:*)
---

# Guia de archivos: Peru (`PROBADO`)

Revisado: 2026-12-28. Basado en investigacion de campo sobre registros peruanos (siglos XVI-XXI).

## 1. El puente del siglo XX (1940-hoy): Diarios Oficiales primero
En Peru no existe API publica abierta de RENIEC (Ley 29733). Para conectar Generacion 2 -> Generacion 3/4 sin salir de casa:
- **Diario Oficial El Peruano** (`https://busquedas.elperuano.pe/`): buscar en **Boletin Oficial** por pares de apellidos entrecomillados (`"APELLIDO1 APELLIDO2"`).
  - **Filtros criticos del buscador:** limpiar siempre la fecha del dia que viene precargada (`Limpiar filtros`) y seleccionar **Tipo de publicacion: Boletin Oficial** + **Presentacion: Individual** (`ci=only&tipoPublicacion=BO`). Con `Cuadernillos` (valor por defecto), una busqueda de dos palabras sueltas cruza edictos distintos dentro del mismo PDF diario de 40+ paginas.
  - **Orden peruano y segundos nombres (regla de busqueda):** casi todo padron oficial (`El Peruano`, `gob.pe`, `RNP/OECE`, `UGEL`) ordena como `PATERNO MATERNO, NOMBRES` y muchos peruanos llevan segundo nombre (`Maria Antonia`, `Juan Calixto`, `Ruben Dario`). Ademas de `"APELLIDO1 APELLIDO2"`, corre siempre consultas **sin comillas pegadas** entre nombre y apellido (`Calixto Cortez Tarma`, `ORDOÑEZ RUBEN TARMA`) para no perder registros oficiales.
  - **Sucesiones intestadas:** suelen listar causante, fecha exacta de defuncion, solicitante (hijo/conyuge), notaria y distrito (con lo que luego se pide el titulo archivado en **SUNARP**).
  - **Rectificaciones administrativas RENIEC:** confirman grafias exactas, conyuges e hijos en oficinas registrales distritales.
  - **Confirmacion de grafia legal (Gen 1-2):** cuando haya duda oral sobre un nombre de pila (ej. `Nemesio` vs `Nelson`), contrasta contra registros publicos no sensibles como el **RNP/OECE** (`datosperu.org`), resoluciones en **`gob.pe`** y repositorios de tesis (**RENATI / ALICIA / Cybertesis**), citando solo el dato genealogico sin copiar DNIs ni domicilios.
- **Privacidad obligatoria:** que un edicto sea publico no autoriza guardar ni publicar DNIs, direcciones ni datos de herederos vivos. `raices source add --kind aviso_oficial` redacta DNIs automaticamente, pero verifica siempre antes de compartir.

## 2. FamilySearch en Peru: indices vs imagenes
- Existen ~12.9M de registros indexados (parroquiales desde 1556 y registro civil historico).
- **Sesion obligatoria para colecciones peruanas:** sin login gratuito, FamilySearch oculta las colecciones de Peru (devuelve `0` resultados o solo censos de EE. UU.). Las fichas publicas de `ancestors.familysearch.org/es/<PID>` si son legibles sin login y sirven para confirmar que una provincia tiene actas indexadas (ej. *Peru, Junin, registro civil, 1881-2005*), siempre como pista `G0`.
- **Cobertura parcial en espejos (Ancestry):** Ancestry espeja *Lima Civil (1874-1996)*, *Catolicos (1603-1992)* y *Cementerios (1912-2013)*, pero no incluye todos los registros civiles departamentales de la sierra (ej. Junin), que solo se consultan en FamilySearch con sesion iniciada.
- **Restriccion de imagenes (abril 2025) y excepciones utiles:** gran parte de los nacimientos y matrimonios civiles peruanos post-1903 devuelven `HTTP 451` online (requieren Centro FamilySearch), pero muchas **defunciones civiles pre-1950** siguen abiertas en indice con padres (`G2`), y existen **tomos parroquiales mal catalogados** en `1877097` con imagenes abiertas (`G3`, ej. Santa Ana de Tarma bajo `Llata, Huanuco` y `Huanuco, Huanuco`). Verifica siempre el titulo del rollo abriendo `VER EL DOCUMENTO ORIGINAL` aunque la imagen este restringida, y **nunca marques un indice como `G3` sin ver el acta**.
- **Alternancia de genero en apellidos andinos:** en registros civiles y parroquiales de la sierra central/sur (ej. Junin), pares como `Bartola`/`Bartolo` alternan dentro de una **misma hermandad** (hermanos carnales inscritos uno como `Bartola` y otro como `Bartolo`). Registra siempre ambas formas en `--variant` y buscalas en paralelo.
- **Edades declaradas en defunciones rurales:** es comun que un declarante exagere la edad de adultos mayores (`100-105` anos en defunciones civiles de 1920-1940). Conserva `--birth-approx` y valida el ano real contra el matrimonio o nacimientos de hijos antes de descartar o fusionar homonimos.
- **Regla anti-OCR colonial:** los indices OCR de manuscritos peruanos anteriores a 1850 producen falsos positivos frecuentes en apellidos cortos (por confusion de `u`/`g`/`s` en letra procesal/bastardilla). Revisa siempre la tinta original.

## 3. Deriva jurisdiccional parroquial y limites digitales duros
- **Parroquias matrices y anexos:** muchos distritos rurales creados en el siglo XX eran anexos o viceparroquias en el siglo XIX. Si un pueblo no figura en el catalogo, identifica la **parroquia matriz historica** o la parroquia vecina a la que tributaba libros antes de su creacion distrital.
- **Provincias sin libros parroquiales digitalizados:** corre `raices catalog check --country PE --place "<provincia>"` antes de buscar. Cuando el catalogo marca `not_digitized`, pasa directo a:
  1. Prensa y guias del siglo XIX en **BNP Digital** (`bibliotecadigital.bnp.gob.pe`) y **Archive.org** (*Guias de Forasteros*, *Anales Universitarios*, monografias provinciales, Censo de 1876).
  2. **Archivo General de la Nacion (AGN):** *Matriculas de Castas / Contribuyentes* (serie `H-4`), protocolos notariales.
  3. **Archivos arzobispales y diocesanos:** Archivo Arzobispal de Lima (`atom.arzobispadodelima.org.pe`), Ayacucho, Arequipa, Cusco, Trujillo y prelaturas locales.
- **Registros civiles destruidos en los anos 80** (varias municipalidades de la sierra sur y centro): sustituir por copias en **SUNARP**, expedientes notariales, migracion hacia la costa y libros parroquiales.

## 4. Plantilla breve para solicitar busqueda a un archivo (borrador para el usuario)
Antes de pedir al usuario enviar un correo o pagar un tramite, completa esta frase: *"Si este documento dice X, sabremos Y."*

> Asunto: Consulta de partida historica - [Nombre y apellidos] ([Lugar], ca. [Anos])
>
> Estimados, solicito orientacion sobre requisitos y tasas para consultar una partida de [bautismo/matrimonio/defuncion] a nombre de [Nombre Completo], estimada entre [ano1] y [ano2] en la parroquia/distrito de [Lugar], hijo/a de [Padres si se conocen]. Agradecere indicar si conservan los libros de esos anos y los pasos para solicitar copia simple o certificada.
