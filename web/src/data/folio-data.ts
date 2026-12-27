import exportedFound from "../../public/demo/familia-valdivia-mendoza.found.json";

export type DemoPersonRow = {
  id: string;
  generation: number;
  originalName: string;
  publicName: string;
  paterno: string;
  materno: string;
  variant?: string;
  years: string;
  place: string;
  living: boolean;
  edgeId?: string;
  grade?: "G1" | "G2";
  sourceId?: string;
  sourceLabel?: string;
  opaqueGroup?: string;
};

const publicById = new Map(exportedFound.people.map((p) => [p.id, p]));
const sourceById = new Map(exportedFound.sources.map((s) => [s.id, s]));

export const DEMO_FOLIO_ROWS: readonly DemoPersonRow[] = [
  {
    id: "P-001",
    generation: 1,
    originalName: "Camila Valdivia Mendoza",
    publicName: publicById.get("P-001")?.displayName ?? "Familiar vivo",
    paterno: "Valdivia",
    materno: "Mendoza",
    years: "1998",
    place: "Lima, Peru",
    living: true,
    edgeId: "E-001",
    grade: "G1",
    sourceId: "S-001",
    sourceLabel: "Entrevista familiar",
    opaqueGroup: sourceById.get("S-001")?.independenceGroup ?? "IG-01",
  },
  {
    id: "P-002",
    generation: 2,
    originalName: "Ernesto Valdivia Paredes",
    publicName: publicById.get("P-002")?.displayName ?? "Familiar vivo",
    paterno: "Valdivia",
    materno: "Paredes",
    years: "1968",
    place: "Trujillo, Peru",
    living: true,
    edgeId: "E-002",
    grade: "G2",
    sourceId: "S-002",
    sourceLabel: "Aviso oficial · 2013",
    opaqueGroup: sourceById.get("S-002")?.independenceGroup ?? "IG-02",
  },
  {
    id: "P-003",
    generation: 3,
    originalName: "Aurelio Valdivia Cardenas",
    publicName: publicById.get("P-003")?.displayName ?? "Aurelio Valdivia Cardenas",
    paterno: "Valdivia",
    materno: "Cardenas",
    variant: "Baldivia",
    years: "1936 - 2012",
    place: "Cajamarca / Trujillo",
    living: false,
    edgeId: "E-003",
    grade: "G2",
    sourceId: "S-003",
    sourceLabel: "Indice registro civil",
    opaqueGroup: sourceById.get("S-003")?.independenceGroup ?? "IG-03",
  },
  {
    id: "P-004",
    generation: 4,
    originalName: "Esteban Valdivia Salazar",
    publicName: publicById.get("P-004")?.displayName ?? "Esteban Valdivia Salazar",
    paterno: "Valdivia",
    materno: "Salazar",
    years: "1904 - 1982",
    place: "Cajamarca / Trujillo",
    living: false,
  },
];

export const DEMO_EXPORT_META = {
  privacyMode: exportedFound.privacyMode,
  weakestLink: exportedFound.weakestLink,
  s002PublicQuote:
    sourceById.get("S-002")?.quote ??
    "[Familiar vivo] solicita sucesion intestada de su padre Aurelio Valdivia Cardenas, fallecido en 2012.",
  s002OriginalQuote:
    "Ernesto Valdivia Paredes solicita sucesion intestada de su padre Aurelio Valdivia Cardenas, fallecido en 2012.",
};

export type CatalogSampleRoute = {
  id: string;
  country: "PE" | "AR" | "MX" | "CO" | "CL";
  maturity: "probado" | "experimental";
  place: string;
  years: string;
  event: string;
  status: string;
  portal: string;
  command: string;
  note: string;
  stopSignal: boolean;
};

export const CATALOG_ROUTES: readonly CatalogSampleRoute[] = [
  {
    id: "pe-lima",
    country: "PE",
    maturity: "probado",
    place: "Lima / Registro Civil",
    years: "1998",
    event: "nacimiento",
    status: "ACCESO RESTRINGIDO",
    portal: "FamilySearch indices + RENIEC presencial",
    command: "raices catalog check --country PE --place Lima --years 1998 --event nacimiento",
    note: "Los índices siguen consultables, pero las imágenes civiles peruanas tienen restricción legal desde abril de 2025.",
    stopSignal: true,
  },
  {
    id: "pe-trujillo",
    country: "PE",
    maturity: "probado",
    place: "Trujillo / Sucesiones",
    years: "2013",
    event: "sucesion",
    status: "EL PERUANO · DISPONIBLE",
    portal: "Boletin Oficial de El Peruano",
    command: "raices catalog check --country PE --place Trujillo --years 2013 --event sucesion",
    note: "El puente más rápido del siglo XX: sucesiones intestadas y rectificaciones vinculan padres e hijos sin censos públicos.",
    stopSignal: false,
  },
  {
    id: "pe-sierra",
    country: "PE",
    maturity: "probado",
    place: "Sierra Sur / Parroquias",
    years: "1780 - 1840",
    event: "bautismo",
    status: "NO DIGITALIZADO",
    portal: "Archivo arzobispal / AGN (presencial)",
    command:
      "raices catalog check --country PE --place Apurimac --years 1780:1840 --event bautismo",
    note: "Cierra esta ruta digital antes de gastar tokens en web. Pasa a archivo fisico o memoria oral.",
    stopSignal: true,
  },
  {
    id: "ar-boletin",
    country: "AR",
    maturity: "experimental",
    place: "Argentina / Censos y Boletin",
    years: "1869 - 1914",
    event: "censo",
    status: "DISPONIBLE",
    portal: "Censos Nacionales 1869/1895 + CEMLA + Boletin Oficial",
    command: "raices catalog check --country AR --place Buenos Aires --years 1895 --event censo",
    note: "Cobertura experimental: valida la jurisdiccion provincial y el registro de puertos para inmigracion.",
    stopSignal: false,
  },
  {
    id: "mx-parroquias",
    country: "MX",
    maturity: "experimental",
    place: "Mexico / Registro Civil",
    years: "1859 - 1930",
    event: "bautismo",
    status: "DISPONIBLE",
    portal: "FamilySearch Mexico + DOF",
    command: "raices catalog check --country MX --place Jalisco --years 1880:1920 --event bautismo",
    note: "Cobertura experimental: amplia digitalizacion parroquial y civil desde las Leyes de Reforma.",
    stopSignal: false,
  },
  {
    id: "co-cl",
    country: "CO",
    maturity: "experimental",
    place: "Colombia y Chile / Diarios",
    years: "1885 - 2020",
    event: "sucesion",
    status: "PARCIAL",
    portal: "Diario Oficial CO / Diario Oficial CL + parroquias",
    command:
      "raices catalog check --country CO --place Antioquia --years 1900:1950 --event matrimonio",
    note: "Cobertura experimental: contrastar notarias locales y parroquias matrices antes de dar por ausente una rama.",
    stopSignal: false,
  },
];

export const GRADE_SCALE = [
  {
    code: "G0",
    label: "Hipótesis",
    detail: "Es una hipótesis. Falta una fuente que respalde la filiación.",
  },
  {
    code: "G1",
    label: "Testimonio oral",
    detail: "Alguien de la familia lo contó. Queda registrado el informante.",
  },
  {
    code: "G2",
    label: "Índice o aviso oficial",
    detail: "Hay un índice civil o un aviso oficial que respalda el vínculo.",
  },
  {
    code: "G3",
    label: "Partida escaneada",
    detail:
      "Leímos una partida escaneada que declara directamente la filiación. Conservamos la imagen, su SHA-256, el folio y la cita literal.",
  },
  {
    code: "G4",
    label: "Consenso independiente",
    detail:
      "Tenemos G3 y al menos dos grupos de fuentes independientes. Un modelo de otra familia coincide en una lectura a ciegas, se descartaron homónimos y no quedan conflictos.",
  },
] as const;

export const INSTALL_COMMAND = `npm i -g @crafter/raices\nnpx skills add crafter-station/raices`;

export const AGENT_START_PROMPT = `Ejecuta \`raices skills get core\` y entrevístame para empezar mi árbol genealógico en \`$HOME/mi-arbol\`. No abras ningún portal hasta que terminemos la entrevista.`;

export const AGENT_INTERVIEW_PROMPT = `Entrevístame de a dos preguntas. Empieza por mis padres y abuelos. Guarda las variantes de cada apellido y dime qué falta antes de buscar en internet.`;

export const AGENT_EVIDENCE_PROMPT = `Conserva la imagen original y su folio. Distingue el índice de la partida. Busca posibles homónimos en la misma localidad y explícame qué evidencia falta para subir de grado.`;
