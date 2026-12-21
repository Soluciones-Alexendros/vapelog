import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { exitCodeFor, runHarness } from "./harness.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

test("operator solo emite not_applicable", () => {
  const results = runHarness("operator");
  assert.ok(results.length >= 3);
  assert.ok(results.every((r) => r.status === "not_applicable"));
  assert.equal(exitCodeFor(results, "operator"), 0);
});

test("deployed sin URL queda blocked y exit 2", () => {
  const prevUrl = process.env.POSTDEPLOY_URL;
  const prevSha = process.env.EXPECTED_COMMIT;
  delete process.env.POSTDEPLOY_URL;
  delete process.env.EXPECTED_COMMIT;
  try {
    const results = runHarness("deployed");
    assert.ok(results.some((r) => r.id === "postdeploy" && r.status === "blocked"));
    assert.equal(exitCodeFor(results, "deployed"), 2);
  } finally {
    if (prevUrl !== undefined) process.env.POSTDEPLOY_URL = prevUrl;
    if (prevSha !== undefined) process.env.EXPECTED_COMMIT = prevSha;
  }
});

test("perfil desconocido falla", () => {
  const results = runHarness("nope");
  assert.ok(results.some((r) => r.status === "failed"));
  assert.equal(exitCodeFor(results, "nope"), 1);
});

test("exitCodeFor: blocked en local no cambia el código; failed gana", () => {
  assert.equal(exitCodeFor([{ id: "x", status: "blocked", cause: "x" }], "local"), 0);
  assert.equal(
    exitCodeFor(
      [
        { id: "x", status: "blocked", cause: "x" },
        { id: "y", status: "failed", cause: "y" },
      ],
      "full",
    ),
    1,
  );
});

test("CLI operator emite JSON y sale 0", () => {
  const r = spawnSync(process.execPath, [join(ROOT, "scripts/harness.mjs"), "operator"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /"profile":"operator"/);
  assert.match(r.stdout, /"exit":0/);
});
