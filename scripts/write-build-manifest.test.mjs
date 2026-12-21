import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { buildManifest } from "./write-build-manifest.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

test("buildManifest publica identidad sin secretos y acepta overrides", () => {
  const manifest = buildManifest({ commit: "abc123", generatedAt: "2026-10-17T00:00:00.000Z" });
  assert.equal(manifest.commit, "abc123");
  assert.equal(typeof manifest.version, "string");
  assert.equal(typeof manifest.schemaVersion, "string");
  assert.equal(typeof manifest.catalogRevision, "string");
  assert.match(manifest.lockfileSha256, /^[0-9a-f]{64}$/);
  assert.equal(manifest.generatedAt, "2026-10-17T00:00:00.000Z");
});

test("CLI write-build-manifest escribe public/build-manifest.json", () => {
  const r = spawnSync(process.execPath, [join(ROOT, "scripts/write-build-manifest.mjs")], {
    cwd: ROOT,
    encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stderr);
  const written = JSON.parse(readFileSync(join(ROOT, "public/build-manifest.json"), "utf8"));
  assert.equal(typeof written.version, "string");
  assert.match(written.lockfileSha256, /^[0-9a-f]{64}$/);
});
