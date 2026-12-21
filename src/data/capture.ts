/**
 * Contrato de captación e integración. Un lote JSON se valida contra
 * SCHEMA_VERSION; no se escribe el JSON del catálogo desde aquí.
 */
import {
  brands,
  coils,
  devices,
  liquidGenres,
  liquids,
  parts,
  platforms,
  taxa,
  withdrawnRecords,
} from "./catalog.ts";
import type { FieldEvidence } from "./evidence.ts";
import { unpublishedPlaceholderPaths } from "./unpublished.ts";
import type {
  CatalogItem,
  Coil,
  Confidence,
  Device,
  Domain,
  Draw,
  Liquid,
  LiquidVariation,
  Part,
  SourceRef,
  TpdStatus,
} from "./types.ts";
import { CATALOG_REVISION, SCHEMA_VERSION } from "./types.ts";
import {
  catalogErrors,
  validateCatalog,
  type CatalogIssue,
  type CatalogSnapshot,
} from "./validate-catalog.ts";

export const CAPTURE_SCHEMA_VERSION = "1.0.0" as const;

export type CaptureIntent = "alta" | "actualizacion";

export interface CaptureBatch {
  captureSchemaVersion: typeof CAPTURE_SCHEMA_VERSION;
  catalogSchemaVersion: typeof SCHEMA_VERSION;
  catalogRevision: typeof CATALOG_REVISION | null;
  capturedAt: string | null;
  operatorNote: string | null;
  records: CaptureRecord[];
}

export interface CaptureRecord {
  intent: CaptureIntent;
  item: CatalogItem;
  /** Evidencia por campo; opcional. Sin `consultedAt` no se marca verified. */
  fieldEvidence: FieldEvidence[];
}

export interface CaptureResult {
  ok: boolean;
  issues: CatalogIssue[];
  batch: CaptureBatch | null;
  inserts: CatalogItem[];
  updates: CatalogItem[];
}

const DOMAINS: readonly Domain[] = ["device", "coil", "liquid", "part"];
const CONFIDENCE: readonly Confidence[] = ["fabricante", "ficha", "distribuidor"];
const TPD: readonly TpdStatus[] = ["si", "parcial", "no", "no-aplica", "desconocido", "incompleto"];
const DRAWS: readonly Draw[] = ["MTL", "RDL", "DL"];
const STATUS = ["referenciado", "historico"] as const;
const INTENTS: readonly CaptureIntent[] = ["alta", "actualizacion"];

function defaultSnapshot(): CatalogSnapshot {
  return { devices, coils, liquids, parts, brands, platforms, taxa, liquidGenres };
}

function issue(
  issues: CatalogIssue[],
  code: string,
  message: string,
  path: string,
  severity: CatalogIssue["severity"] = "error",
): void {
  issues.push({ severity, code, message, path });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function requireString(
  issues: CatalogIssue[],
  value: unknown,
  path: string,
  label: string,
): string | null {
  const text = asString(value);
  if (text == null || text.trim() === "") {
    issue(issues, "missing_field", `${label} es obligatorio`, path);
    return null;
  }
  return text;
}

function optionalString(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return typeof value === "string" ? value : undefined;
}

function requireEnum<T extends string>(
  issues: CatalogIssue[],
  value: unknown,
  allowed: readonly T[],
  path: string,
  label: string,
): T | null {
  if (typeof value === "string" && (allowed as readonly string[]).includes(value)) {
    return value as T;
  }
  issue(issues, "invalid_enum", `${label} no admitido`, path);
  return null;
}

function nullableNumber(
  issues: CatalogIssue[],
  value: unknown,
  path: string,
  label: string,
): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  issue(issues, "invalid_number", `${label} debe ser número finito o null`, path);
  return undefined;
}

function requireNumber(
  issues: CatalogIssue[],
  value: unknown,
  path: string,
  label: string,
): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  issue(issues, "invalid_number", `${label} debe ser número finito`, path);
  return null;
}

function stringArray(
  issues: CatalogIssue[],
  value: unknown,
  path: string,
  label: string,
): string[] {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) {
    issue(issues, "invalid_array", `${label} debe ser lista de textos`, path);
    return [];
  }
  return value as string[];
}

function parseSources(issues: CatalogIssue[], value: unknown, path: string): SourceRef[] {
  if (!Array.isArray(value)) {
    issue(issues, "invalid_sources", "sources debe ser una lista", path);
    return [];
  }
  const sources: SourceRef[] = [];
  value.forEach((entry, index) => {
    const entryPath = `${path}[${index}]`;
    if (!isRecord(entry)) {
      issue(issues, "invalid_sources", "Cada fuente debe ser un objeto", entryPath);
      return;
    }
    const label = requireString(issues, entry.label, `${entryPath}.label`, "label");
    const url = requireString(issues, entry.url, `${entryPath}.url`, "url");
    if (label && url) sources.push({ label, url });
  });
  return sources;
}

function parseDraws(issues: CatalogIssue[], value: unknown, path: string): Draw[] {
  if (!Array.isArray(value)) {
    issue(issues, "invalid_array", "draws debe ser una lista", path);
    return [];
  }
  const draws: Draw[] = [];
  value.forEach((entry, index) => {
    const draw = requireEnum(issues, entry, DRAWS, `${path}[${index}]`, "draw");
    if (draw) draws.push(draw);
  });
  return draws;
}

function parseBase(
  issues: CatalogIssue[],
  raw: Record<string, unknown>,
  path: string,
): Omit<CatalogItem, "domain"> | null {
  const id = requireString(issues, raw.id, `${path}.id`, "id");
  const slug = requireString(issues, raw.slug, `${path}.slug`, "slug");
  const archiveId = requireString(issues, raw.archiveId, `${path}.archiveId`, "archiveId");
  const brandId = requireString(issues, raw.brandId, `${path}.brandId`, "brandId");
  const name = requireString(issues, raw.name, `${path}.name`, "name");
  const summary = requireString(issues, raw.summary, `${path}.summary`, "summary");
  const confidence = requireEnum(
    issues,
    raw.confidence,
    CONFIDENCE,
    `${path}.confidence`,
    "confidence",
  );
  const status = requireEnum(issues, raw.status, STATUS, `${path}.status`, "status");
  const sources = parseSources(issues, raw.sources, `${path}.sources`);
  const caveats = stringArray(issues, raw.caveats ?? [], `${path}.caveats`, "caveats");
  const tags = stringArray(issues, raw.tags ?? [], `${path}.tags`, "tags");
  if (!id || !slug || !archiveId || !brandId || !name || !summary || !confidence || !status) {
    return null;
  }
  return {
    id,
    slug,
    archiveId,
    brandId,
    name,
    familyId: optionalString(raw.familyId) ?? undefined,
    subId: optionalString(raw.subId) ?? undefined,
    summary,
    confidence,
    sources,
    caveats,
    tags,
    status,
  };
}

function parseDevice(
  issues: CatalogIssue[],
  raw: Record<string, unknown>,
  path: string,
): Device | null {
  const base = parseBase(issues, raw, path);
  if (!base) return null;
  const batteryKind = requireEnum(
    issues,
    raw.batteryKind,
    ["integrada", "externa"] as const,
    `${path}.batteryKind`,
    "batteryKind",
  );
  const connector = requireEnum(
    issues,
    raw.connector,
    ["510", "propietario"] as const,
    `${path}.connector`,
    "connector",
  );
  const tpd = requireEnum(issues, raw.tpd, TPD, `${path}.tpd`, "tpd");
  if (!batteryKind || !connector || !tpd) return null;
  const chargePort =
    raw.chargePort == null
      ? null
      : requireEnum(
          issues,
          raw.chargePort,
          ["USB-C", "Micro-USB"] as const,
          `${path}.chargePort`,
          "chargePort",
        );
  const cellType =
    raw.cellType == null
      ? null
      : requireEnum(
          issues,
          raw.cellType,
          ["18650", "21700"] as const,
          `${path}.cellType`,
          "cellType",
        );
  const displayKind =
    raw.displayKind == null
      ? null
      : requireEnum(
          issues,
          raw.displayKind,
          ["TFT", "Táctil", "HD", "LED", "RGB"] as const,
          `${path}.displayKind`,
          "displayKind",
        );
  return {
    ...base,
    domain: "device",
    batteryKind,
    batteryMah:
      nullableNumber(issues, raw.batteryMah ?? null, `${path}.batteryMah`, "batteryMah") ?? null,
    cellCount:
      nullableNumber(issues, raw.cellCount ?? null, `${path}.cellCount`, "cellCount") ?? null,
    cellType,
    chargePort,
    chargeAmps:
      nullableNumber(issues, raw.chargeAmps ?? null, `${path}.chargeAmps`, "chargeAmps") ?? null,
    chargeVolts:
      nullableNumber(issues, raw.chargeVolts ?? null, `${path}.chargeVolts`, "chargeVolts") ?? null,
    capacityMl:
      nullableNumber(issues, raw.capacityMl ?? null, `${path}.capacityMl`, "capacityMl") ?? null,
    capacityTpdMl:
      nullableNumber(issues, raw.capacityTpdMl ?? null, `${path}.capacityTpdMl`, "capacityTpdMl") ??
      null,
    heightMm: nullableNumber(issues, raw.heightMm ?? null, `${path}.heightMm`, "heightMm") ?? null,
    widthMm: nullableNumber(issues, raw.widthMm ?? null, `${path}.widthMm`, "widthMm") ?? null,
    depthMm: nullableNumber(issues, raw.depthMm ?? null, `${path}.depthMm`, "depthMm") ?? null,
    weightG: nullableNumber(issues, raw.weightG ?? null, `${path}.weightG`, "weightG") ?? null,
    displayKind,
    displaySizeIn:
      nullableNumber(issues, raw.displaySizeIn ?? null, `${path}.displaySizeIn`, "displaySizeIn") ??
      null,
    powerMinW:
      nullableNumber(issues, raw.powerMinW ?? null, `${path}.powerMinW`, "powerMinW") ?? null,
    powerMaxW:
      nullableNumber(issues, raw.powerMaxW ?? null, `${path}.powerMaxW`, "powerMaxW") ?? null,
    ohmMin: nullableNumber(issues, raw.ohmMin ?? null, `${path}.ohmMin`, "ohmMin") ?? null,
    ohmMax: nullableNumber(issues, raw.ohmMax ?? null, `${path}.ohmMax`, "ohmMax") ?? null,
    chipset: raw.chipset == null ? null : (asString(raw.chipset) ?? null),
    modes: stringArray(issues, raw.modes ?? [], `${path}.modes`, "modes"),
    connector,
    platformIds: stringArray(issues, raw.platformIds ?? [], `${path}.platformIds`, "platformIds"),
    kitPlatformIds: stringArray(
      issues,
      raw.kitPlatformIds ?? [],
      `${path}.kitPlatformIds`,
      "kitPlatformIds",
    ),
    materials: raw.materials == null ? null : (asString(raw.materials) ?? null),
    airflow: raw.airflow == null ? null : (asString(raw.airflow) ?? null),
    tpd,
    year: nullableNumber(issues, raw.year ?? null, `${path}.year`, "year") ?? null,
    draws: parseDraws(issues, raw.draws ?? [], `${path}.draws`),
  };
}

function parseCoil(
  issues: CatalogIssue[],
  raw: Record<string, unknown>,
  path: string,
): Coil | null {
  const base = parseBase(issues, raw, path);
  if (!base) return null;
  const ohms = requireNumber(issues, raw.ohms, `${path}.ohms`, "ohms");
  const connector = requireEnum(
    issues,
    raw.connector,
    ["510", "propietario"] as const,
    `${path}.connector`,
    "connector",
  );
  if (ohms == null || !connector) return null;
  if (typeof raw.refillable !== "boolean") {
    issue(issues, "missing_field", "refillable es obligatorio", `${path}.refillable`);
    return null;
  }
  const wireKind =
    raw.wireKind == null
      ? null
      : requireEnum(
          issues,
          raw.wireKind,
          ["malla", "doble-malla", "alambre"] as const,
          `${path}.wireKind`,
          "wireKind",
        );
  const build =
    raw.build == null
      ? null
      : requireEnum(
          issues,
          raw.build,
          ["malla", "doble-malla", "capsula"] as const,
          `${path}.build`,
          "build",
        );
  const tpd =
    raw.tpd === undefined ? undefined : requireEnum(issues, raw.tpd, TPD, `${path}.tpd`, "tpd");
  return {
    ...base,
    domain: "coil",
    platformIds: stringArray(issues, raw.platformIds ?? [], `${path}.platformIds`, "platformIds"),
    ohms,
    wattMin: nullableNumber(issues, raw.wattMin ?? null, `${path}.wattMin`, "wattMin") ?? null,
    wattMax: nullableNumber(issues, raw.wattMax ?? null, `${path}.wattMax`, "wattMax") ?? null,
    wireKind,
    wireMaterial: raw.wireMaterial == null ? null : (asString(raw.wireMaterial) ?? null),
    build,
    draws: parseDraws(issues, raw.draws ?? [], `${path}.draws`),
    connector,
    refillable: raw.refillable,
    packCount:
      nullableNumber(issues, raw.packCount ?? null, `${path}.packCount`, "packCount") ?? null,
    tpd: tpd ?? undefined,
  };
}

function parseVariation(
  issues: CatalogIssue[],
  raw: unknown,
  path: string,
): LiquidVariation | null {
  if (!isRecord(raw)) {
    issue(issues, "invalid_variation", "Cada variación debe ser un objeto", path);
    return null;
  }
  const id = requireString(issues, raw.id, `${path}.id`, "id");
  const label = requireString(issues, raw.label, `${path}.label`, "label");
  const fillVolumeMl = requireNumber(
    issues,
    raw.fillVolumeMl,
    `${path}.fillVolumeMl`,
    "fillVolumeMl",
  );
  const containerCapacityMl = requireNumber(
    issues,
    raw.containerCapacityMl,
    `${path}.containerCapacityMl`,
    "containerCapacityMl",
  );
  if (!id || !label || fillVolumeMl == null || containerCapacityMl == null) return null;
  const nicotine =
    raw.nicotineMgPerMl === undefined
      ? null
      : nullableNumber(issues, raw.nicotineMgPerMl, `${path}.nicotineMgPerMl`, "nicotineMgPerMl");
  return {
    id,
    label,
    fillVolumeMl,
    containerCapacityMl,
    preparedVolumeMl:
      nullableNumber(
        issues,
        raw.preparedVolumeMl,
        `${path}.preparedVolumeMl`,
        "preparedVolumeMl",
      ) ?? undefined,
    nicotineMgPerMl: nicotine ?? null,
    ratioVgPct:
      nullableNumber(issues, raw.ratioVgPct ?? null, `${path}.ratioVgPct`, "ratioVgPct") ?? null,
    ratioPgPct:
      nullableNumber(issues, raw.ratioPgPct ?? null, `${path}.ratioPgPct`, "ratioPgPct") ?? null,
    bottle: optionalString(raw.bottle) ?? undefined,
    tpd:
      raw.tpd === undefined
        ? undefined
        : (requireEnum(issues, raw.tpd, TPD, `${path}.tpd`, "tpd") ?? undefined),
    conflictNotes:
      raw.conflictNotes === undefined
        ? undefined
        : stringArray(issues, raw.conflictNotes, `${path}.conflictNotes`, "conflictNotes"),
    lineVariant: optionalString(raw.lineVariant) ?? undefined,
  };
}

function parseLiquid(
  issues: CatalogIssue[],
  raw: Record<string, unknown>,
  path: string,
): Liquid | null {
  const base = parseBase(issues, raw, path);
  if (!base) return null;
  const genreId = requireString(issues, raw.genreId, `${path}.genreId`, "genreId");
  const line = asString(raw.line);
  if (!genreId || line == null) {
    if (line == null) issue(issues, "missing_field", "line es obligatorio", `${path}.line`);
    return null;
  }
  if (!Array.isArray(raw.variations) || raw.variations.length === 0) {
    issue(issues, "missing_field", "variations debe tener al menos una fila", `${path}.variations`);
    return null;
  }
  const variations = raw.variations
    .map((entry, index) => parseVariation(issues, entry, `${path}.variations[${index}]`))
    .filter((entry): entry is LiquidVariation => entry != null);
  return {
    ...base,
    domain: "liquid",
    genreId,
    line,
    flavorIds: stringArray(issues, raw.flavorIds ?? [], `${path}.flavorIds`, "flavorIds"),
    draws: parseDraws(issues, raw.draws ?? [], `${path}.draws`),
    variations,
  };
}

function parsePart(
  issues: CatalogIssue[],
  raw: Record<string, unknown>,
  path: string,
): Part | null {
  const base = parseBase(issues, raw, path);
  if (!base) return null;
  const spec = requireString(issues, raw.spec, `${path}.spec`, "spec");
  const quantityNote = requireString(
    issues,
    raw.quantityNote,
    `${path}.quantityNote`,
    "quantityNote",
  );
  if (!spec || !quantityNote) return null;
  const fitsBattery =
    raw.fitsBattery == null
      ? null
      : requireEnum(
          issues,
          raw.fitsBattery,
          ["18650"] as const,
          `${path}.fitsBattery`,
          "fitsBattery",
        );
  const fitsConnector =
    raw.fitsConnector == null
      ? null
      : requireEnum(
          issues,
          raw.fitsConnector,
          ["510"] as const,
          `${path}.fitsConnector`,
          "fitsConnector",
        );
  return {
    ...base,
    domain: "part",
    fitsPlatformIds: stringArray(
      issues,
      raw.fitsPlatformIds ?? [],
      `${path}.fitsPlatformIds`,
      "fitsPlatformIds",
    ),
    fitsBattery,
    fitsConnector,
    spec,
    quantityNote,
    dripMm: nullableNumber(issues, raw.dripMm, `${path}.dripMm`, "dripMm") ?? undefined,
    chemistry: optionalString(raw.chemistry) ?? undefined,
    continuousAmps:
      nullableNumber(issues, raw.continuousAmps, `${path}.continuousAmps`, "continuousAmps") ??
      undefined,
  };
}

function parseItem(issues: CatalogIssue[], raw: unknown, path: string): CatalogItem | null {
  if (!isRecord(raw)) {
    issue(issues, "invalid_record", "El ítem debe ser un objeto", path);
    return null;
  }
  const domain = requireEnum(issues, raw.domain, DOMAINS, `${path}.domain`, "domain");
  if (!domain) return null;
  if (domain === "device") return parseDevice(issues, raw, path);
  if (domain === "coil") return parseCoil(issues, raw, path);
  if (domain === "liquid") return parseLiquid(issues, raw, path);
  return parsePart(issues, raw, path);
}

function parseEvidence(issues: CatalogIssue[], raw: unknown, path: string): FieldEvidence[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    issue(issues, "invalid_evidence", "fieldEvidence debe ser una lista", path);
    return [];
  }
  const rows: FieldEvidence[] = [];
  raw.forEach((entry, index) => {
    const entryPath = `${path}[${index}]`;
    if (!isRecord(entry)) {
      issue(issues, "invalid_evidence", "Cada evidencia debe ser un objeto", entryPath);
      return;
    }
    const field = requireString(issues, entry.field, `${entryPath}.field`, "field");
    const sourceId = requireString(issues, entry.sourceId, `${entryPath}.sourceId`, "sourceId");
    if (!field || !sourceId) return;
    rows.push({
      field,
      sourceId,
      sourceKind: (asString(entry.sourceKind) as FieldEvidence["sourceKind"]) ?? "archive",
      verification: (asString(entry.verification) as FieldEvidence["verification"]) ?? "unverified",
      nature: (asString(entry.nature) as FieldEvidence["nature"]) ?? "declared",
      consultedAt: entry.consultedAt == null ? null : asString(entry.consultedAt),
      locator: entry.locator == null ? null : asString(entry.locator),
      note: optionalString(entry.note) ?? undefined,
    });
  });
  return rows;
}

function parseCapturedAt(issues: CatalogIssue[], value: unknown, path: string): string | null {
  if (value == null) return null;
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) {
    issue(issues, "invalid_captured_at", "capturedAt debe ser ISO-8601 o null", path);
    return null;
  }
  return value;
}

export function parseCaptureBatch(input: unknown): {
  batch: CaptureBatch | null;
  issues: CatalogIssue[];
} {
  const issues: CatalogIssue[] = [];
  if (!isRecord(input)) {
    issue(issues, "invalid_batch", "El lote debe ser un objeto JSON", "$");
    return { batch: null, issues };
  }
  if (input.captureSchemaVersion !== CAPTURE_SCHEMA_VERSION) {
    issue(
      issues,
      "capture_schema_mismatch",
      `captureSchemaVersion debe ser ${CAPTURE_SCHEMA_VERSION}`,
      "$.captureSchemaVersion",
    );
  }
  if (input.catalogSchemaVersion !== SCHEMA_VERSION) {
    issue(
      issues,
      "catalog_schema_mismatch",
      `catalogSchemaVersion debe ser ${SCHEMA_VERSION}`,
      "$.catalogSchemaVersion",
    );
  }
  const capturedAt = parseCapturedAt(issues, input.capturedAt ?? null, "$.capturedAt");
  if (!Array.isArray(input.records)) {
    issue(issues, "missing_field", "records es obligatorio", "$.records");
    return { batch: null, issues };
  }
  const records: CaptureRecord[] = [];
  input.records.forEach((entry, index) => {
    const path = `$.records[${index}]`;
    if (!isRecord(entry)) {
      issue(issues, "invalid_record", "Cada registro debe ser un objeto", path);
      return;
    }
    const intent = requireEnum(issues, entry.intent, INTENTS, `${path}.intent`, "intent");
    const item = parseItem(issues, entry.item, `${path}.item`);
    const fieldEvidence = parseEvidence(issues, entry.fieldEvidence, `${path}.fieldEvidence`);
    for (const placeholderPath of unpublishedPlaceholderPaths(entry.item, `${path}.item`)) {
      issue(
        issues,
        "unpublished_placeholder",
        "Un hueco se guarda como null; no se persiste «Sin dato publicado»",
        placeholderPath,
      );
    }
    if (intent && item) records.push({ intent, item, fieldEvidence });
  });
  if (issues.some((row) => row.severity === "error") && records.length === 0) {
    return { batch: null, issues };
  }
  return {
    batch: {
      captureSchemaVersion: CAPTURE_SCHEMA_VERSION,
      catalogSchemaVersion: SCHEMA_VERSION,
      catalogRevision:
        input.catalogRevision == null
          ? null
          : ((asString(input.catalogRevision) as typeof CATALOG_REVISION | null) ?? null),
      capturedAt,
      operatorNote: input.operatorNote == null ? null : asString(input.operatorNote),
      records,
    },
    issues,
  };
}

function snapshotWith(
  snapshot: CatalogSnapshot,
  inserts: CatalogItem[],
  updates: CatalogItem[],
): CatalogSnapshot {
  const byId = new Map(updates.map((item) => [item.id, item]));
  const replace = <T extends CatalogItem>(rows: readonly T[]): T[] =>
    rows.map((row) => (byId.get(row.id) as T | undefined) ?? row);

  const next: CatalogSnapshot = {
    ...snapshot,
    devices: replace(snapshot.devices),
    coils: replace(snapshot.coils),
    liquids: replace(snapshot.liquids),
    parts: replace(snapshot.parts),
  };
  for (const item of inserts) {
    if (item.domain === "device") next.devices = [...next.devices, item];
    if (item.domain === "coil") next.coils = [...next.coils, item];
    if (item.domain === "liquid") next.liquids = [...next.liquids, item];
    if (item.domain === "part") next.parts = [...next.parts, item];
  }
  return next;
}

function indexCatalog(snapshot: CatalogSnapshot): {
  byId: Map<string, CatalogItem>;
  bySlug: Map<string, CatalogItem>;
  byArchive: Map<string, CatalogItem>;
} {
  const items = [...snapshot.devices, ...snapshot.coils, ...snapshot.liquids, ...snapshot.parts];
  return {
    byId: new Map(items.map((item) => [item.id, item])),
    bySlug: new Map(items.map((item) => [`${item.domain}:${item.slug}`, item])),
    byArchive: new Map(items.map((item) => [item.archiveId, item])),
  };
}

/**
 * Valida un lote y propone altas/actualizaciones. No muta archivos del catálogo.
 */
export function integrateCapture(
  input: unknown,
  snapshot: CatalogSnapshot = defaultSnapshot(),
): CaptureResult {
  const parsed = parseCaptureBatch(input);
  const issues = [...parsed.issues];
  const inserts: CatalogItem[] = [];
  const updates: CatalogItem[] = [];
  if (!parsed.batch) {
    return { ok: false, issues, batch: null, inserts, updates };
  }

  const index = indexCatalog(snapshot);
  const seenIds = new Set<string>();
  for (const [offset, record] of parsed.batch.records.entries()) {
    const path = `$.records[${offset}]`;
    const { item, intent } = record;
    if (seenIds.has(item.id)) {
      issue(issues, "duplicate_id", `ID repetido en el lote: ${item.id}`, `${path}.item.id`);
    }
    seenIds.add(item.id);

    if (intent === "alta" && item.sources.length === 0) {
      issue(
        issues,
        "missing_source",
        "Un alta exige al menos una fuente con URL",
        `${path}.item.sources`,
      );
    }
    if (intent === "actualizacion" && item.sources.length === 0) {
      issue(
        issues,
        "missing_source",
        "La ficha publicada no tiene fuente; no se inventa una URL",
        `${path}.item.sources`,
        "warning",
      );
    }

    const existing = index.byId.get(item.id);
    const withdrawn = withdrawnRecords.find(
      (row) =>
        row.item.id === item.id ||
        row.item.slug === item.slug ||
        row.item.archiveId === item.archiveId,
    );
    if (withdrawn) {
      issue(
        issues,
        "record_withdrawn",
        `Ficha retirada por falta de URL de fuente: ${withdrawn.item.slug}`,
        `${path}.item.slug`,
      );
    }
    if (intent === "alta") {
      if (existing) {
        issue(issues, "id_exists", `El id ya está en catálogo: ${item.id}`, `${path}.item.id`);
      }
      const slugHit = index.bySlug.get(`${item.domain}:${item.slug}`);
      if (slugHit) {
        issue(
          issues,
          "slug_exists",
          `El slug ya está en catálogo: ${item.slug}`,
          `${path}.item.slug`,
        );
      }
      const archiveHit = index.byArchive.get(item.archiveId);
      if (archiveHit) {
        issue(
          issues,
          "archive_id_exists",
          `El archiveId ya está en catálogo: ${item.archiveId}`,
          `${path}.item.archiveId`,
        );
      }
      inserts.push(item);
    } else {
      if (!existing) {
        issue(issues, "id_missing", `No hay ficha que actualizar: ${item.id}`, `${path}.item.id`);
      } else if (existing.domain !== item.domain) {
        issue(
          issues,
          "domain_mismatch",
          "La actualización no puede cambiar de dominio",
          `${path}.item.domain`,
        );
      } else if (existing.archiveId !== item.archiveId) {
        issue(
          issues,
          "archive_id_immutable",
          "archiveId es identificador estable; no se reasigna en una actualización",
          `${path}.item.archiveId`,
        );
      }
      updates.push(item);
    }
  }

  const merged = snapshotWith(snapshot, inserts, updates);
  issues.push(...validateCatalog(merged));

  const ok = catalogErrorsFrom(issues).length === 0;
  return { ok, issues, batch: parsed.batch, inserts, updates };
}

function catalogErrorsFrom(issues: CatalogIssue[]): CatalogIssue[] {
  return issues.filter((row) => row.severity === "error");
}

export function captureErrors(result: CaptureResult): CatalogIssue[] {
  return catalogErrorsFrom(result.issues);
}

/** Huecos de procedencia del catálogo publicado; no bloquea el runtime. */
export function auditPublishedProvenance(
  snapshot: CatalogSnapshot = defaultSnapshot(),
): CatalogIssue[] {
  const issues: CatalogIssue[] = [];
  const items = [...snapshot.devices, ...snapshot.coils, ...snapshot.liquids, ...snapshot.parts];
  for (const item of items) {
    if (item.sources.length === 0) {
      issue(
        issues,
        "published_missing_source",
        "Ficha publicada sin URL de fuente",
        `${item.domain}/${item.slug}`,
        "warning",
      );
    }
  }
  issues.push(...catalogErrors(snapshot).map((row) => ({ ...row })));
  return issues;
}
