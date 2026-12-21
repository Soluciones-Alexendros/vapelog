import assert from "node:assert/strict";
import test from "node:test";
import {
  buildChangelog,
  detectBump,
  latestTag,
  nextVersion,
  planRelease,
  reconcilePublishedVersion,
} from "./release.mjs";

test("latestTag devuelve null si git describe falla", () => {
  assert.equal(
    latestTag({
      run: () => {
        throw new Error("no tags");
      },
    }),
    null,
  );
  assert.equal(latestTag({ run: () => "v0.15.2" }), "v0.15.2");
});

test("nextVersion aplica major/minor/patch", () => {
  assert.equal(nextVersion("1.2.3", "major"), "2.0.0");
  assert.equal(nextVersion("1.2.3", "minor"), "1.3.0");
  assert.equal(nextVersion("1.2.3", "patch"), "1.2.4");
});

test("detectBump prioriza breaking > feat > fix", () => {
  assert.equal(detectBump("fix: a\n----END----\n"), "patch");
  assert.equal(detectBump("feat: a\n----END----\nfix: b\n----END----\n"), "minor");
  assert.equal(detectBump("feat!: a\n----END----\nfeat: b\n----END----\n"), "major");
  assert.equal(detectBump("chore: a\n----END----\ndocs: b\n----END----\n"), null);
});

test("planRelease: skip sin bump releasable", () => {
  const plan = planRelease({
    bump: null,
    latestTag: "v0.12.0",
    packageVersion: "0.12.0",
    tagExists: false,
    version: "0.12.0",
  });
  assert.equal(plan.action, "skip");
  assert.match(plan.reason, /sin cambios releasables/);
});

test("planRelease: open-pr cuando package.json aún no tiene la versión", () => {
  const plan = planRelease({
    bump: "minor",
    latestTag: "v0.12.0",
    packageVersion: "0.12.0",
    tagExists: false,
    version: "0.13.0",
  });
  assert.equal(plan.action, "open-pr");
  assert.match(plan.reason, /chore\/release-v0\.13\.0/);
  assert.doesNotMatch(plan.reason, /HEAD:main|refs\/heads\/main/);
});

test("planRelease: publish cuando package.json ya es la versión y el tag no existe", () => {
  const plan = planRelease({
    bump: "minor",
    latestTag: "v0.12.0",
    packageVersion: "0.13.0",
    tagExists: false,
    version: "0.13.0",
  });
  assert.equal(plan.action, "publish");
  assert.doesNotMatch(plan.reason, /HEAD:main|refs\/heads\/main/);
});

test("planRelease: skip idempotente si tag, release y package.json coinciden", () => {
  const plan = planRelease({
    bump: "minor",
    latestTag: "v0.12.0",
    packageVersion: "0.13.0",
    tagExists: true,
    version: "0.13.0",
    releaseCoherent: true,
  });
  assert.equal(plan.action, "skip");
  assert.match(plan.reason, /ya está publicada/);
});

test("planRelease: publish si hay tag pero falta GitHub Release", () => {
  const plan = planRelease({
    bump: "minor",
    latestTag: "v0.12.0",
    packageVersion: "0.13.0",
    tagExists: true,
    version: "0.13.0",
    releaseCoherent: false,
  });
  assert.equal(plan.action, "publish");
});

test("reconcilePublishedVersion: sin tag → none", () => {
  const r = reconcilePublishedVersion({
    packageVersion: "0.14.0",
    tagExists: false,
    tagCommitSha: null,
    githubRelease: { status: "absent" },
    testedSha: "abc",
  });
  assert.equal(r.action, "none");
});

test("reconcilePublishedVersion: tag sin release → create-release", () => {
  const r = reconcilePublishedVersion({
    packageVersion: "0.14.0",
    tagExists: true,
    tagCommitSha: "deadbeef",
    githubRelease: { status: "absent" },
    testedSha: "cafebabe",
  });
  assert.equal(r.action, "create-release");
  assert.match(r.reason, /sin mover/);
});

test("reconcilePublishedVersion: coherentes → noop", () => {
  const r = reconcilePublishedVersion({
    packageVersion: "0.14.0",
    tagExists: true,
    tagCommitSha: "deadbeef",
    githubRelease: { status: "present" },
    testedSha: "cafebabe",
  });
  assert.equal(r.action, "noop");
});

test("reconcilePublishedVersion: tag en otro commit al publicar → error", () => {
  const r = reconcilePublishedVersion({
    packageVersion: "0.14.0",
    tagExists: true,
    tagCommitSha: "deadbeef",
    githubRelease: { status: "absent" },
    testedSha: "cafebabe",
    publishCandidate: true,
  });
  assert.equal(r.action, "error");
  assert.match(r.reason, /no se mueve/);
});

test("reconcilePublishedVersion: fallo GitHub → retryable-error", () => {
  const r = reconcilePublishedVersion({
    packageVersion: "0.14.0",
    tagExists: true,
    tagCommitSha: "deadbeef",
    githubRelease: { status: "error", message: "connection reset" },
    testedSha: "abc",
  });
  assert.equal(r.action, "retryable-error");
  assert.doesNotMatch(r.reason, /ausente/);
});

test("planRelease nunca describe push a main", () => {
  const cases = [
    {
      bump: "patch",
      latestTag: "v1.0.0",
      packageVersion: "1.0.0",
      tagExists: false,
      version: "1.0.1",
    },
    {
      bump: "patch",
      latestTag: "v1.0.0",
      packageVersion: "1.0.1",
      tagExists: false,
      version: "1.0.1",
    },
    {
      bump: null,
      latestTag: "v1.0.0",
      packageVersion: "1.0.0",
      tagExists: false,
      version: "1.0.0",
    },
  ];
  for (const input of cases) {
    const plan = planRelease(input);
    assert.doesNotMatch(JSON.stringify(plan), /HEAD:main|refs\/heads\/main/);
  }
});

test("buildChangelog inserta sección tras Unreleased", () => {
  const src = `# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - 2026-01-01\n\n### Cambios\n\n- old\n`;
  const { section, updated } = buildChangelog(src, "0.2.0", "2026-10-25", "### Cambios\n\n- nuevo");
  assert.match(section, /## \[0\.2\.0\] - 2026-10-25/);
  assert.match(updated, /## \[Unreleased\]\n\n## \[0\.2\.0\]/);
  assert.match(updated, /## \[0\.1\.0\]/);
});
