import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { promisify } from "node:util";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { checkPostdeploy, PRODUCTION_HOST, safeUrlForLog } from "./postdeploy-check.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = join(ROOT, "scripts", "postdeploy-check.mjs");
const execFileAsync = promisify(execFile);

const goodManifest = {
  commit: "abc123deadbeef",
  version: "0.13.0",
  schemaVersion: "1.4.0",
  catalogRevision: "2026-10-17.entidades-fisicas",
  lockfileSha256: "ff".repeat(32),
};

/**
 * @param {{ status: number, body?: object, headers?: Record<string, string> }} spec
 */
function mockFetch(spec) {
  /** @type {typeof fetch} */
  return async () =>
    /** @type {Response} */ ({
      ok: spec.status >= 200 && spec.status < 300,
      status: spec.status,
      headers: {
        get: (name) => spec.headers?.[name.toLowerCase()] ?? null,
      },
      json: async () => spec.body,
    });
}

test("postdeploy OK con SHA coincidente", async () => {
  const result = await checkPostdeploy({
    base: "https://preview.example.test",
    expected: goodManifest.commit,
    fetchImpl: mockFetch({ status: 200, body: goodManifest }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.commit, goodManifest.commit);
});

test("postdeploy falla con SHA antiguo aunque HTTP 200", async () => {
  await assert.rejects(
    () =>
      checkPostdeploy({
        base: "https://preview.example.test",
        expected: goodManifest.commit,
        fetchImpl: mockFetch({ status: 200, body: { ...goodManifest, commit: "oldsha000" } }),
      }),
    /SHA desplegado oldsha000 ≠ esperado/,
  );
});

test("postdeploy falla ante redirect al canónico de producción", async () => {
  await assert.rejects(
    () =>
      checkPostdeploy({
        base: "https://preview.example.test",
        expected: goodManifest.commit,
        fetchImpl: mockFetch({
          status: 308,
          headers: { location: `https://${PRODUCTION_HOST}/build-manifest.json` },
        }),
      }),
    /redirect 308 a host no Preview/,
  );
});

test("postdeploy CLI exit 2 sin variables", () => {
  const r = spawnSync(process.execPath, [SCRIPT], {
    encoding: "utf8",
    env: { ...process.env, POSTDEPLOY_URL: "", EXPECTED_COMMIT: "" },
    cwd: ROOT,
  });
  assert.equal(r.status, 2);
});

test("safeUrlForLog recorta secretos de query y tolera URL inválida", () => {
  assert.equal(
    safeUrlForLog("https://preview.example.test/build-manifest.json?token=abc#x"),
    "https://preview.example.test/build-manifest.json",
  );
  assert.equal(safeUrlForLog(":::"), "[url-inválida]");
});

test("postdeploy cubre fetch fallido, HTTP no OK, manifiesto inválido y redirect mismo host", async () => {
  await assert.rejects(
    () =>
      checkPostdeploy({
        base: "https://preview.example.test",
        expected: goodManifest.commit,
        fetchImpl: async () => {
          throw new Error("network down");
        },
      }),
    /fetch falló/,
  );

  await assert.rejects(
    () =>
      checkPostdeploy({
        base: "https://preview.example.test",
        expected: goodManifest.commit,
        fetchImpl: mockFetch({ status: 503 }),
      }),
    /Manifiesto no disponible: 503/,
  );

  await assert.rejects(
    () =>
      checkPostdeploy({
        base: "https://preview.example.test",
        expected: goodManifest.commit,
        fetchImpl: mockFetch({ status: 200, body: { commit: goodManifest.commit } }),
      }),
    /estructuralmente inválido/,
  );

  await assert.rejects(
    () =>
      checkPostdeploy({
        base: "https://preview.example.test",
        expected: goodManifest.commit,
        fetchImpl: mockFetch({
          status: 307,
          headers: { location: "https://preview.example.test/other" },
        }),
      }),
    /redirect inesperado/,
  );

  await assert.rejects(
    () =>
      checkPostdeploy({
        base: "https://preview.example.test",
        expected: goodManifest.commit,
        fetchImpl: mockFetch({
          status: 302,
          headers: { location: "http://[::invalid" },
        }),
      }),
    /redirect/,
  );
});

test("postdeploy CLI cubre éxito y manifiesto discordante", async () => {
  const server = createServer((req, res) => {
    if (req.url === "/build-manifest.json") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(goodManifest));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  try {
    const ok = await execFileAsync(process.execPath, [SCRIPT], {
      encoding: "utf8",
      cwd: ROOT,
      env: {
        ...process.env,
        POSTDEPLOY_URL: `http://127.0.0.1:${port}`,
        EXPECTED_COMMIT: goodManifest.commit,
      },
    });
    assert.match(ok.stdout, /"ok": true/);

    await assert.rejects(
      () =>
        execFileAsync(process.execPath, [SCRIPT], {
          encoding: "utf8",
          cwd: ROOT,
          env: {
            ...process.env,
            POSTDEPLOY_URL: `http://127.0.0.1:${port}`,
            EXPECTED_COMMIT: "otro-sha",
          },
        }),
      (err) => {
        assert.equal(err.code, 1);
        assert.match(String(err.stderr), /SHA desplegado/);
        return true;
      },
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
