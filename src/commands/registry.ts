export type CommandSchemaEntry = {
  id: string;
  noun: string;
  verb: string;
  summary: string;
  mutates: boolean;
  supportsDryRun: boolean;
  input: Record<string, { type: string; required?: boolean; enum?: string[]; description: string }>;
  output: Record<string, string>;
};

export const COMMAND_SCHEMAS: readonly CommandSchemaEntry[] = [
  {
    id: "schema",
    noun: "schema",
    verb: "get",
    summary: "Devuelve el contrato JSON versionado de todos los comandos o de una operación.",
    mutates: false,
    supportsDryRun: false,
    input: {
      operation: { type: "string", description: "Nombre opcional de operación (ej. edge-add)." },
    },
    output: {
      schemaVersion: "number (1)",
      commands: "CommandSchemaEntry[]",
    },
  },
  {
    id: "tree-init",
    noun: "tree",
    verb: "init",
    summary: "Inicializa una carpeta privada de árbol genealógico (shorthand: `raices init`).",
    mutates: true,
    supportsDryRun: true,
    input: {
      dir: { type: "string", description: "Directorio destino (default: ./arbol)." },
      title: { type: "string", description: "Título del archivo familiar." },
      privateLiving: {
        type: "boolean",
        description: "Activa bóveda local para nombres de personas vivas.",
      },
      dryRun: { type: "boolean", description: "Previsualiza sin escribir archivos." },
    },
    output: {
      dir: "string",
      title: "string",
      privateLivingMode: "boolean",
      agentPrompt: "string",
    },
  },
  {
    id: "tree-status",
    noun: "tree",
    verb: "status",
    summary: "Muestra resumen del árbol, generaciones, distribución G0-G4 y árbol ASCII.",
    mutates: false,
    supportsDryRun: false,
    input: {
      dir: { type: "string", description: "Directorio del archivo." },
      root: { type: "string", description: "ID de la persona raíz (default: rootPersonId)." },
    },
    output: {
      title: "string",
      revision: "number",
      stats: "ArchiveStats",
      weakestLink: "WeakLinkFinding | undefined",
    },
  },
  {
    id: "tree-audit",
    noun: "tree",
    verb: "audit",
    summary: "Audita ciclos, fechas imposibles, eslabones débiles desde Gen 1 y fugas PII.",
    mutates: false,
    supportsDryRun: false,
    input: {
      dir: { type: "string", description: "Directorio del archivo." },
      root: { type: "string", description: "ID raíz desde donde auditar ancestros." },
      strict: {
        type: "boolean",
        description: "Devuelve exit code 2 si existen errores o alertas.",
      },
    },
    output: {
      passed: "boolean",
      ancestorsCount: "number",
      weakestLink: "WeakLinkFinding | undefined",
      weakLinks: "WeakLinkFinding[]",
      cycles: "string[]",
      chronologyErrors: "string[]",
      piiWarnings: "PiiWarning[]",
    },
  },
  {
    id: "tree-export",
    noun: "tree",
    verb: "export",
    summary:
      "Exporta el árbol a Found JSON, GEDCOM 7.0 o HTML estático redactando personas vivas por defecto.",
    mutates: true,
    supportsDryRun: true,
    input: {
      format: {
        type: "string",
        required: true,
        enum: ["found", "gedcom7", "html"],
        description: "Formato de exportación.",
      },
      out: { type: "string", description: "Archivo de salida (default: ./arbol/export.<ext>)." },
      root: { type: "string", description: "ID raíz." },
      includeLiving: {
        type: "boolean",
        description: "Incluir vivos (exige confirmación interactiva TTY, sin --yes).",
      },
      dryRun: { type: "boolean", description: "Calcula el export sin escribir a disco." },
    },
    output: {
      format: "string",
      outPath: "string",
      bytes: "number",
      privacyMode: "public-strict | owner-local-living",
      livingRedactedCount: "number",
    },
  },
  {
    id: "person-add",
    noun: "person",
    verb: "add",
    summary: "Agrega una persona con doble apellido hispano, variantes y estado vivo por defecto.",
    mutates: true,
    supportsDryRun: true,
    input: {
      given: { type: "string", required: true, description: "Nombres de pila." },
      paterno: { type: "string", description: "Apellido paterno." },
      materno: { type: "string", description: "Apellido materno." },
      variant: {
        type: "string[]",
        description: "Variantes ortográficas (repetible o separado por coma).",
      },
      sex: { type: "string", enum: ["M", "F", "U"], description: "Sexo registral." },
      birthYear: { type: "number", description: "Año de nacimiento." },
      birthApprox: { type: "boolean", description: "Marca nacimiento aproximado." },
      birthPlace: { type: "string", description: "Lugar de nacimiento." },
      parish: { type: "string", description: "Parroquia o viceparroquia." },
      jurisdictionParent: { type: "string", description: "Parroquia matriz histórica." },
      deathYear: { type: "number", description: "Año de defunción." },
      deathPlace: { type: "string", description: "Lugar de defunción." },
      living: {
        type: "boolean",
        description: "Sobrescribe inferencia vivo (<110 años o sin defunción).",
      },
      root: { type: "boolean", description: "Fija esta persona como raíz del árbol." },
      note: { type: "string", description: "Nota libre (almacenada como untrusted)." },
      dryRun: { type: "boolean", description: "Simula creación sin guardar." },
    },
    output: {
      person: "Person",
      stats: "ArchiveStats",
    },
  },
  {
    id: "person-update",
    noun: "person",
    verb: "update",
    summary:
      "Actualiza o enriquece campos de una persona existente preservando bóveda de vivos y cronología.",
    mutates: true,
    supportsDryRun: true,
    input: {
      id: { type: "string", required: true, description: "ID de persona (ej. P-001)." },
      given: { type: "string", description: "Actualiza nombres de pila." },
      paterno: { type: "string", description: "Actualiza apellido paterno." },
      materno: { type: "string", description: "Actualiza apellido materno." },
      variant: {
        type: "string[]",
        description: "Agrega variantes ortográficas (repetible o separado por coma).",
      },
      sex: { type: "string", enum: ["M", "F", "U"], description: "Sexo registral." },
      birthYear: { type: "number", description: "Año de nacimiento." },
      birthApprox: { type: "boolean", description: "Marca nacimiento aproximado." },
      birthPlace: { type: "string", description: "Lugar de nacimiento." },
      parish: { type: "string", description: "Parroquia o viceparroquia." },
      jurisdictionParent: { type: "string", description: "Parroquia matriz histórica." },
      deathYear: { type: "number", description: "Año de defunción." },
      deathPlace: { type: "string", description: "Lugar de defunción." },
      living: {
        type: "boolean",
        description: "Sobrescribe estado vivo/fallecido.",
      },
      root: { type: "boolean", description: "Fija esta persona como raíz del árbol." },
      note: { type: "string", description: "Agrega una nota libre (almacenada como untrusted)." },
      dryRun: { type: "boolean", description: "Simula actualización sin guardar." },
    },
    output: {
      person: "Person",
      stats: "ArchiveStats",
    },
  },
  {
    id: "person-get",
    noun: "person",
    verb: "get",
    summary: "Compila un dossier compacto (brief) de una persona y sus aristas inmediatas.",
    mutates: false,
    supportsDryRun: false,
    input: {
      id: { type: "string", required: true, description: "ID de persona (ej. P-001)." },
      depth: { type: "number", description: "Profundidad de contexto (1 o 2, default 1)." },
    },
    output: {
      person: "Person",
      parents: "EdgeSummary[]",
      children: "EdgeSummary[]",
      sources: "Source[]",
    },
  },
  {
    id: "person-list",
    noun: "person",
    verb: "list",
    summary: "Lista personas del archivo con filtro opcional por estado vivo o apellido.",
    mutates: false,
    supportsDryRun: false,
    input: {
      living: {
        type: "boolean",
        description: "Filtrar solo personas vivas (true) o fallecidas (false).",
      },
      surname: { type: "string", description: "Filtrar por apellido paterno, materno o variante." },
    },
    output: {
      total: "number",
      items: "PersonSummary[]",
    },
  },
  {
    id: "source-add",
    noun: "source",
    verb: "add",
    summary:
      "Registra una fuente con grupo de independencia y almacenamiento SHA-256 para imágenes.",
    mutates: true,
    supportsDryRun: true,
    input: {
      title: { type: "string", required: true, description: "Título descriptivo de la fuente." },
      kind: {
        type: "string",
        required: true,
        enum: ["imagen", "indice", "oral", "arbol", "aviso_oficial"],
        description: "Tipo epistémico de la fuente.",
      },
      informant: { type: "string", required: true, description: "Quién declara o emite el dato." },
      act: {
        type: "string",
        required: true,
        description: "Acto o registro de origen (ej. Partida bautismo 1905 Cajamarca).",
      },
      independenceGroup: {
        type: "string",
        description:
          "Clave de independencia (default: derivada de acto; en fuentes orales incluye informante).",
      },
      folio: {
        type: "string",
        description: "Folio / partida / página (obligatorio para imagen G3).",
      },
      file: {
        type: "string",
        description: "Ruta local al escaneo JPEG/PNG (calcula SHA-256 y guarda en objects/).",
      },
      url: { type: "string", description: "URL o ARK de referencia." },
      date: { type: "string", description: "Fecha del documento." },
      place: { type: "string", description: "Lugar del documento." },
      quote: {
        type: "string",
        description: "Transcripción literal (sanitizada y marcada untrusted).",
      },
      casteQuote: {
        type: "string",
        description: "Calificación estamental/casta solo como cita textual literal.",
      },
      dryRun: { type: "boolean", description: "Valida sin guardar." },
    },
    output: {
      source: "Source",
      piiRedacted: "boolean",
    },
  },
  {
    id: "source-list",
    noun: "source",
    verb: "list",
    summary: "Lista todas las fuentes registradas.",
    mutates: false,
    supportsDryRun: false,
    input: {
      kind: {
        type: "string",
        enum: ["imagen", "indice", "oral", "arbol", "aviso_oficial"],
        description: "Filtrar por tipo.",
      },
    },
    output: {
      total: "number",
      items: "Source[]",
    },
  },
  {
    id: "edge-add",
    noun: "edge",
    verb: "add",
    summary:
      "Agrega o enriquece una arista hijo -> padre con evidencia obligatoria y calcula G0..G4.",
    mutates: true,
    supportsDryRun: true,
    input: {
      child: { type: "string", required: true, description: "ID del hijo/a (ej. P-001)." },
      parent: { type: "string", required: true, description: "ID del padre o madre (ej. P-002)." },
      role: {
        type: "string",
        required: true,
        enum: ["father", "mother"],
        description: "Rol parental.",
      },
      kind: {
        type: "string",
        enum: ["biologica", "legal", "adoptiva"],
        description: "Tipo de vínculo (default: biologica).",
      },
      source: {
        type: "string",
        required: true,
        description: "ID de fuente previamente registrada (ej. S-001).",
      },
      states: {
        type: "string",
        required: true,
        enum: ["directa", "indirecta", "no"],
        description: "Cómo declara la fuente la filiación.",
      },
      controlSummary: { type: "string", description: "Resumen del control de homónimos/rivales." },
      controlStatus: {
        type: "string",
        enum: ["ok", "inconcluso", "rival_encontrado"],
        description: "Estado del control.",
      },
      conflict: { type: "string", description: "Conflicto abierto detectado (bloquea G4)." },
      dryRun: { type: "boolean", description: "Calcula grado resultante sin guardar." },
    },
    output: {
      edge: "Edge",
      stats: "ArchiveStats",
    },
  },
  {
    id: "edge-list",
    noun: "edge",
    verb: "list",
    summary: "Lista aristas hijo -> padre con su grado calculado.",
    mutates: false,
    supportsDryRun: false,
    input: {
      child: { type: "string", description: "Filtrar por hijo." },
      parent: { type: "string", description: "Filtrar por progenitor." },
      maxGrade: {
        type: "string",
        enum: ["G0", "G1", "G2", "G3", "G4"],
        description: "Mostrar aristas <= este grado.",
      },
    },
    output: {
      total: "number",
      items: "EdgeSummary[]",
    },
  },
  {
    id: "edge-resolve",
    noun: "edge",
    verb: "resolve",
    summary:
      "Resuelve un conflicto abierto en una arista con motivo auditado y recalcula su grado.",
    mutates: true,
    supportsDryRun: true,
    input: {
      edge: { type: "string", required: true, description: "ID de arista (ej. E-001)." },
      conflict: { type: "string", required: true, description: "ID del conflicto (ej. C-1)." },
      resolution: {
        type: "string",
        required: true,
        description: "Explicación documental de cómo se resolvió.",
      },
      dryRun: { type: "boolean", description: "Simula recálculo sin guardar." },
    },
    output: {
      edge: "Edge",
    },
  },
  {
    id: "catalog-check",
    noun: "catalog",
    verb: "check",
    summary:
      "Consulta el catálogo offline curado de archivos LATAM antes de gastar tokens buscando.",
    mutates: false,
    supportsDryRun: false,
    input: {
      country: {
        type: "string",
        required: true,
        enum: ["PE", "AR", "MX", "CO", "CL"],
        description: "Código de país.",
      },
      place: { type: "string", description: "Ciudad, provincia, distrito o parroquia." },
      years: { type: "string", description: "Rango de años (ej. 1880:1930 o 1905)." },
      event: {
        type: "string",
        description: "Tipo de registro (bautismo, matrimonio, defuncion, civil, sucesion).",
      },
    },
    output: {
      country: "CountryCode",
      matchesCount: "number",
      items: "CatalogEntry[]",
    },
  },
  {
    id: "catalog-list",
    noun: "catalog",
    verb: "list",
    summary: "Lista países y entradas disponibles en el catálogo curado LATAM.",
    mutates: false,
    supportsDryRun: false,
    input: {
      country: {
        type: "string",
        enum: ["PE", "AR", "MX", "CO", "CL"],
        description: "Filtrar por país.",
      },
    },
    output: {
      total: "number",
      items: "CatalogEntry[]",
    },
  },
  {
    id: "log-seen",
    noun: "log",
    verb: "seen",
    summary: "Consulta qué búsquedas y folios ya fueron revisados para no repetir trabajo.",
    mutates: false,
    supportsDryRun: false,
    input: {
      place: { type: "string", required: true, description: "Lugar o registro a consultar." },
      year: { type: "number", description: "Año opcional para filtrar rangos." },
    },
    output: {
      searches: "SearchLogEntry[]",
      pages: "PageReadEntry[]",
    },
  },
  {
    id: "log-search",
    noun: "log",
    verb: "search",
    summary: "Registra una búsqueda terminada. Rechaza 'not found' sin --control y --coverage.",
    mutates: true,
    supportsDryRun: true,
    input: {
      place: { type: "string", required: true, description: "Lugar buscado." },
      record: {
        type: "string",
        required: true,
        description: "Tipo de registro (bautismos, civil, el peruano).",
      },
      years: { type: "string", required: true, description: "Rango de años (ej. 1902-1921)." },
      read: {
        type: "string",
        required: true,
        description: "Qué se leyó y qué se omitió exactamente.",
      },
      for: { type: "string", required: true, description: "Persona o pregunta buscada." },
      result: {
        type: "string",
        required: true,
        description: "Hallazgo o 'none' si no hubo resultados.",
      },
      control: {
        type: "string",
        description:
          "Nombre control positivo hallado en la misma fuente (obligatorio si result=none).",
      },
      coverage: {
        type: "string",
        required: true,
        description: "Cobertura real revisada (ej. 'indice alfabetico completo f.1-248').",
      },
      dryRun: { type: "boolean", description: "Valida sin escribir al log." },
    },
    output: {
      entry: "SearchLogEntry",
    },
  },
  {
    id: "log-read",
    noun: "log",
    verb: "read",
    summary:
      "Registra la lectura obligatoria de una página/folio descargado ('abierto no es leído').",
    mutates: true,
    supportsDryRun: true,
    input: {
      register: { type: "string", required: true, description: "Identificador del libro o DGS." },
      page: { type: "string", required: true, description: "Folio o imagen." },
      text: {
        type: "string",
        required: true,
        description: "Qué dice la página (incluso si no menciona a la familia).",
      },
      source: { type: "string", description: "ID de fuente opcional." },
      dryRun: { type: "boolean", description: "Valida sin escribir." },
    },
    output: {
      entry: "PageReadEntry",
    },
  },
  {
    id: "log-pace",
    noun: "log",
    verb: "pace",
    summary: "Circuit-breaker y turnos compartidos por dominio ante 403/429/503.",
    mutates: true,
    supportsDryRun: true,
    input: {
      host: {
        type: "string",
        required: true,
        description: "Dominio del portal (ej. familysearch.org).",
      },
      scope: {
        type: "string",
        description:
          "Sub-ámbito opcional del portal con cuota independiente (ej. full-text, records).",
      },
      action: {
        type: "string",
        required: true,
        enum: ["status", "check", "refused", "clear"],
        description: "Operación del circuit-breaker (`clear` exige TTY real).",
      },
      why: { type: "string", description: "Motivo del rechazo (403, 429, 503, captcha)." },
      gap: { type: "number", description: "Segundos mínimos entre visitas (default: 5)." },
      dryRun: { type: "boolean", description: "Simula transición de estado sin escribir." },
    },
    output: {
      host: "string",
      scope: "string",
      allowed: "boolean",
      state: "PaceState",
    },
  },
  {
    id: "verify-blind",
    noun: "verify",
    verb: "blind",
    summary: "Copia escaneos limpiando EXIF/metadatos y nombres para lectura ciega en otro modelo.",
    mutates: true,
    supportsDryRun: true,
    input: {
      source: {
        type: "string",
        required: true,
        description: "ID(s) de fuente imagen (repetible o separado por coma).",
      },
      out: {
        type: "string",
        required: true,
        description: "Carpeta destino limpia para el lector ciego.",
      },
      key: { type: "string", description: "Ruta del mapa de claves (debe estar fuera de --out)." },
      dryRun: { type: "boolean", description: "Previsualiza sin copiar archivos." },
    },
    output: {
      outDir: "string",
      keyPath: "string",
      files: "string[]",
      readerPrompt: "string",
    },
  },
  {
    id: "verify-record",
    noun: "verify",
    verb: "record",
    summary:
      "Registra el veredicto de una lectura ciega cross-family y recalcula el grado de la arista.",
    mutates: true,
    supportsDryRun: true,
    input: {
      child: { type: "string", required: true, description: "ID del hijo/a." },
      parent: { type: "string", required: true, description: "ID del progenitor." },
      source: { type: "string", required: true, description: "ID de fuente leída a ciegas." },
      authorModel: {
        type: "string",
        required: true,
        description: "Modelo que propuso la lectura original.",
      },
      readerModel: {
        type: "string",
        required: true,
        description: "Modelo de OTRA familia que hizo la lectura ciega.",
      },
      reading: { type: "string", required: true, description: "Transcripción producida a ciegas." },
      verdict: {
        type: "string",
        required: true,
        enum: ["agrees", "disagrees", "unclear"],
        description: "Resultado de comparar ambas lecturas.",
      },
      dryRun: { type: "boolean", description: "Simula recálculo sin escribir." },
    },
    output: {
      edge: "Edge",
      attestation: "autodeclarado",
    },
  },
  {
    id: "feedback-add",
    noun: "feedback",
    verb: "add",
    summary:
      "Registra fricción o bugs en JSONL local y opcionalmente los envía a Crafter RSI (`--send`, sin PII).",
    mutates: true,
    supportsDryRun: true,
    input: {
      note: {
        type: "string",
        required: true,
        description: "Descripción de la fricción observada.",
      },
      command: { type: "string", description: "Comando involucrado (ej. catalog check)." },
      type: {
        type: "string",
        enum: ["bug", "friction", "data_quality", "feature"],
        description: "Categoría del reporte.",
      },
      impact: {
        type: "string",
        enum: ["blocker", "wrong_data", "slow", "confusing", "minor"],
        description: "Severidad percibida.",
      },
      outcome: {
        type: "string",
        enum: ["blocked", "worked_around", "friction"],
        description: "Impacto en la tarea.",
      },
      errorCode: { type: "string", description: "Código de error estructurado opcional." },
      send: {
        type: "boolean",
        description:
          "Envía el reporte redactado a Crafter RSI (`https://rsi.crafter.run/api/public/cli-report`).",
      },
      dryRun: { type: "boolean", description: "Valida sin escribir ni enviar." },
    },
    output: {
      entry: "FeedbackEntry",
      totalLocalEntries: "number",
      sentToRsi: "boolean",
      rsiEndpoint: "string",
    },
  },
  {
    id: "feedback-list",
    noun: "feedback",
    verb: "list",
    summary: "Lista reportes locales de fricción registrados para mejora recursiva (RSI).",
    mutates: false,
    supportsDryRun: false,
    input: {
      outcome: {
        type: "string",
        enum: ["blocked", "worked_around", "friction"],
        description: "Filtrar por impacto.",
      },
    },
    output: {
      total: "number",
      upstreamConfigured: "boolean",
      items: "FeedbackEntry[]",
    },
  },
  {
    id: "skills-list",
    noun: "skills",
    verb: "list",
    summary: "Lista las skills embebidas sincronizadas con la versión instalada de la CLI.",
    mutates: false,
    supportsDryRun: false,
    input: {},
    output: {
      cliVersion: "string",
      total: "number",
      items: "SkillMeta[]",
    },
  },
  {
    id: "skills-get",
    noun: "skills",
    verb: "get",
    summary:
      "Devuelve el contenido vigente de una o más skills embebidas (ej. `core`, `peru`, `latam`).",
    mutates: false,
    supportsDryRun: false,
    input: {
      name: { type: "string", description: "Nombre de la skill (core, peru, latam)." },
      full: { type: "boolean", description: "Incluye todas las referencias internas de la skill." },
      ref: { type: "string", description: "Devuelve solo una referencia puntual (repetible)." },
      all: { type: "boolean", description: "Devuelve todas las skills embebidas." },
      raw: {
        type: "boolean",
        description: "Emite Markdown puro sin envelope JSON (útil en pipes).",
      },
    },
    output: {
      name: "string",
      cliVersion: "string",
      content: "string",
      references: "SkillRef[]",
    },
  },
  {
    id: "skills-path",
    noun: "skills",
    verb: "path",
    summary: "Imprime la ruta local en disco del directorio `skill-data/` embebido.",
    mutates: false,
    supportsDryRun: false,
    input: {
      name: { type: "string", description: "Nombre opcional de la skill (core, peru, latam)." },
    },
    output: {
      name: "string",
      path: "string",
    },
  },
] as const;

export function getCommandSchema(opId: string): CommandSchemaEntry | undefined {
  const norm = opId.trim().toLowerCase().replace(/\s+/g, "-");
  return COMMAND_SCHEMAS.find((c) => c.id === norm);
}
