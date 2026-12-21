import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkManifest, expectedFromRepo, validateManifestStructure } from "./check-manifest.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

const base = {
  commit: "abc123",
  version: "0.12.0",
  lockfileSha256: "deadbeef",
  schemaVersion: "1.3.0",
  catalogRevision: "2026-10-16.normalizacion",
};

test("acepta manifiesto alineado", () => {
  const { ok, mismatches } = checkManifest(base, {
    commit: "abc123",
    version: "0.12.0",
    lockfileSha256: "deadbeef",
    schemaVersion: "1.3.0",
    catalogRevision: "2026-10-16.normalizacion",
  });
  assert.equal(ok, true);
  assert.deepEqual(mismatches, []);
});

test("rechaza SHA distinto", () => {
  const { ok, mismatches } = checkManifest(base, { commit: "fff" });
  assert.equal(ok, false);
  assert.ok(mismatches.some((m) => m.startsWith("commit:")));
});

test("rechaza lockfile distinto", () => {
  const { ok } = checkManifest(base, { lockfileSha256: "otro" });
  assert.equal(ok, false);
});

test("rechaza estructura incompleta", () => {
  const { ok, mismatches } = validateManifestStructure({ commit: "x" });
  assert.equal(ok, false);
  assert.ok(mismatches.some((m) => /version: ausente/.test(m)));
});

test("rechaza JSON no objeto", () => {
  assert.equal(validateManifestStructure(null).ok, false);
  assert.equal(validateManifestStructure([]).ok, false);
});

test("rechaza schemaVersion o catalogRevision distintos cuando se esperan", () => {
  assert.equal(checkManifest(base, { schemaVersion: "9.9.9" }).ok, false);
  assert.equal(checkManifest(base, { catalogRevision: "otra" }).ok, false);
});

test("expectedFromRepo lee versión, lockfile y revisiones del árbol", () => {
  const expected = expectedFromRepo(ROOT);
  assert.equal(typeof expected.version, "string");
  assert.match(expected.lockfileSha256, /^[0-9a-f]{64}$/);
  assert.equal(typeof expected.schemaVersion, "string");
  assert.equal(typeof expected.catalogRevision, "string");
});

test("CLI check-manifest acepta el manifiesto generado o falla si falta", () => {
  const missing = spawnSync(
    process.execPath,
    [join(ROOT, "scripts/check-manifest.mjs"), join(tmpdir(), "no-manifest.json")],
    {
      cwd: ROOT,
      encoding: "utf8",
    },
  );
  assert.equal(missing.status, 2);

  const dir = mkdtempSync(join(tmpdir(), "manifest-"));
  try {
    const path = join(dir, "build-manifest.json");
    writeFileSync(path, JSON.stringify({ commit: "x" }));
    const bad = spawnSync(process.execPath, [join(ROOT, "scripts/check-manifest.mjs"), path], {
      cwd: ROOT,
      encoding: "utf8",
    });
    assert.equal(bad.status, 1);

    const expected = expectedFromRepo(ROOT);
    writeFileSync(
      path,
      JSON.stringify({
        commit: expected.commit ?? "local",
        version: expected.version,
        lockfileSha256: expected.lockfileSha256,
        schemaVersion: expected.schemaVersion,
        catalogRevision: expected.catalogRevision,
      }),
    );
    const ok = spawnSync(process.execPath, [join(ROOT, "scripts/check-manifest.mjs"), path], {
      cwd: ROOT,
      encoding: "utf8",
      env: expected.commit ? process.env : { ...process.env, EXPECTED_COMMIT: "local" },
    });
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /check-manifest: OK/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
