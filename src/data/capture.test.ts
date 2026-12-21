import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { coils, devices, liquids, parts } from "./catalog.ts";
import {
  CAPTURE_SCHEMA_VERSION,
  auditPublishedProvenance,
  integrateCapture,
  parseCaptureBatch,
} from "./capture.ts";
import { exportCatalog } from "./catalog-export.ts";
import { catalogSources, sourceIdFromUrl } from "./source-registry.ts";
import { CATALOG_REVISION, SCHEMA_VERSION } from "./types.ts";
import {
  isUnpublishedPlaceholder,
  storedText,
  unpublishedPlaceholderPaths,
} from "./unpublished.ts";

function altaPart(overrides: Record<string, unknown> = {}) {
  return {
    captureSchemaVersion: CAPTURE_SCHEMA_VERSION,
    catalogSchemaVersion: SCHEMA_VERSION,
    catalogRevision: CATALOG_REVISION,
    capturedAt: "2026-12-21T12:00:00Z",
    operatorNote: null,
    records: [
      {
        intent: "alta",
        item: {
          domain: "part",
          id: "fixture-part-captura",
          slug: "fixture-part-captura",
          archiveId: "A510-PART-FIXTURE-CAPTURA",
          brandId: "especificacion",
          name: "Pieza fixture",
          familyId: "boquilla",
          summary: "Fixture de captura; no es ficha de producto.",
          confidence: "ficha",
          sources: [{ label: "Fixture", url: "https://example.invalid/fixture" }],
          caveats: [],
          tags: [],
          status: "referenciado",
          fitsPlatformIds: [],
          fitsBattery: null,
          fitsConnector: "510",
          spec: "Fixture",
          quantityNote: "1",
          dripMm: null,
          ...overrides,
        },
      },
    ],
  };
}

describe("unpublished", () => {
  it("detecta marcadores y no trata un número como hueco", () => {
    assert.equal(isUnpublishedPlaceholder("Sin dato publicado"), true);
    assert.equal(isUnpublishedPlaceholder("No publicada"), true);
    assert.equal(isUnpublishedPlaceholder("AXON"), false);
    assert.deepEqual(unpublishedPlaceholderPaths({ year: "Sin dato publicado" }), ["$.year"]);
    assert.equal(storedText("Sin dato publicado"), null);
    assert.equal(storedText("  AXON  "), "AXON");
  });
});

describe("source registry", () => {
  it("deriva ids estables y no inventa fechas", () => {
    const sources = catalogSources([...devices, ...parts]);
    assert.ok(sources.length > 0);
    const first = sources[0]!;
    assert.equal(first.id, sourceIdFromUrl(first.url));
    const unlabeled = sources.find(
      (source) => !/consultado\s+\d{4}-\d{2}-\d{2}/i.test(source.label),
    );
    if (unlabeled) assert.equal(unlabeled.consultedAt, null);
  });
});

describe("capture", () => {
  it("acepta un alta con fuente y null en huecos", () => {
    const result = integrateCapture(altaPart());
    assert.equal(result.ok, true, result.issues.map((issue) => issue.code).join(","));
    assert.equal(result.inserts.length, 1);
  });

  it("rechaza persistir «Sin dato publicado»", () => {
    const result = integrateCapture(altaPart({ spec: "Sin dato publicado" }));
    assert.equal(result.ok, false);
    assert.ok(result.issues.some((issue) => issue.code === "unpublished_placeholder"));
  });

  it("rechaza un alta sin fuente", () => {
    const result = integrateCapture(altaPart({ sources: [] }));
    assert.equal(result.ok, false);
    assert.ok(result.issues.some((issue) => issue.code === "missing_source"));
  });

  it("rechaza reutilizar un archiveId publicado", () => {
    const published = parts[0]!;
    const result = integrateCapture(altaPart({ archiveId: published.archiveId }));
    assert.equal(result.ok, false);
    assert.ok(result.issues.some((issue) => issue.code === "archive_id_exists"));
  });

  it("parsea un lote con schema incorrecto", () => {
    const parsed = parseCaptureBatch({ ...altaPart(), catalogSchemaVersion: "0.0.0" });
    assert.ok(parsed.issues.some((issue) => issue.code === "catalog_schema_mismatch"));
  });

  it("acepta actualización de fichas publicadas sin reescribir archiveId", () => {
    for (const item of [devices[0]!, coils[0]!, liquids[0]!, parts[0]!]) {
      const result = integrateCapture({
        captureSchemaVersion: CAPTURE_SCHEMA_VERSION,
        catalogSchemaVersion: SCHEMA_VERSION,
        catalogRevision: CATALOG_REVISION,
        capturedAt: null,
        operatorNote: null,
        records: [{ intent: "actualizacion", item }],
      });
      assert.equal(
        result.ok,
        true,
        `${item.slug}: ${result.issues.map((issue) => `${issue.code}:${issue.message}`).join(",")}`,
      );
    }
  });

  it("rechaza reasignar archiveId en una actualización", () => {
    const item = { ...devices[0]!, archiveId: "A510-DEV-REASSIGNED" };
    const result = integrateCapture({
      captureSchemaVersion: CAPTURE_SCHEMA_VERSION,
      catalogSchemaVersion: SCHEMA_VERSION,
      catalogRevision: null,
      capturedAt: null,
      operatorNote: null,
      records: [{ intent: "actualizacion", item }],
    });
    assert.equal(result.ok, false);
    assert.ok(result.issues.some((issue) => issue.code === "archive_id_immutable"));
  });
});

describe("export and provenance audit", () => {
  it("exporta versiones y recuentos del catálogo publicado", () => {
    const snapshot = exportCatalog();
    assert.equal(snapshot.schemaVersion, SCHEMA_VERSION);
    assert.equal(snapshot.catalogRevision, CATALOG_REVISION);
    assert.equal(snapshot.records.devices.length, devices.length);
    assert.equal(snapshot.records.parts.length, parts.length);
    assert.equal(
      snapshot.photos.length,
      devices.length +
        snapshot.records.coils.length +
        snapshot.records.liquids.length +
        parts.length,
    );
  });

  it("lista fichas publicadas sin fuente sin inventar URLs", () => {
    const warnings = auditPublishedProvenance().filter(
      (issue) => issue.code === "published_missing_source",
    );
    assert.equal(warnings.length, 0);
  });
});
