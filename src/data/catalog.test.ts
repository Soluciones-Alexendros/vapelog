import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  brandById,
  coilBySlug,
  deviceBySlug,
  genreById,
  liquidBySlug,
  liquidTpd,
  partBySlug,
  platformById,
  primaryVariation,
  taxonById,
  variationRange,
} from "./catalog.ts";
import type { Liquid } from "./types.ts";

describe("consultas del catálogo", () => {
  it("resuelve identificadores publicados y deja ausentes como undefined", () => {
    assert.equal(genreById("sales")?.es, "Sales de nicotina");
    assert.equal(genreById("no-existe"), undefined);
    assert.ok(brandById("vaporesso"));
    assert.equal(brandById("no-existe"), undefined);
    assert.ok(platformById("xros"));
    assert.equal(platformById("no-existe"), undefined);
    assert.ok(taxonById("pod"));
    assert.equal(taxonById("no-existe"), undefined);
    assert.ok(deviceBySlug("vaporesso-xros-4"));
    assert.equal(deviceBySlug("no-existe"), undefined);
    assert.ok(coilBySlug("xros-corex-0-8"));
    assert.equal(coilBySlug("no-existe"), undefined);
    assert.ok(liquidBySlug("herrera-abarra-freebase"));
    assert.equal(liquidBySlug("no-existe"), undefined);
    assert.ok(partBySlug("celda-18650-alto-drenaje"));
    assert.equal(partBySlug("no-existe"), undefined);
  });

  it("primaryVariation es la primera del array, no la de más nicotina", () => {
    const liquid = liquidBySlug("herrera-abarra-freebase");
    assert.ok(liquid);
    assert.equal(primaryVariation(liquid!), liquid!.variations[0]);
    const empty: Liquid = { ...liquid!, variations: [] };
    assert.equal(primaryVariation(empty), undefined);
  });

  it("variationRange agrega volúmenes y nicotina publicada", () => {
    const liquid = liquidBySlug("herrera-abarra-freebase");
    assert.ok(liquid);
    const range = variationRange(liquid!);
    assert.ok(range);
    assert.equal(range!.count, liquid!.variations.length);
    assert.ok(range!.fillVolumeMl.min <= range!.fillVolumeMl.max);
    assert.ok(range!.containerCapacityMl.min <= range!.containerCapacityMl.max);
    if (range!.nicotineMgPerMl) {
      assert.ok(range!.nicotineMgPerMl.min <= range!.nicotineMgPerMl.max);
    }
    const empty: Liquid = { ...liquid!, variations: [] };
    assert.equal(variationRange(empty), null);
    const unknownNic: Liquid = {
      ...liquid!,
      variations: liquid!.variations.map((variation) => ({
        ...variation,
        nicotineMgPerMl: null,
      })),
    };
    assert.equal(variationRange(unknownNic)?.nicotineMgPerMl, null);
  });

  it("liquidTpd delega en el agregado de variaciones", () => {
    const liquid = liquidBySlug("herrera-abarra-freebase");
    assert.ok(liquid);
    assert.equal(typeof liquidTpd(liquid!), "string");
  });
});
