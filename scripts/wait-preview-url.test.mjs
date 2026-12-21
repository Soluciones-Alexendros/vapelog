import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  PRODUCTION_HOST,
  detectVercelRateLimit,
  isTransientGithubError,
  isVercelSsoHost,
  pickPreviewUrl,
  probePreviewReady,
  protectionBypassHeaders,
  stripUrlForLog,
} from "./wait-preview-url.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

test("pickPreviewUrl ignora producción y entornos no Preview", () => {
  assert.equal(
    pickPreviewUrl([
      {
        state: "success",
        environment: "Production",
        environment_url: `https://${PRODUCTION_HOST}`,
        created_at: "2026-10-30T10:00:00Z",
      },
      {
        state: "success",
        environment: "Preview",
        environment_url: "https://vapelog-git-feat-xxx.vercel.app",
        created_at: "2026-10-30T11:00:00Z",
      },
    ]),
    "https://vapelog-git-feat-xxx.vercel.app",
  );
  assert.equal(
    pickPreviewUrl([
      {
        state: "success",
        environment: "Production",
        environment_url: `https://${PRODUCTION_HOST}`,
      },
    ]),
    null,
  );
});

test("probePreviewReady exige manifesto del SHA", async () => {
  /** @type {typeof fetch} */
  const fetchImpl = async (input) => {
    const url = String(input);
    if (url.endsWith("/build-manifest.json")) {
      return /** @type {Response} */ ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({ commit: "sha-correcto" }),
      });
    }
    return /** @type {Response} */ ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({}),
    });
  };
  await probePreviewReady("https://preview.example.test", "sha-correcto", { fetchImpl });
  await assert.rejects(
    () => probePreviewReady("https://preview.example.test", "otro", { fetchImpl }),
    /manifiesto commit/,
  );
});

test("probePreviewReady falla ante redirect al canónico", async () => {
  /** @type {typeof fetch} */
  const fetchImpl = async () =>
    /** @type {Response} */ ({
      ok: false,
      status: 308,
      headers: {
        get: (n) => (n.toLowerCase() === "location" ? `https://${PRODUCTION_HOST}/` : null),
      },
      json: async () => ({}),
    });
  await assert.rejects(
    () => probePreviewReady("https://preview.example.test", "sha", { fetchImpl }),
    /redirige a host no Preview/,
  );
});

test("probePreviewReady diagnostica SSO de Deployment Protection", async () => {
  /** @type {typeof fetch} */
  const fetchImpl = async () =>
    /** @type {Response} */ ({
      ok: false,
      status: 302,
      headers: {
        get: (n) =>
          n.toLowerCase() === "location"
            ? "https://vercel.com/sso-api?url=https%3A%2F%2Fpreview.example.test%2F"
            : null,
      },
      json: async () => ({}),
    });
  await assert.rejects(
    () => probePreviewReady("https://preview.example.test", "sha", { fetchImpl }),
    /SSO Vercel|VERCEL_AUTOMATION_BYPASS_SECRET/,
  );
});

/** @returns {typeof fetch} */
function ssoFetch(status = 302) {
  return async () =>
    /** @type {Response} */ ({
      ok: false,
      status,
      headers: {
        get: (n) =>
          n.toLowerCase() === "location" && status >= 300 && status < 400
            ? "https://vercel.com/sso-api?url=https%3A%2F%2Fpreview.example.test%2F"
            : null,
      },
      json: async () => ({}),
    });
}

test("probePreviewReady distingue secreto ausente de secreto inválido (302 SSO)", async () => {
  await assert.rejects(
    () =>
      probePreviewReady("https://preview.example.test", "sha", {
        fetchImpl: ssoFetch(302),
        bypassHeaders: {},
      }),
    (err) => err.code === "NO_BYPASS_SECRET" && /\[NO_BYPASS_SECRET\]/.test(err.message),
  );
  await assert.rejects(
    () =>
      probePreviewReady("https://preview.example.test", "sha", {
        fetchImpl: ssoFetch(302),
        bypassHeaders: { "x-vercel-protection-bypass": "caducado" },
      }),
    (err) => err.code === "BYPASS_INVALID" && /rotado/.test(err.message),
  );
});

test("probePreviewReady distingue secreto ausente de secreto inválido (403)", async () => {
  await assert.rejects(
    () =>
      probePreviewReady("https://preview.example.test", "sha", {
        fetchImpl: ssoFetch(403),
        bypassHeaders: {},
      }),
    (err) => err.code === "NO_BYPASS_SECRET" && err.fatal === true,
  );
  await assert.rejects(
    () =>
      probePreviewReady("https://preview.example.test", "sha", {
        fetchImpl: ssoFetch(401),
        bypassHeaders: { "x-vercel-protection-bypass": "caducado" },
      }),
    (err) => err.code === "BYPASS_INVALID" && err.fatal === true,
  );
});

test("protectionBypassHeaders y isVercelSsoHost", () => {
  assert.deepEqual(protectionBypassHeaders({}), {});
  assert.deepEqual(protectionBypassHeaders({ VERCEL_AUTOMATION_BYPASS_SECRET: "  tok  " }), {
    "x-vercel-protection-bypass": "tok",
    "x-vercel-set-bypass-cookie": "true",
  });
  assert.equal(isVercelSsoHost("vercel.com"), true);
  assert.equal(isVercelSsoHost("vapelog-xxx.vercel.app"), false);
});

test("detectVercelRateLimit", () => {
  assert.equal(
    detectVercelRateLimit(
      {
        check_runs: [
          {
            name: "Vercel",
            output: { title: "Deployment rate limited — upgradeToPro=build-rate-limit" },
          },
        ],
      },
      { statuses: [] },
    ),
    true,
  );
  assert.equal(detectVercelRateLimit({ check_runs: [] }, { statuses: [] }), false);
});

test("isTransientGithubError reconoce 5xx y red", () => {
  assert.equal(isTransientGithubError(new Error("GitHub 500 /repos/x/status: ")), true);
  assert.equal(isTransientGithubError(new Error("GitHub 429 /repos/x/status: ")), true);
  assert.equal(isTransientGithubError(new Error("GitHub 404 /repos/x/status: ")), false);
  assert.equal(isTransientGithubError(new Error("fetch failed")), true);
});

test("protectionBypassHeaders puede omitir la cookie de bypass (probe)", () => {
  assert.deepEqual(
    protectionBypassHeaders({ VERCEL_AUTOMATION_BYPASS_SECRET: "tok" }, { setCookie: false }),
    { "x-vercel-protection-bypass": "tok" },
  );
});

test("probePreviewReady sigue un 3xx al mismo host una sola vez", async () => {
  const calls = [];
  /** @type {typeof fetch} */
  const fetchImpl = async (input) => {
    const url = String(input);
    calls.push(url);
    if (calls.length === 1) {
      return /** @type {Response} */ ({
        ok: false,
        status: 307,
        headers: {
          get: (n) => (n.toLowerCase() === "location" ? "https://preview.example.test/" : null),
        },
        json: async () => ({}),
      });
    }
    if (url.endsWith("/build-manifest.json")) {
      return /** @type {Response} */ ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({ commit: "sha-ok" }),
      });
    }
    return /** @type {Response} */ ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({}),
    });
  };
  const url = await probePreviewReady("https://preview.example.test", "sha-ok", {
    fetchImpl,
    bypassHeaders: {},
  });
  assert.equal(url, "https://preview.example.test");
  assert.deepEqual(calls, [
    "https://preview.example.test",
    "https://preview.example.test/",
    "https://preview.example.test/build-manifest.json",
  ]);
});

test("stripUrlForLog quita query y hash; URL inválida no se filtra en claro", () => {
  assert.equal(
    stripUrlForLog("https://preview.example.test/path?token=secreto#frag"),
    "https://preview.example.test/path",
  );
  assert.equal(stripUrlForLog("no-es-url"), "[url-inválida]");
});

test("pickPreviewUrl ignora URL de preview malformada y usa target_url", () => {
  assert.equal(
    pickPreviewUrl([
      {
        state: "success",
        environment: "Preview",
        environment_url: "://roto",
        created_at: "2026-10-30T12:00:00Z",
      },
      {
        state: "success",
        environment: "Preview",
        target_url: "https://vapelog-git-feat-xxx.vercel.app/",
        created_at: "2026-10-30T11:00:00Z",
      },
    ]),
    "https://vapelog-git-feat-xxx.vercel.app",
  );
});

test("detectVercelRateLimit lee statuses combinados", () => {
  assert.equal(
    detectVercelRateLimit(
      { check_runs: [] },
      {
        statuses: [
          {
            context: "Vercel",
            description: "rate limit exceeded",
            target_url: "https://vercel.com",
          },
        ],
      },
    ),
    true,
  );
});

test("probePreviewReady cubre HTTP no OK, manifiesto 404 y redirect de manifiesto", async () => {
  await assert.rejects(
    () =>
      probePreviewReady("https://preview.example.test", "sha", {
        fetchImpl: async () =>
          /** @type {Response} */ ({
            ok: false,
            status: 500,
            headers: { get: () => null },
            json: async () => ({}),
          }),
        bypassHeaders: {},
      }),
    /Preview HTTP 500/,
  );

  await assert.rejects(
    () =>
      probePreviewReady("https://preview.example.test", "sha", {
        fetchImpl: async (input) => {
          const url = String(input);
          if (url.endsWith("/build-manifest.json")) {
            return /** @type {Response} */ ({
              ok: false,
              status: 404,
              headers: { get: () => null },
              json: async () => ({}),
            });
          }
          return /** @type {Response} */ ({
            ok: true,
            status: 200,
            headers: { get: () => null },
            json: async () => ({}),
          });
        },
        bypassHeaders: {},
      }),
    /build-manifest.json HTTP 404/,
  );

  await assert.rejects(
    () =>
      probePreviewReady("https://preview.example.test", "sha", {
        fetchImpl: async (input) => {
          const url = String(input);
          if (url.endsWith("/build-manifest.json")) {
            return /** @type {Response} */ ({
              ok: false,
              status: 302,
              headers: { get: () => "https://preview.example.test/login" },
              json: async () => ({}),
            });
          }
          return /** @type {Response} */ ({
            ok: true,
            status: 200,
            headers: { get: () => null },
            json: async () => ({}),
          });
        },
        bypassHeaders: {},
      }),
    /build-manifest.json redirige/,
  );
});

test("probePreviewReady trata location ilegible como host vacío", async () => {
  await assert.rejects(
    () =>
      probePreviewReady("https://preview.example.test", "sha", {
        fetchImpl: async () =>
          /** @type {Response} */ ({
            ok: false,
            status: 302,
            headers: { get: () => "http://[::invalid" },
            json: async () => ({}),
          }),
        bypassHeaders: {},
      }),
    /redirige a host no Preview|redirect/,
  );
});

test("CLI wait-preview-url sale 2 sin SHA, repo o token", () => {
  const env = { ...process.env };
  delete env.GITHUB_REPOSITORY;
  delete env.GH_TOKEN;
  delete env.GITHUB_TOKEN;
  const r = spawnSync(process.execPath, [join(ROOT, "scripts/wait-preview-url.mjs")], {
    cwd: ROOT,
    encoding: "utf8",
    env,
  });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Uso:/);
});

test("probePreviewReady falla si el 3xx al mismo host se repite", async () => {
  /** @type {typeof fetch} */
  const fetchImpl = async () =>
    /** @type {Response} */ ({
      ok: false,
      status: 307,
      headers: {
        get: (n) => (n.toLowerCase() === "location" ? "https://preview.example.test/" : null),
      },
      json: async () => ({}),
    });
  await assert.rejects(
    () =>
      probePreviewReady("https://preview.example.test", "sha", { fetchImpl, bypassHeaders: {} }),
    /bucle al mismo host/,
  );
});
