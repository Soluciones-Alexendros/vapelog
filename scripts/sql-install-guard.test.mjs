import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = join(ROOT, "scripts/sql-install.mjs");

test("sql-install exige DATABASE_URL", () => {
  const env = { ...process.env };
  delete env.DATABASE_URL;
  const r = spawnSync(process.execPath, [SCRIPT], { cwd: ROOT, encoding: "utf8", env });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /DATABASE_URL es obligatorio/);
});

test("sql-install rechaza una URL que no es postgres", () => {
  const r = spawnSync(process.execPath, [SCRIPT], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, DATABASE_URL: "https://example.test/db" },
  });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /URL postgres/);
});
