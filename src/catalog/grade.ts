// An automatic catalog grade, after the Portolan catalog-grader rubric: the parts a program can check without reading
// the prose. Five of the rubric's eight areas are graded from the catalog's JSON and the validator's findings; honesty,
// access and concision need a person, so they are left out and the grade says so.
import { renderPath, unlistedRaster } from "./render";
import type { PortolanCatalog, PortolanCollection } from "./types";

export type CatalogGradeLetter = "A" | "B" | "C" | "D" | "F";
export type GradeArea = "machine" | "documentation" | "visuals" | "organization" | "maintenance";
/** Why an area lost a step. Each is a short code the interface turns into words. */
export type GradeNote =
  | "validatorWarnings"
  | "validatorWarningsMost"
  | "columnsUndescribed"
  | "projectionUnlisted"
  | "readmeMissing"
  | "agentsMissing"
  | "thumbnailMissing"
  | "noDefaultStyle"
  | "idsUntidy"
  | "titleIsId"
  | "updatedMissing"
  | "updatedMissingAll"
  | "noContact";

export interface GradeFinding {
  severity: "error" | "warning" | "info";
  rule?: string;
  /** Collection id, or none for the catalog itself. */
  dataset?: string;
}

export interface CatalogAreaGrade {
  area: GradeArea;
  grade: Exclude<CatalogGradeLetter, "F">;
  /** What kept it from an A, with the collections each is about (empty for the catalog as a whole). */
  notes: { note: GradeNote; datasets: string[] }[];
}

export interface CatalogGrade {
  grade: CatalogGradeLetter;
  /** The highest grade the validator allows: F for an unreadable catalog, D with errors, C before any check. */
  ceiling?: "F" | "D" | "C";
  areas: CatalogAreaGrade[];
}

const STEP: Exclude<CatalogGradeLetter, "F">[] = ["A", "B", "C", "D"];

function flatten(c: PortolanCatalog): PortolanCollection[] {
  return [...c.collections, ...c.catalogs.flatMap(flatten)];
}

const linkRels = (raw: Record<string, unknown>): Set<string> =>
  new Set((Array.isArray(raw.links) ? raw.links : []).map((l) => (l && typeof l === "object" ? String((l as { rel?: unknown }).rel ?? "") : "")));

/** Has geometry worth a picture: a bounding box that isn't the whole world, or any spatial asset. */
function geospatial(c: PortolanCollection): boolean {
  return !!c.bbox || c.assets.some((a) => /parquet|pmtiles|tiff|geojson|flatgeobuf/i.test(`${a.type ?? ""} ${a.href}`));
}

/**
 * The rubric area a validator finding belongs to, by its rule id (PTL-VIZ-001 is about thumbnails, PTL-CAT-001 about
 * structure, ...). Anything unknown is machine-readable metadata.
 */
export function findingArea(rule: string | undefined): GradeArea {
  const kind = /^PTL-([A-Z]+)-/.exec(rule ?? "")?.[1];
  switch (kind) {
    case "VIZ":
    case "STY":
      return "visuals";
    case "FIL":
    case "DOC":
      return "documentation";
    case "CAT":
    case "NAM":
      return "organization";
    case "PRO":
    case "PRV":
      return "maintenance";
    default:
      return "machine";
  }
}

/**
 * Says how it should look by default: a default style asset, or the look the library's own conventions declare
 * (`regolith:symbology`, a `regolith:join` colour, `regolith:wind`), which every regolith viewer opens with.
 */
function hasDefaultLook(c: PortolanCollection): boolean {
  if (c.styles.some((s) => s.isDefault)) return true;
  const raw = c.raw ?? {};
  const join = raw["regolith:join"];
  return !!raw["regolith:symbology"] || !!raw["regolith:wind"] || (!!join && typeof join === "object" && !!(join as Record<string, unknown>).color);
}

function area(area: GradeArea, notes: CatalogAreaGrade["notes"], grade: (n: Set<GradeNote>) => CatalogAreaGrade["grade"]): CatalogAreaGrade {
  return { area, grade: grade(new Set(notes.map((n) => n.note))), notes };
}

function note(note: GradeNote, datasets: string[]): CatalogAreaGrade["notes"] {
  return datasets.length ? [{ note, datasets }] : [];
}

/**
 * Grade a catalog from its JSON and the validator's findings (null when it has never been checked). Each area is A, B
 * or D (C when between); the overall grade is the lowest area, one step higher when every other area is an A, and never
 * above the validator's ceiling.
 */
export function gradeCatalog(root: PortolanCatalog, findings: readonly GradeFinding[] | null): CatalogGrade {
  const all = flatten(root);
  const n = Math.max(all.length, 1);
  const most = (list: string[]) => list.length > n / 2;

  // The validator's warnings count against the area each is about; a warning on most datasets is a D.
  const warnedIn = (a: GradeArea) => [
    ...new Set((findings ?? []).filter((f) => f.severity === "warning" && f.dataset && findingArea(f.rule) === a).map((f) => f.dataset!)),
  ];
  const warnings = (a: GradeArea) => {
    const list = warnedIn(a);
    return note(most(list) ? "validatorWarningsMost" : "validatorWarnings", list);
  };
  const worst = (s: Set<GradeNote>) => s.has("validatorWarningsMost");

  // 1. Machine contract: the validator's warnings, every table column described, and a projection listed for every
  // raster the map draws (without one it is taken for Web Mercator, and a file in another projection can't be drawn).
  const undescribed = all.filter((c) => c.columns.some((col) => !col.description?.trim())).map((c) => c.id);
  const unprojected = all.filter((c) => unlistedRaster(renderPath(c))).map((c) => c.id);
  const machine = area("machine", [...warnings("machine"), ...note("columnsUndescribed", undescribed), ...note("projectionUnlisted", unprojected)], (s) =>
    worst(s) ? "D" : s.size ? "B" : "A",
  );

  // 3. Documentation: a README and an AGENTS.md at every level. Their wording is for a person to judge.
  const levels = [{ id: "", raw: rootRaw(root) }, ...all.map((c) => ({ id: c.id, raw: c.raw }))];
  const noReadme = levels.filter((l) => !linkRels(l.raw).has("describedby")).map((l) => l.id);
  const noAgents = levels.filter((l) => !linkRels(l.raw).has("agents")).map((l) => l.id);
  const documentation = area("documentation", [...warnings("documentation"), ...note("readmeMissing", noReadme), ...note("agentsMissing", noAgents)], (s) =>
    s.has("readmeMissing") || worst(s) ? "D" : s.size ? "B" : "A",
  );

  // 5. Visuals: a thumbnail on every geospatial collection, and a default look.
  const maps = all.filter(geospatial);
  const noThumb = maps.filter((c) => !c.thumbnail).map((c) => c.id);
  const noStyle = maps.filter((c) => !hasDefaultLook(c)).map((c) => c.id);
  const visuals = area("visuals", [...warnings("visuals"), ...note("thumbnailMissing", noThumb), ...note("noDefaultStyle", noStyle)], (s) =>
    s.has("thumbnailMissing") || worst(s) ? "D" : s.size ? "B" : "A",
  );

  // 6. Organization: short lowercase ids, and titles that say more than the id.
  const untidy = all.filter((c) => !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(c.id.split("/").at(-1) ?? "")).map((c) => c.id);
  const bareTitle = all.filter((c) => !c.title.trim() || c.title.trim() === c.id.split("/").at(-1)).map((c) => c.id);
  const organization = area("organization", [...warnings("organization"), ...note("idsUntidy", untidy), ...note("titleIsId", bareTitle)], (s) =>
    (untidy.length + bareTitle.length > 1 && (most(untidy) || most(bareTitle))) || worst(s) ? "D" : s.size ? "B" : "A",
  );

  // 7. Maintenance: an `updated` date on what changes, and a way to reach the host.
  const noUpdated = all.filter((c) => !hasUpdated(c.raw)).map((c) => c.id);
  const contact = [rootRaw(root), ...all.map((c) => c.raw)].some(hasContact);
  const maintenance = area(
    "maintenance",
    [
      ...warnings("maintenance"),
      ...note(all.length && noUpdated.length === all.length ? "updatedMissingAll" : "updatedMissing", noUpdated),
      ...(contact ? [] : [{ note: "noContact" as const, datasets: [] }]),
    ],
    (s) => (s.has("updatedMissingAll") || s.has("noContact") || worst(s) ? "D" : s.size ? "B" : "A"),
  );

  const areas = [machine, documentation, visuals, organization, maintenance];
  const ceiling = !findings ? "C" : findings.some((f) => f.rule === "PTL-GEN-000") ? "F" : findings.some((f) => f.severity === "error") ? "D" : undefined;
  if (ceiling === "F") return { grade: "F", ceiling, areas };
  let at = Math.max(...areas.map((a) => STEP.indexOf(a.grade)));
  const lowest = areas.findIndex((a) => STEP.indexOf(a.grade) === at);
  if (at > 0 && areas.every((a, i) => i === lowest || a.grade === "A")) at -= 1;
  if (ceiling) at = Math.max(at, STEP.indexOf(ceiling));
  return { grade: STEP[at]!, ...(ceiling ? { ceiling } : {}), areas };
}

function rootRaw(root: PortolanCatalog): Record<string, unknown> {
  return root.raw ?? {};
}

function hasUpdated(raw: Record<string, unknown>): boolean {
  const props = raw.properties && typeof raw.properties === "object" ? (raw.properties as Record<string, unknown>) : {};
  return [raw.updated, props.updated].some((v) => typeof v === "string" && !Number.isNaN(Date.parse(v)));
}

function hasContact(raw: Record<string, unknown>): boolean {
  const people = [...(Array.isArray(raw.providers) ? raw.providers : []), ...(Array.isArray(raw.contacts) ? raw.contacts : [])];
  return people.some((p) => {
    if (!p || typeof p !== "object") return false;
    const o = p as Record<string, unknown>;
    if (typeof o.url === "string" && o.url) return true;
    const lists = [o.emails, o.links].filter(Array.isArray) as unknown[][];
    return lists.some((l) => l.length > 0);
  });
}
