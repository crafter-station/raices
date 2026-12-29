export type Grade = "G0" | "G1" | "G2" | "G3" | "G4";

export type SourceKind = "imagen" | "indice" | "oral" | "arbol" | "aviso_oficial";

export type ParentageStatement = "directa" | "indirecta" | "no";

export type EdgeKind = "biologica" | "legal" | "adoptiva";

export type ParentRole = "father" | "mother";

export type Sex = "M" | "F" | "U";

export type ControlStatus = "ok" | "inconcluso" | "rival_encontrado";

export type BlindVerdict = "agrees" | "disagrees" | "unclear";

export type CoverageStatus =
  "available" | "partial" | "restricted" | "not_digitized" | "destroyed" | "unknown";

export type CatalogMaturity = "probado" | "experimental";

export type CountryCode = "PE" | "AR" | "MX" | "CO" | "CL";

export type UntrustedText = {
  untrusted: true;
  text: string;
};

export type EventFact = {
  year?: number;
  dateText?: string;
  approximate?: boolean;
  place?: string;
  parish?: string;
  jurisdictionParent?: string;
};

export type Person = {
  id: string;
  givenName: string;
  paterno: string;
  materno: string;
  variants: string[];
  sex: Sex;
  living: boolean;
  livingVaultRef?: string;
  birth?: EventFact;
  death?: EventFact;
  notes: UntrustedText[];
  createdAt: string;
  updatedAt: string;
};

export type Source = {
  id: string;
  title: string;
  kind: SourceKind;
  informant: string;
  act: string;
  independenceGroup: string;
  folio?: string;
  sha256?: string;
  objectPath?: string;
  url?: string;
  date?: string;
  place?: string;
  quote?: UntrustedText;
  casteQuote?: UntrustedText;
  createdAt: string;
};

export type EdgeEvidence = {
  sourceId: string;
  statesParentage: ParentageStatement;
  addedAt: string;
};

export type ControlCheck = {
  summary: string;
  status: ControlStatus;
  query?: string;
  coverage?: string;
  checkedAt: string;
};

export type BlindVerification = {
  sourceId: string;
  sha256?: string;
  authorModel: string;
  readerModel: string;
  verdict: BlindVerdict;
  reading: UntrustedText;
  attestation: "cli" | "autodeclarado";
  verifiedAt: string;
};

export type ConflictNote = {
  id: string;
  description: string;
  resolved: boolean;
  resolution?: string;
  createdAt: string;
};

export type Edge = {
  id: string;
  childId: string;
  parentId: string;
  role: ParentRole;
  kind: EdgeKind;
  evidence: EdgeEvidence[];
  controls: ControlCheck[];
  blindChecks: BlindVerification[];
  conflicts: ConflictNote[];
  grade: Grade;
  gradeReasons: string[];
  createdAt: string;
  updatedAt: string;
};

export type ArchiveConfig = {
  version: 1;
  title: string;
  rootPersonId?: string;
  privateLivingMode: boolean;
  createdAt: string;
  updatedAt: string;
  revision: number;
};

export type Archive = {
  config: ArchiveConfig;
  persons: Record<string, Person>;
  sources: Record<string, Source>;
  edges: Record<string, Edge>;
};

export type LivingVaultEntry = {
  personId: string;
  givenName: string;
  paterno: string;
  materno: string;
  variants?: string[];
  birth?: EventFact;
  birthDate?: string;
  notes?: string;
};

export type LivingVault = {
  version: 1;
  entries: Record<string, LivingVaultEntry>;
};

export type SearchLogEntry = {
  at: string;
  place: string;
  record: string;
  years: string;
  read: string;
  target: string;
  result: string;
  control?: string;
  coverage: string;
  who: string;
};

export type PageReadEntry = {
  at: string;
  register: string;
  page: string;
  sourceId?: string;
  content: UntrustedText;
  who: string;
};

export type PaceState = {
  host: string;
  scope?: string;
  lastAt: number;
  closedUntil: number;
  refusals: number;
  why: string;
};

export type CatalogEntry = {
  id: string;
  country: CountryCode;
  maturity: CatalogMaturity;
  region: string;
  places: string[];
  eventTypes: string[];
  yearsFrom: number;
  yearsTo: number;
  status: CoverageStatus;
  repository: string;
  parishMatrix?: string;
  officialGazette?: string;
  accessNotes: string;
  termsUrl?: string;
  reviewedAt: string;
};

export type NextStep = {
  cmd: string;
  why: string;
};

export type SuccessEnvelope<T> = {
  version: 1;
  ok: true;
  data: T;
  meta: Record<string, unknown>;
  nextSteps: NextStep[];
};

export type ErrorEnvelope = {
  version: 1;
  ok: false;
  error: {
    code: string;
    message: string;
    hint?: string;
  };
};
