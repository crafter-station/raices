import type { CatalogEntry, CountryCode } from "../core/types.js";

export const LATAM_CATALOG: readonly CatalogEntry[] = [
  {
    id: "pe-nacional-el-peruano",
    country: "PE",
    maturity: "probado",
    region: "Peru Nacional (Diario Oficial, Siglo XX-XXI)",
    places: [
      "peru",
      "lima",
      "callao",
      "arequipa",
      "la libertad",
      "trujillo",
      "cusco",
      "piura",
      "lambayeque",
      "chiclayo",
      "junin",
      "huancayo",
      "tarma",
      "jauja",
      "chanchamayo",
      "cajamarca",
      "ayacucho",
      "apurimac",
      "abancay",
      "huancavelica",
      "ancash",
      "huaraz",
      "huanuco",
      "pasco",
      "cerro de pasco",
      "ica",
      "tacna",
      "moquegua",
      "puno",
      "tumbes",
      "loreto",
      "iquitos",
      "san martin",
      "tarapoto",
      "ucayali",
      "pucallpa",
      "amazonas",
      "chachapoyas",
      "madre de dios",
      "puerto maldonado",
    ],
    eventTypes: ["sucesion", "civil", "matrimonio", "defuncion", "rectificacion"],
    yearsFrom: 1990,
    yearsTo: 2026,
    status: "available",
    repository: "Diario Oficial El Peruano (Boletin Oficial / Edictos)",
    officialGazette: "https://busquedas.elperuano.pe/",
    accessNotes:
      "Puente clave del siglo XX en Peru: sucesiones intestadas y rectificaciones RENIEC suelen nombrar padres, hijos, conyuges y notarias. En busquedas.elperuano.pe limpiar el filtro de fecha del dia y elegir Boletin Oficial + Individual (ci=only&tipoPublicacion=BO) para evitar falsos positivos en cuadernillos diarios. Redactar DNI y datos de vivos antes de guardar o exportar.",
    termsUrl: "https://elperuano.pe/",
    reviewedAt: "2026-12-28",
  },
  {
    id: "pe-lima-registro-civil-fs",
    country: "PE",
    maturity: "probado",
    region: "Lima y Callao (Registro Civil historico)",
    places: [
      "lima",
      "callao",
      "cercado",
      "barranco",
      "miraflores",
      "chorrillos",
      "rimac",
      "magdalena",
      "san isidro",
      "pueblo libre",
    ],
    eventTypes: ["civil", "nacimiento", "matrimonio", "defuncion"],
    yearsFrom: 1850,
    yearsTo: 1998,
    status: "restricted",
    repository: "FamilySearch (Peru, Lima, Registro Civil) + RENIEC / Municipalidades",
    accessNotes:
      "Los indices de nombres suelen servir como pistas (grado G2), pero gran parte de las imagenes peruanas en FamilySearch pasaron a restriccion online desde abril de 2025. Verificar estado actual; para actas del siglo XX acudir a RENIEC o municipalidad distrital.",
    termsUrl: "https://www.familysearch.org/en/legal/terms",
    reviewedAt: "2026-12-27",
  },
  {
    id: "pe-lima-aal-parroquial",
    country: "PE",
    maturity: "probado",
    region: "Arquidiocesis de Lima (Parroquial historico)",
    places: [
      "lima",
      "callao",
      "san lazaro",
      "sagrario",
      "cercado",
      "huarochiri",
      "canta",
      "huaral",
      "canete",
    ],
    eventTypes: ["bautismo", "matrimonio", "defuncion"],
    yearsFrom: 1556,
    yearsTo: 1930,
    status: "available",
    repository: "Archivo Arzobispal de Lima (AtoM) + FamilySearch indices",
    parishMatrix:
      "En provincias de sierra, anexos y viceparroquias se asentaban con frecuencia en la parroquia matriz vecina antes de crearse como distrito.",
    accessNotes:
      "Catalogo de licencias matrimoniales y expedientes consultable en linea; partidas originales por solicitud al AAL. Antes del registro civil, los libros solian dividirse en espanoles, indios y castas.",
    termsUrl: "https://atom.arzobispadodelima.org.pe/",
    reviewedAt: "2026-12-27",
  },
  {
    id: "pe-sierra-sur-rural-parroquial",
    country: "PE",
    maturity: "probado",
    region: "Sierra Sur Rural (Ayacucho, Apurimac y Huancavelica)",
    places: [
      "ayacucho",
      "huamanga",
      "huanta",
      "cangallo",
      "apurimac",
      "abancay",
      "andahuaylas",
      "huancavelica",
      "tayacaja",
    ],
    eventTypes: ["bautismo", "matrimonio", "defuncion", "civil"],
    yearsFrom: 1700,
    yearsTo: 1930,
    status: "not_digitized",
    repository:
      "Archivos Arzobispales regionales, parroquias locales, Archivos Regionales y AGN Lima (Matriculas de Castas)",
    parishMatrix:
      "Muchas provincias rurales del sur andino tienen 0 libros parroquiales digitalizados en FamilySearch y varias municipalidades perdieron libros civiles en los anos 80.",
    accessNotes:
      "ALTO AHORRO DE TOKENS: verificar primero el Catalogo de FamilySearch por provincia exacta. Si marca 0 libros digitalizados, no insistir en web abierta; contrastar prensa/guias del siglo XIX (BNP Digital, Archive.org), SUNARP y solicitar consulta a archivos fisicos.",
    reviewedAt: "2026-12-27",
  },
  {
    id: "pe-sierra-sur-civil-parcial",
    country: "PE",
    maturity: "probado",
    region: "Sierra Sur (Registro Civil siglo XX - cobertura parcial)",
    places: ["ayacucho", "huancavelica", "apurimac", "puno", "cusco", "ica"],
    eventTypes: ["civil", "nacimiento", "matrimonio", "defuncion"],
    yearsFrom: 1900,
    yearsTo: 2000,
    status: "partial",
    repository: "FamilySearch indices civiles parciales + SUNARP + OREC municipales + RENIEC",
    accessNotes:
      "Cobertura PARCIAL: algunos registros civiles municipales sufrieron perdidas en los anos 80, mientras otros tienen indices parciales en FamilySearch. Complementar con SUNARP (sucesiones), parroquias y El Peruano.",
    reviewedAt: "2026-12-27",
  },
  {
    id: "pe-junin-tarma-parroquial",
    country: "PE",
    maturity: "probado",
    region: "Tarma, Junin (Parroquial historico - Santa Ana y Acobamba)",
    places: [
      "tarma",
      "santa ana de tarma",
      "acobamba",
      "palca",
      "tapo",
      "la union",
      "huasahuasi",
      "san pedro de cajas",
    ],
    eventTypes: ["bautismo", "matrimonio", "defuncion"],
    yearsFrom: 1620,
    yearsTo: 1935,
    status: "not_digitized",
    repository:
      "Archivo Parroquial de Santa Ana de Tarma (Jr. Arequipa 378) + Parroquia San Miguel Arcangel de Acobamba + Obispado de Tarma",
    parishMatrix:
      "Tarma fue cabeza de intendencia colonial y parroquia matriz (Santa Ana, bautizos desde 1620 con indices 1853-2010; matrimonios 1800-2010 con indices 1900-2010; Acobamba bautizos 1720-2010). Pertenecio a la Arquidiocesis de Lima hasta 1865 y luego Huanuco/Huancayo hasta la Prelatura/Diocesis de Tarma (1958/1985).",
    accessNotes:
      "ALTO AHORRO DE TOKENS: FamilySearch Wiki confirma 0 libros parroquiales del distrito de Tarma en linea. No insistir en busqueda web abierta; consultar libros fisicos en Parroquia Santa Ana de Tarma, Acobamba o expedientes del Archivo Regional de Junin.",
    reviewedAt: "2026-12-28",
  },
  {
    id: "pe-junin-tarma-civil",
    country: "PE",
    maturity: "probado",
    region: "Tarma y Junin (Registro Civil 1877-1997 y Protocolos Notariales)",
    places: [
      "tarma",
      "acobamba",
      "palca",
      "tapo",
      "la union",
      "huasahuasi",
      "san pedro de cajas",
      "chanchamayo",
      "perene",
      "junin",
    ],
    eventTypes: ["civil", "nacimiento", "matrimonio", "defuncion", "sucesion"],
    yearsFrom: 1877,
    yearsTo: 1997,
    status: "restricted",
    repository:
      "FamilySearch Catalog (Peru, Junin, Tarma, registro civil 1877-1997) + Archivo Regional de Junin (10,693 libros civiles y protocolos notariales de Tarma 1857-1999) + RENIEC",
    accessNotes:
      "Existe coleccion civil 1877-1997 en FamilySearch Catalog pero con imagenes restringidas online desde abril 2025 (DS 016-2024-JUS). Consultable presencialmente en Centro de FamilySearch (en Tarma: Jr. Huaraz 566-580), Archivo Regional de Junin (incluye Juzgado de Primera Instancia de Tarma 1800-1969 y protocolos notariales 1857-1999) o RENIEC.",
    termsUrl: "https://www.familysearch.org/en/legal/terms",
    reviewedAt: "2026-12-28",
  },
  {
    id: "pe-arequipa-cusco-norte-parroquial",
    country: "PE",
    maturity: "probado",
    region: "Arequipa, Cusco, Norte y Centro (Parroquial y Prensa)",
    places: [
      "arequipa",
      "camana",
      "islay",
      "cusco",
      "la libertad",
      "trujillo",
      "piura",
      "lambayeque",
      "chiclayo",
      "cajamarca",
      "ancash",
      "huaraz",
      "junin",
      "huancayo",
      "jauja",
      "tacna",
      "puno",
    ],
    eventTypes: ["bautismo", "matrimonio", "defuncion", "civil"],
    yearsFrom: 1580,
    yearsTo: 1935,
    status: "available",
    repository:
      "FamilySearch (Registros Parroquiales y Civiles), BNP Digital, AGN y Archivos Arzobispales",
    accessNotes:
      "Cobertura variable por parroquia (en Junin, Jauja/Apata tienen libros en catalogo pero Tarma no tiene parroquiales digitalizados en linea). Varios microfilms carecen de indice nominal; validar siempre el manuscrito original contra errores de OCR.",
    termsUrl: "https://www.familysearch.org/en/legal/terms",
    reviewedAt: "2026-12-28",
  },
  {
    id: "ar-nacional-cemla-boletin-fs",
    country: "AR",
    maturity: "experimental",
    region: "Argentina Nacional (Migracion, Boletin Oficial y Parroquias)",
    places: [
      "argentina",
      "buenos aires",
      "caba",
      "cordoba",
      "santa fe",
      "rosario",
      "mendoza",
      "tucuman",
      "salta",
      "entre rios",
    ],
    eventTypes: ["bautismo", "matrimonio", "defuncion", "civil", "sucesion"],
    yearsFrom: 1645,
    yearsTo: 2026,
    status: "available",
    repository:
      "FamilySearch (bautismos 1645-1930, censos 1869/1895), CEMLA (arribos portuarios), Boletin Oficial de la Republica Argentina, AGN",
    officialGazette: "https://www.boletinoficial.gob.ar/",
    accessNotes:
      "EXPERIMENTAL: validar cobertura provincial. Los censos nacionales de 1869 y 1895 son gratuitos en FamilySearch y resuelven familias enteras; CEMLA da puertos de embarque (no prueba lugar de nacimiento). Edictos sucesorios en Boletin Oficial nacional y provinciales.",
    termsUrl: "https://www.boletinoficial.gob.ar/",
    reviewedAt: "2026-12-27",
  },
  {
    id: "mx-nacional-registro-civil-fs",
    country: "MX",
    maturity: "experimental",
    region: "Mexico Nacional (Registro Civil estatal y Parroquias)",
    places: [
      "mexico",
      "cdmx",
      "ciudad de mexico",
      "jalisco",
      "guadalajara",
      "nuevo leon",
      "monterrey",
      "puebla",
      "veracruz",
      "oaxaca",
      "michoacan",
      "guanajuato",
      "yucatan",
      "chihuahua",
    ],
    eventTypes: ["civil", "bautismo", "matrimonio", "defuncion", "sucesion"],
    yearsFrom: 1560,
    yearsTo: 1935,
    status: "available",
    repository:
      "FamilySearch (Registro Civil por estado 1859-1930+ y libros parroquiales), AGN Mexico, DOF",
    officialGazette: "https://www.dof.gob.mx/",
    accessNotes:
      "EXPERIMENTAL: Mexico tiene una de las coberturas de Registro Civil estatal mas ricas en FamilySearch desde 1859 (las actas suelen nombrar abuelos paternos y maternos). Para actas recientes usar portales estatales de Registro Civil.",
    termsUrl: "https://www.familysearch.org/en/legal/terms",
    reviewedAt: "2026-12-27",
  },
  {
    id: "co-nacional-parroquial-agn",
    country: "CO",
    maturity: "experimental",
    region: "Colombia Nacional (Parroquias, Notarias y Diario Oficial)",
    places: [
      "colombia",
      "bogota",
      "cundinamarca",
      "antioquia",
      "medellin",
      "valle del cauca",
      "cali",
      "santander",
      "boyaca",
      "bolivar",
      "cartagena",
      "atlantico",
      "barranquilla",
    ],
    eventTypes: ["bautismo", "matrimonio", "defuncion", "civil", "sucesion"],
    yearsFrom: 1630,
    yearsTo: 1960,
    status: "available",
    repository:
      "FamilySearch (parroquias 1630-1950), Archivo General de la Nacion (AGN Colombia), Registraduria / Notarias",
    officialGazette: "https://www.imprenta.gov.co/",
    accessNotes:
      "EXPERIMENTAL: antes de junio de 1938 la partida parroquial era la prueba principal de nacimiento en Colombia. Revisar archivos notariales para testamentos y sucesiones.",
    termsUrl: "https://www.archivogeneral.gov.co/",
    reviewedAt: "2026-12-27",
  },
  {
    id: "cl-nacional-civil-parroquial",
    country: "CL",
    maturity: "experimental",
    region: "Chile Nacional (Registro Civil 1885+, Parroquias y ANCh)",
    places: [
      "chile",
      "santiago",
      "valparaiso",
      "concepcion",
      "la serena",
      "coquimbo",
      "antofagasta",
      "temuco",
      "valdivia",
      "puerto montt",
      "arica",
    ],
    eventTypes: ["civil", "bautismo", "matrimonio", "defuncion", "sucesion"],
    yearsFrom: 1585,
    yearsTo: 1935,
    status: "available",
    repository:
      "FamilySearch (Registro Civil desde 1885 y parroquias 1585-1932), Archivo Nacional de Chile (SINAR), Diario Oficial",
    officialGazette: "https://www.diariooficial.interior.gob.cl/",
    accessNotes:
      "EXPERIMENTAL: el Registro Civil chileno inicia en 1885; muchos indices de FamilySearch carecen de imagen y requieren validar en el Servicio de Registro Civil o parroquias.",
    termsUrl: "https://www.archivonacional.gob.cl/",
    reviewedAt: "2026-12-27",
  },
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

export function queryCatalog(filter: {
  country?: CountryCode;
  place?: string;
  yearsFrom?: number;
  yearsTo?: number;
  event?: string;
}): { items: CatalogEntry[]; suggestions: CatalogEntry[] } {
  const placeNorm = filter.place ? normalizeText(filter.place) : undefined;
  const eventNorm = filter.event ? normalizeText(filter.event) : undefined;

  const matchesTimeAndEvent = (entry: CatalogEntry): boolean => {
    if (filter.country && entry.country !== filter.country) return false;
    if (filter.yearsFrom !== undefined && entry.yearsTo < filter.yearsFrom) return false;
    if (filter.yearsTo !== undefined && entry.yearsFrom > filter.yearsTo) return false;
    if (eventNorm && !entry.eventTypes.some((e) => normalizeText(e).includes(eventNorm))) {
      return false;
    }
    return true;
  };

  const items = LATAM_CATALOG.filter((entry) => {
    if (!matchesTimeAndEvent(entry)) return false;
    if (placeNorm) {
      const haystack = [entry.region, ...entry.places].map(normalizeText);
      const hit = haystack.some((h) => h.includes(placeNorm) || placeNorm.includes(h));
      if (!hit) return false;
    }
    return true;
  });

  if (items.length === 0 && filter.country) {
    const suggestions = LATAM_CATALOG.filter((e) => matchesTimeAndEvent(e));
    return { items: [], suggestions };
  }

  return { items, suggestions: [] };
}
