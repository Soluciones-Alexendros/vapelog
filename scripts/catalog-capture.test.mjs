import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

describe("catalog-capture CLI", () => {
  it("falla sin argumento", () => {
    const result = spawnSync(process.execPath, ["scripts/catalog-capture.mjs"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    assert.equal(result.status, 2);
  });

  it("acepta un lote mínimo de alta", async () => {
    const dir = await mkdtemp(join(tmpdir(), "vapelog-capture-"));
    const file = join(dir, "lote.json");
    await writeFile(
      file,
      JSON.stringify({
        captureSchemaVersion: "1.0.0",
        catalogSchemaVersion: "1.5.0",
        catalogRevision: null,
        capturedAt: "2026-12-21T00:00:00Z",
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
            },
          },
        ],
      }),
    );
    const result = spawnSync(
      process.execPath,
      ["--experimental-strip-types", "scripts/catalog-capture.mjs", file],
      { cwd: ROOT, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
  });

  it("rechaza un lote con schema de catálogo distinto", async () => {
    const dir = await mkdtemp(join(tmpdir(), "vapelog-capture-bad-"));
    const file = join(dir, "lote.json");
    await writeFile(
      file,
      JSON.stringify({
        captureSchemaVersion: "1.0.0",
        catalogSchemaVersion: "0.0.0",
        capturedAt: null,
        records: [],
      }),
    );
    const result = spawnSync(
      process.execPath,
      ["--experimental-strip-types", "scripts/catalog-capture.mjs", file],
      { cwd: ROOT, encoding: "utf8" },
    );
    assert.equal(result.status, 1);
  });
});
