---
name: peru
description: "Guia probada de archivos del Peru (siglos XVI-XXI): El Peruano como puente del siglo XX, estado de FamilySearch, deriva de parroquias matrices, AGN, AAL y plantillas de solicitud."
allowed-tools: Bash(raices:*), Bash(npx @crafter/raices:*)
---

# Guia de archivos: Peru (`PROBADO`)

Revisado: 2026-12-27. Basado en investigacion de campo sobre registros peruanos (siglos XVI-XXI).

## 1. El puente del siglo XX (1940-hoy): Diarios Oficiales primero
En Peru no existe API publica abierta de RENIEC (Ley 29733). Para conectar Generacion 2 -> Generacion 3/4 sin salir de casa:
- **Diario Oficial El Peruano** (`https://busquedas.elperuano.pe/`): buscar en **Boletin Oficial** por pares de apellidos entrecomillados (`"APELLIDO1 APELLIDO2"`).
  - **Filtros criticos del buscador:** limpiar siempre la fecha del dia que viene precargada (`Limpiar filtros`) y seleccionar **Tipo de publicacion: Boletin Oficial** + **Presentacion: Individual** (`ci=only&tipoPublicacion=BO`). Con `Cuadernillos` (valor por defecto), una busqueda de dos palabras sueltas cruza edictos distintos dentro del mismo PDF diario de 40+ paginas.
  - **Sucesiones intestadas:** suelen listar causante, fecha exacta de defuncion, solicitante (hijo/conyuge), notaria y distrito (con lo que luego se pide el titulo archivado en **SUNARP**).
  - **Rectificaciones administrativas RENIEC:** confirman grafias exactas, conyuges e hijos en oficinas registrales distritales.
- **Privacidad obligatoria:** que un edicto sea publico no autoriza guardar ni publicar DNIs, direcciones ni datos de herederos vivos. `raices source add --kind aviso_oficial` redacta DNIs automaticamente, pero verifica siempre antes de compartir.

## 2. FamilySearch en Peru: indices vs imagenes
- Existen ~12.9M de registros indexados (parroquiales desde 1556 y registro civil historico).
- **Restriccion de imagenes (abril 2025):** gran parte de las imagenes civiles/parroquiales peruanas en FamilySearch pasaron a vista restringida online. Verifica el estado actual con el usuario en su navegador: los indices siguen sirviendo como pistas (`G2`), pero **nunca los marques como `G3` sin ver el acta**.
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
