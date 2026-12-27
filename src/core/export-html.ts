import { exportFoundBundle } from "./export-found.js";
import type { Archive, Grade, LivingVault } from "./types.js";
import { CLI_VERSION } from "./version.js";

function esc(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const GRADE_LABEL: Record<Grade, string> = {
  G0: "G0 Hipótesis",
  G1: "G1 Oral",
  G2: "G2 Índice",
  G3: "G3 Imagen leída",
  G4: "G4 Probado GPS",
};

const GRADE_COLOR: Record<Grade, string> = {
  G0: "#9ca3af",
  G1: "#f59e0b",
  G2: "#38bdf8",
  G3: "#34d399",
  G4: "#22c55e",
};

export function exportStaticHtml(
  archive: Archive,
  opts: { includeLiving: boolean; rootId?: string; vault?: LivingVault },
): string {
  const bundle = exportFoundBundle(archive, opts);
  const byId = new Map(bundle.people.map((p) => [p.id, p]));

  const up = new Map<string, typeof bundle.edges>();
  for (const e of bundle.edges) {
    const list = up.get(e.childId) ?? [];
    list.push(e);
    up.set(e.childId, list);
  }

  const rootId = opts.rootId ?? archive.config.rootPersonId ?? bundle.people[0]?.id;
  const gens = new Map<number, string[]>();
  const seen = new Set<string>();

  if (rootId && byId.has(rootId)) {
    const q: [string, number][] = [[rootId, 1]];
    seen.add(rootId);
    while (q.length > 0) {
      const next = q.shift();
      if (!next) break;
      const [id, g] = next;
      const arr = gens.get(g) ?? [];
      arr.push(id);
      gens.set(g, arr);
      for (const e of up.get(id) ?? []) {
        if (!seen.has(e.parentId) && byId.has(e.parentId)) {
          seen.add(e.parentId);
          q.push([e.parentId, g + 1]);
        }
      }
    }
  }
  for (const p of bundle.people) {
    if (!seen.has(p.id)) {
      const arr = gens.get(0) ?? [];
      arr.push(p.id);
      gens.set(0, arr);
    }
  }

  const edgeForParent = new Map<string, (typeof bundle.edges)[number]>();
  for (const e of bundle.edges) edgeForParent.set(e.parentId, e);

  const renderBars = (bars: number, color: string): string => {
    let html = '<span class="bars" aria-label="nivel de prueba">';
    for (let i = 1; i <= 5; i++) {
      html += `<i style="background:${i <= bars ? color : "#27272a"}"></i>`;
    }
    html += "</span>";
    return html;
  };

  const genSections = [...gens.entries()]
    .sort((a, b) => (a[0] === 0 ? 99 : a[0]) - (b[0] === 0 ? 99 : b[0]))
    .map(([g, ids]) => {
      const label = g === 0 ? "Otros registros / Colaterales" : `Generación ${g}`;
      const cards = ids
        .map((id) => {
          const p = byId.get(id);
          if (!p) return "";
          const edge = edgeForParent.get(id);
          const color = edge ? GRADE_COLOR[edge.grade] : "#60a5fa";
          const badge = edge
            ? GRADE_LABEL[edge.grade]
            : p.strongestGrade === "ROOT"
              ? "Raíz"
              : "Sin arista";
          const dates = p.redacted
            ? "Datos protegidos (persona viva)"
            : [
                p.birthYear ? `n. ${p.birthYear}` : "",
                p.deathYear ? `f. ${p.deathYear}` : "",
                p.birthPlace ?? p.deathPlace ?? "",
              ]
                .filter(Boolean)
                .join(" · ") || "Sin fechas registradas";
          return `<article class="card" style="border-left-color:${color}">
            <div class="card-top"><span class="pid">${esc(p.id)}</span>${renderBars(p.confidenceBars, color)}</div>
            <h3>${esc(p.displayName)}</h3>
            <p class="meta">${esc(dates)}</p>
            <div class="badge" style="color:${color}">${esc(badge)}</div>
          </article>`;
        })
        .join("");
      return `<section class="gen"><h2>${esc(label)}</h2><div class="grid">${cards}</div></section>`;
    })
    .join("");

  const sourceRows = bundle.sources
    .map(
      (s) =>
        `<tr><td><code>${esc(s.id)}</code></td><td>${esc(s.kind)}</td><td>${esc(s.title)}</td><td>${esc(s.folio ?? "-")}</td><td>${esc(s.independenceGroup)}</td></tr>`,
    )
    .join("");

  const weakestBanner =
    bundle.edges.length === 0
      ? `<div class="callout"><strong>Sin aristas auditadas todavía:</strong> agrega fuentes y vínculos hijo -> padre para evaluar la cadena.</div>`
      : bundle.weakestLink
        ? `<div class="callout"><strong>Eslabón más débil prioritario:</strong> <code>${esc(bundle.weakestLink.edgeId)}</code> (${esc(bundle.weakestLink.grade)}) entre <code>${esc(bundle.weakestLink.childId)}</code> y <code>${esc(bundle.weakestLink.parentId)}</code>. Hay <strong>${bundle.weakestLink.ancestorsBehind}</strong> persona(s) detrás de este eslabón.</div>`
        : `<div class="callout ok"><strong>Cadena sólida:</strong> todas las aristas auditadas alcanzan G3 o G4.</div>`;

  const openQuestionItems = bundle.openQuestions
    .slice(0, 6)
    .map((q) => {
      const roles = q.missingRoles.map((r) => (r === "father" ? "padre" : "madre")).join(" y ");
      const hint = [q.placeHint, q.yearHint ? `ca. ${q.yearHint}` : ""].filter(Boolean).join(" · ");
      return `<li><strong>Gen ${q.generation}</strong> · ${esc(q.personName)} (<code>${esc(q.personId)}</code>): falta ${esc(roles)}${hint ? ` <span class="muted">(${esc(hint)})</span>` : ""}</li>`;
    })
    .join("");

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';" />
<title>${esc(bundle.title)} | raices</title>
<style>
:root{--bg:#0d0e11;--panel:#16181d;--line:#2a2d36;--fg:#f3f4f6;--muted:#9ca3af}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 ui-sans-serif,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;padding:28px 20px 64px}
main{max-width:1040px;margin:0 auto}
header{border-bottom:1px solid var(--line);padding-bottom:18px;margin-bottom:24px}
h1{margin:0 0 6px;font-size:28px;letter-spacing:-.02em}
.sub{color:var(--muted);font-size:13px;margin:0}
.stats{display:flex;gap:14px;flex-wrap:wrap;margin-top:14px}
.stat{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:8px 12px;font-size:13px}
.callout{background:#1d1912;border:1px solid #854d0e;border-radius:8px;padding:12px 14px;margin-bottom:24px;font-size:14px}
.callout.ok{background:#0f1f17;border-color:#166534}
.gen{margin-bottom:28px}
.gen h2{font-size:13px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin:0 0 12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}
.card{background:var(--panel);border:1px solid var(--line);border-left:4px solid #60a5fa;border-radius:8px;padding:12px 14px}
.card-top{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}
.pid{font:12px ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--muted)}
.card h3{margin:0 0 4px;font-size:16px}
.meta{margin:0 0 8px;color:var(--muted);font-size:13px}
.badge{font-size:12px;font-weight:600}
.bars{display:inline-flex;gap:3px}
.bars i{display:block;width:9px;height:6px;border-radius:2px}
table{width:100%;border-collapse:collapse;background:var(--panel);border:1px solid var(--line);border-radius:8px;overflow:hidden;font-size:13px}
th,td{text-align:left;padding:9px 11px;border-bottom:1px solid var(--line)}
th{color:var(--muted);font-weight:600}
code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}
</style>
</head>
<body>
<main>
<header>
  <h1>${esc(bundle.title)}</h1>
  <p class="sub">Exportado con raices v${CLI_VERSION} · Modo privacidad: ${esc(bundle.privacyMode)} · ${esc(bundle.exportedAt.slice(0, 10))}</p>
  <div class="stats">
    <div class="stat"><strong>${bundle.people.length}</strong> personas</div>
    <div class="stat"><strong>${bundle.edges.length}</strong> aristas</div>
    <div class="stat"><strong>${bundle.sources.length}</strong> fuentes</div>
    <div class="stat"><strong>${bundle.openQuestions.length}</strong> huecos abiertos</div>
  </div>
</header>
${weakestBanner}
${genSections}
<section class="gen">
  <h2>Registro de fuentes</h2>
  <table><thead><tr><th>ID</th><th>Tipo</th><th>Título</th><th>Folio</th><th>Grupo ind.</th></tr></thead><tbody>${sourceRows || '<tr><td colspan="5">Sin fuentes registradas</td></tr>'}</tbody></table>
</section>
${openQuestionItems ? `<section class="gen"><h2>Preguntas abiertas para la familia</h2><ul class="gaps">${openQuestionItems}</ul></section>` : ""}
</main>
</body>
</html>
`;
}
