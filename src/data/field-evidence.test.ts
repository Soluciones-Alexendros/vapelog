import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  deviceBySlug,
  devices,
  liquidBySlug,
  liquids,
  parts,
  withdrawnBySlug,
  withdrawnRecords,
} from "./catalog.ts";
import { consultedAtDisplay, fieldEvidenceFor, fieldValueIsPublishable } from "./field-evidence.ts";
import { specFacts } from "./specs.ts";
import { EMPTY } from "./specs.ts";

const WITHDRAWN_SLUGS = [
  "dinner-lady-lemon-tart-shortfill",
  "dinner-lady-lemon-tart-sales",
  "nasty-juice-bad-blood-shortfill",
  "just-juice-mango-passion-sales",
  "ivg-blue-raspberry-sales",
  "halo-tribeca",
  "boquilla-rosca-510",
];

describe("JSON source of truth", () => {
  it("publica solo fichas con fuente y retira las siete sin URL", () => {
    assert.equal(withdrawnRecords.length, 7);
    for (const slug of WITHDRAWN_SLUGS) {
      assert.equal(liquidBySlug(slug) ?? parts.find((part) => part.slug === slug), undefined);
      assert.ok(withdrawnBySlug(slug));
      assert.equal(withdrawnBySlug(slug)?.item.sources.length, 0);
    }
    assert.equal(
      [...devices, ...liquids, ...parts].some((item) => item.sources.length === 0),
      false,
    );
  });
});

describe("FieldEvidence en runtime", () => {
  it("une evidencia por campo y no inventa fecha de consulta", () => {
    const xros = deviceBySlug("vaporesso-xros-4");
    assert.ok(xros);
    const evidence = fieldEvidenceFor(xros, "power_min_w");
    assert.ok(evidence);
    assert.equal(evidence.consultedAt, null);
    assert.equal(consultedAtDisplay(evidence), EMPTY);
    assert.equal(fieldValueIsPublishable(xros, "power_min_w"), true);
    const power = specFacts(xros).find((fact) => fact.key === "power_min_w");
    assert.equal(power?.display, "5 W");
    assert.equal(power?.consultedAtDisplay, EMPTY);
  });

  it("conserva la fecha solo si la etiqueta ya la publica", () => {
    const sample = liquids.find((liquid) =>
      liquid.sources.some((source) => /consultado\s+\d{4}-\d{2}-\d{2}/i.test(source.label)),
    );
    assert.ok(sample);
    const evidence = fieldEvidenceFor(sample, "name");
    assert.ok(evidence?.consultedAt);
    assert.match(evidence.consultedAt, /^\d{4}-\d{2}-\d{2}$/);
  });
});
