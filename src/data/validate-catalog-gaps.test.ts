import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  brands,
  coils,
  devices,
  liquidGenres,
  liquids,
  parts,
  platforms,
  taxa,
} from "./catalog.ts";
import type { Coil, Device, Liquid, Taxon } from "./types.ts";
import { catalogErrors, validateCatalog, type CatalogSnapshot } from "./validate-catalog.ts";

function snapshot(overrides: Partial<CatalogSnapshot> = {}): CatalogSnapshot {
  return {
    devices,
    coils,
    liquids,
    parts,
    brands,
    platforms,
    taxa,
    liquidGenres,
    ...overrides,
  };
}

function baseLiquid(slug = "fixture-liquid"): Liquid {
  const template = liquids[0]!;
  return {
    ...template,
    id: slug,
    slug,
    archiveId: `ARCH-${slug}`,
    variations: [{ ...template.variations[0]!, id: `${slug}-var` }],
  };
}

function codes(sn: CatalogSnapshot): string[] {
  return validateCatalog(sn).map((issue) => issue.code);
}

describe("validateCatalog huecos restantes", () => {
  it("detecta ciclo taxonómico", () => {
    const cyclic: Taxon[] = [
      { id: "ciclo-a", domain: "device", parentId: "ciclo-b", es: "A", en: "A" },
      { id: "ciclo-b", domain: "device", parentId: "ciclo-a", es: "B", en: "B" },
    ];
    assert.ok(codes(snapshot({ taxa: [...taxa, ...cyclic] })).includes("taxon_cycle"));
  });

  it("detecta padre de taxón inexistente y desajuste de dominio", () => {
    const brokenParent: Taxon = {
      id: "huerfano",
      domain: "device",
      parentId: "padre-fantasma",
      es: "Huérfano",
      en: "Orphan",
    };
    assert.ok(codes(snapshot({ taxa: [...taxa, brokenParent] })).includes("broken_taxon_parent"));
    const mismatch: Taxon = {
      id: "coil-bajo-pod",
      domain: "coil",
      parentId: "pod",
      es: "Cruce",
      en: "Cross",
    };
    assert.ok(codes(snapshot({ taxa: [...taxa, mismatch] })).includes("taxon_domain_mismatch"));
  });

  it("detecta id, slug, marca y taxón rotos en un ítem", () => {
    const device = devices[0]!;
    const dup = snapshot({
      devices: [
        { ...device, id: "dup-id", slug: "dup-slug-a", archiveId: "ARCH-A" },
        { ...device, id: "dup-id", slug: "dup-slug-a", archiveId: "ARCH-B" },
      ],
    });
    const dupCodes = codes(dup);
    assert.ok(dupCodes.includes("duplicate_id"));
    assert.ok(dupCodes.includes("duplicate_slug"));

    const brokenBrand = snapshot({
      devices: [
        {
          ...device,
          id: "marca-rota",
          slug: "marca-rota",
          archiveId: "ARCH-MARCA",
          brandId: "marca-fantasma",
        },
      ],
    });
    assert.ok(codes(brokenBrand).includes("broken_brand"));

    const brokenTaxon = snapshot({
      devices: [
        {
          ...device,
          id: "taxon-roto",
          slug: "taxon-roto",
          archiveId: "ARCH-TAX",
          familyId: "familia-fantasma",
          subId: "sub-fantasma",
        },
      ],
    });
    assert.ok(codes(brokenTaxon).includes("broken_taxon"));
  });

  it("detecta variación duplicada, nicotina no finita y avisos de volumen", () => {
    const liquid = baseLiquid("var-dup");
    liquid.variations = [
      { ...liquid.variations[0]!, id: "same" },
      { ...liquid.variations[0]!, id: "same" },
    ];
    assert.ok(codes(snapshot({ liquids: [liquid] })).includes("duplicate_variation_id"));

    const nanNic = baseLiquid("nan-nic");
    nanNic.variations[0]!.nicotineMgPerMl = Number.NaN;
    assert.ok(codes(snapshot({ liquids: [nanNic] })).includes("invalid_nicotine"));

    const prepared = baseLiquid("prepared");
    prepared.variations[0]!.fillVolumeMl = 10;
    prepared.variations[0]!.containerCapacityMl = 10;
    prepared.variations[0]!.preparedVolumeMl = 50;
    prepared.variations[0]!.recipe = undefined;
    prepared.variations[0]!.conflictNotes = undefined;
    const preparedIssues = validateCatalog(snapshot({ liquids: [prepared] }));
    assert.ok(preparedIssues.some((issue) => issue.code === "prepared_without_recipe"));

    const semantics = baseLiquid("semantics");
    semantics.variations[0]!.fillVolumeMl = 10;
    semantics.variations[0]!.containerCapacityMl = 10;
    semantics.variations[0]!.bottle = "longfill 10 ml de aroma";
    semantics.variations[0]!.conflictNotes = undefined;
    const semanticIssues = validateCatalog(snapshot({ liquids: [semantics] }));
    assert.ok(semanticIssues.some((issue) => issue.code === "volume_semantics"));
  });

  it("detecta rangos invertidos de ohmios y vatios e ohms inválidos", () => {
    const device = devices[0]!;
    const invertedOhm: Device = {
      ...device,
      id: "ohm-inv",
      slug: "ohm-inv",
      archiveId: "ARCH-OHM",
      ohmMin: 2,
      ohmMax: 0.5,
    };
    assert.ok(
      catalogErrors(snapshot({ devices: [invertedOhm] })).some(
        (i) => i.code === "inverted_ohm_range",
      ),
    );

    const coil = coils[0]!;
    const invertedWatt: Coil = {
      ...coil,
      id: "watt-inv",
      slug: "watt-inv",
      archiveId: "ARCH-WATT",
      wattMin: 80,
      wattMax: 10,
    };
    assert.ok(
      catalogErrors(snapshot({ coils: [invertedWatt] })).some(
        (i) => i.code === "inverted_watt_range",
      ),
    );

    const badOhms: Coil = {
      ...coil,
      id: "ohm-bad",
      slug: "ohm-bad",
      archiveId: "ARCH-OHM-BAD",
      ohms: 0,
    };
    assert.ok(catalogErrors(snapshot({ coils: [badOhms] })).some((i) => i.code === "invalid_ohms"));

    const brokenCoilPlat: Coil = {
      ...coil,
      id: "coil-plat",
      slug: "coil-plat",
      archiveId: "ARCH-COIL-PLAT",
      platformIds: ["plataforma-inexistente-xyz"],
    };
    assert.ok(
      catalogErrors(snapshot({ coils: [brokenCoilPlat] })).some(
        (i) => i.code === "broken_platform",
      ),
    );
  });

  it("un taxón flavor como padre no dispara taxon_domain_mismatch", () => {
    const flavorChild: Taxon = {
      id: "sabor-bajo-flavor",
      domain: "liquid",
      parentId: "tabaco",
      es: "Cruce flavor",
      en: "Flavor cross",
    };
    const issues = validateCatalog(snapshot({ taxa: [...taxa, flavorChild] }));
    assert.equal(
      issues.some(
        (issue) =>
          issue.code === "taxon_domain_mismatch" && issue.path === "taxon/sabor-bajo-flavor",
      ),
      false,
    );
  });
});
