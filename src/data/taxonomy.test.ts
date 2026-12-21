import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deviceBySlug } from "./catalog.ts";
import {
  deriveTaxonLabels,
  resolveTaxonId,
  sensoryFreshnessFromFlavorIds,
  splitActivationAndModes,
  taxonAncestors,
  wireGeometryLabel,
} from "./taxonomy.ts";

describe("taxonomías", () => {
  it("deriva ancestros de un taxón de cápsula", () => {
    const labels = deriveTaxonLabels("capsula.xros");
    assert.ok(labels.length >= 1);
  });

  it("separa activación de modos", () => {
    const device = deviceBySlug("vaporesso-xros-4");
    assert.ok(device);
    const split = splitActivationAndModes({
      ...device!,
      modes: ["Calada o botón", "VW", "Bypass"],
    });
    assert.deepEqual(split.activation, ["Calada o botón"]);
    assert.deepEqual(split.modes, ["VW", "Bypass"]);
  });

  it("no reduce triple malla a malla simple", () => {
    assert.equal(wireGeometryLabel("malla", 3), "Triple malla");
    assert.equal(wireGeometryLabel("doble-malla"), "Doble malla");
  });

  it("frescor no es la nota menta", () => {
    assert.equal(sensoryFreshnessFromFlavorIds(["menta"]), null);
    assert.equal(sensoryFreshnessFromFlavorIds(["menta.frio"]), true);
    assert.equal(sensoryFreshnessFromFlavorIds(["menta.clasica"]), null);
    assert.equal(sensoryFreshnessFromFlavorIds(["frutal.bayas"]), false);
  });

  it("resuelve alias y corta un taxón desconocido", () => {
    assert.equal(resolveTaxonId("capsula.pod"), "capsula");
    assert.equal(resolveTaxonId("pod"), "pod");
    assert.deepEqual(taxonAncestors("taxon-inexistente"), []);
  });

  it("wireGeometryLabel cubre nulo, alambre, cuádruple y malla simple", () => {
    assert.equal(wireGeometryLabel(null), null);
    assert.equal(wireGeometryLabel("alambre"), "Alambre");
    assert.equal(wireGeometryLabel("malla", 4), "Cuádruple malla");
    assert.equal(wireGeometryLabel("malla", 2), "Doble malla");
    assert.equal(wireGeometryLabel("malla"), "Malla");
  });
});
