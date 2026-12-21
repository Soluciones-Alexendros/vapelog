import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { liquidBySlug } from "./catalog.ts";
import {
  drawsMatch,
  hasNicotineVariation,
  isKnownPositiveNicotine,
  isKnownZeroNicotine,
  isUnknownNicotine,
  isUnknownRatio,
  knownNicotineMgPerMl,
  liquidAssumedBottleMl,
  liquidBottle,
  liquidHasRatio,
  liquidNicotineMg,
  liquidRatio,
  liquidTpd,
  liquidVariationDomId,
  liquidVolumeMl,
  mixNicotine,
  normalize,
  partsForDevice,
  powerNotes,
  recommendLiquids,
  shotAlternatives,
  shotsForTarget,
  solveOhm,
} from "./logic.ts";
import type { Coil, Device, Liquid, LiquidVariation, Part } from "./types.ts";

function variation(overrides: Partial<LiquidVariation> = {}): LiquidVariation {
  return {
    id: "v1",
    label: "10 ml",
    fillVolumeMl: 10,
    containerCapacityMl: 10,
    nicotineMgPerMl: 6,
    ratioVgPct: 50,
    ratioPgPct: 50,
    bottle: "10 ml",
    tpd: "si",
    ...overrides,
  };
}

function liquid(overrides: Partial<Liquid> = {}): Liquid {
  return {
    domain: "liquid",
    id: "liq",
    slug: "liq",
    archiveId: "T",
    brandId: "test",
    name: "liq",
    genreId: "freebase",
    line: "",
    summary: "",
    confidence: "ficha",
    sources: [],
    caveats: [],
    tags: [],
    status: "referenciado",
    flavorIds: [],
    draws: ["MTL"],
    variations: [variation()],
    ...overrides,
  };
}

function device(overrides: Partial<Device> = {}): Device {
  return {
    domain: "device",
    id: "dev",
    slug: "dev",
    archiveId: "T",
    brandId: "test",
    name: "dev",
    familyId: "mod",
    subId: "mod.dual",
    summary: "",
    confidence: "ficha",
    sources: [],
    caveats: [],
    tags: [],
    status: "referenciado",
    batteryKind: "externa",
    batteryMah: null,
    cellCount: 1,
    cellType: "18650",
    chargePort: null,
    chargeAmps: null,
    chargeVolts: null,
    powerMinW: 5,
    powerMaxW: 80,
    ohmMin: 0.1,
    ohmMax: 3,
    chipset: null,
    modes: [],
    displayKind: null,
    displaySizeIn: null,
    connector: "510",
    platformIds: ["pnp"],
    kitPlatformIds: [],
    materials: null,
    airflow: null,
    capacityMl: null,
    capacityTpdMl: null,
    heightMm: null,
    widthMm: null,
    depthMm: null,
    weightG: null,
    tpd: "no-aplica",
    year: null,
    draws: ["DL"],
    ...overrides,
  };
}

function coil(overrides: Partial<Coil> = {}): Coil {
  return {
    domain: "coil",
    id: "coil",
    slug: "coil",
    archiveId: "T",
    brandId: "test",
    name: "coil",
    familyId: "tanque",
    subId: "tanque.z",
    summary: "",
    confidence: "ficha",
    sources: [],
    caveats: [],
    tags: [],
    status: "referenciado",
    platformIds: [],
    ohms: 0.8,
    wattMin: 10,
    wattMax: 20,
    wireKind: "malla",
    wireMaterial: null,
    build: "malla",
    draws: ["MTL"],
    connector: "510",
    refillable: true,
    packCount: null,
    ...overrides,
  };
}

describe("normalize y helpers de líquido", () => {
  it("normalize quita diacríticos, recorta y pasa a minúsculas", () => {
    assert.equal(normalize("  ÁéÍ  "), "aei");
  });

  it("knownNicotineMgPerMl distingue cero, positivo y no finito", () => {
    assert.equal(knownNicotineMgPerMl(variation({ nicotineMgPerMl: 0 })), 0);
    assert.equal(knownNicotineMgPerMl(variation({ nicotineMgPerMl: 12 })), 12);
    assert.equal(knownNicotineMgPerMl(variation({ nicotineMgPerMl: null })), null);
    assert.equal(knownNicotineMgPerMl(variation({ nicotineMgPerMl: Number.NaN })), null);
    assert.equal(isKnownZeroNicotine(variation({ nicotineMgPerMl: 0 })), true);
    assert.equal(isKnownPositiveNicotine(variation({ nicotineMgPerMl: 3 })), true);
    assert.equal(isUnknownNicotine(variation({ nicotineMgPerMl: null })), true);
    assert.equal(hasNicotineVariation(variation({ nicotineMgPerMl: 3 })), true);
    assert.equal(isUnknownRatio(variation({ ratioVgPct: null, ratioPgPct: null })), true);
  });

  it("helpers de la variación principal no inventan datos", () => {
    const published = liquid();
    assert.equal(liquidVariationDomId("v1"), "v1");
    assert.equal(liquidVolumeMl(published), 10);
    assert.equal(liquidNicotineMg(published), 6);
    assert.equal(liquidRatio(published), "50/50");
    assert.equal(liquidBottle(published), "10 ml");
    assert.equal(liquidAssumedBottleMl(published), 10);
    assert.equal(liquidTpd(published), "si");
    assert.equal(liquidHasRatio(published, "50/50"), true);
    assert.equal(liquidHasRatio(published, "70/30"), false);
    assert.equal(liquidHasRatio(published, null), false);

    const empty = liquid({ variations: [] });
    assert.equal(liquidVolumeMl(empty), null);
    assert.equal(liquidNicotineMg(empty), null);
    assert.equal(liquidRatio(empty), null);
    assert.equal(liquidBottle(empty), null);
    assert.equal(liquidAssumedBottleMl(empty), null);
  });

  it("drawsMatch exige pertenencia exacta", () => {
    assert.equal(drawsMatch("MTL", ["MTL", "RDL"]), true);
    assert.equal(drawsMatch("DL", ["MTL", "RDL"]), false);
  });
});

describe("ramas de calculadoras y encaje", () => {
  it("solveOhm cubre vatios inválidos, voltios inválidos y falta de entrada", () => {
    assert.equal("error" in solveOhm({ ohms: 0.8, watts: 0 }), true);
    assert.equal("error" in solveOhm({ ohms: 0.8, watts: Number.NaN }), true);
    assert.equal("error" in solveOhm({ ohms: 0.8, volts: 0 }), true);
    assert.equal("error" in solveOhm({ ohms: 0.8, volts: Number.POSITIVE_INFINITY }), true);
    assert.equal("error" in solveOhm({ ohms: 0.8, watts: 10, volts: 3 }), true);
    assert.equal("error" in solveOhm({ ohms: 0.8 }), true);
    const byVolts = solveOhm({ ohms: 0.8, volts: 3.2 });
    assert.equal("error" in byVolts, false);
  });

  it("powerNotes afirma ventana completa y cubre extremos sueltos de ohmios", () => {
    const inside = powerNotes(device(), 20, 0.8);
    assert.equal(inside.power, "inside");
    assert.equal(inside.ohms, "inside");
    assert.ok(inside.notes.some((note) => /Dentro de la ventana/.test(note)));

    const ohmOnly = powerNotes(
      device({ powerMinW: null, powerMaxW: null, ohmMin: 0.5, ohmMax: null }),
      20,
      0.8,
    );
    assert.equal(ohmOnly.ohms, "unknown");
  });

  it("mixNicotine y shotsForTarget cubren desborde de botella y objetivo negativo", () => {
    const overflowStart = mixNicotine({
      initialZeroMgMl: 70,
      bottleMl: 60,
      shotMl: 10,
      shotMg: 20,
      shots: 0,
    });
    assert.equal("error" in overflowStart, true);

    const negative = shotsForTarget(50, 10, 20, -1);
    assert.equal("error" in negative, true);

    const nonFinite = shotsForTarget(Number.NaN, 10, 20, 3);
    assert.equal("error" in nonFinite, true);

    const zeroVol = shotsForTarget(0, 10, 20, 3);
    assert.equal("error" in zeroVol, true);

    const overflowTarget = shotsForTarget(50, 10, 20, 3, 50);
    assert.equal("error" in overflowTarget, false);
    if (!("error" in overflowTarget)) assert.equal(overflowTarget.overflow, true);

    assert.deepEqual(shotAlternatives(50, 60, 10, 20, 20), []);
  });

  it("partsForDevice acepta plataforma de kit y celda 18650", () => {
    const parts: Part[] = [
      {
        domain: "part",
        id: "kit-part",
        slug: "kit-part",
        archiveId: "T",
        brandId: "test",
        name: "kit",
        familyId: "boquilla",
        subId: "boquilla.510",
        summary: "",
        confidence: "ficha",
        sources: [],
        caveats: [],
        tags: [],
        status: "referenciado",
        fitsPlatformIds: ["gtx"],
        fitsBattery: null,
        fitsConnector: "510",
        spec: "kit",
        quantityNote: "",
      },
      {
        domain: "part",
        id: "cell",
        slug: "cell",
        archiveId: "T",
        brandId: "test",
        name: "cell",
        familyId: "bateria",
        subId: "bateria.18650",
        summary: "",
        confidence: "ficha",
        sources: [],
        caveats: [],
        tags: [],
        status: "referenciado",
        fitsPlatformIds: [],
        fitsBattery: "18650",
        fitsConnector: null,
        spec: "18650",
        quantityNote: "",
      },
    ];
    const fitted = partsForDevice(device({ platformIds: [], kitPlatformIds: ["gtx"] }), parts);
    assert.deepEqual(fitted.map((part) => part.slug).sort(), ["cell", "kit-part"]);
  });

  it("recommendLiquids cubre aroma, VG alto en MTL y calada que no encaja", () => {
    const mtl = coil({ draws: ["MTL"] });
    const aroma = liquid({
      slug: "aroma",
      genreId: "aroma",
      draws: ["MTL"],
    });
    const [prep] = recommendLiquids(mtl, [aroma]);
    assert.equal(prep?.fit, "preparacion");

    const aromaMiss = liquid({ slug: "aroma-dl", genreId: "aroma", draws: ["DL"] });
    const [prepMiss] = recommendLiquids(mtl, [aromaMiss]);
    assert.match(prepMiss?.reason ?? "", /requiere preparación/i);

    const highVg = liquid({
      slug: "vg",
      variations: [variation({ ratioVgPct: 70, ratioPgPct: 30, nicotineMgPerMl: 3 })],
    });
    const [posible] = recommendLiquids(mtl, [highVg]);
    assert.equal(posible?.fit, "posible");

    const mismatchDraw = liquid({
      slug: "dl-only",
      draws: ["DL"],
      variations: [variation({ nicotineMgPerMl: 3, ratioVgPct: 50, ratioPgPct: 50 })],
    });
    const [other] = recommendLiquids(mtl, [mismatchDraw]);
    assert.equal(other?.fit, "posible");

    const unknownNicMismatch = liquid({
      slug: "unk-dl",
      draws: ["DL"],
      variations: [variation({ nicotineMgPerMl: null })],
    });
    const [unk] = recommendLiquids(mtl, [unknownNicMismatch]);
    assert.match(unk?.reason ?? "", /desconocida/i);

    const unknownRatio = liquid({
      slug: "unk-ratio",
      draws: ["MTL"],
      variations: [variation({ ratioVgPct: null, ratioPgPct: null, nicotineMgPerMl: 3 })],
    });
    const [ratioFit] = recommendLiquids(mtl, [unknownRatio]);
    assert.match(ratioFit?.reason ?? "", /ratio/i);

    assert.deepEqual(recommendLiquids(coil({ refillable: false }), [liquid()]), []);
  });

  it("usa una ficha real para TPD de líquido", () => {
    const published = liquidBySlug("herrera-abarra-freebase");
    assert.ok(published);
    assert.equal(typeof liquidTpd(published!), "string");
  });
});
