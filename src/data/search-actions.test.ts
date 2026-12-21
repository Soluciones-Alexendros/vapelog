import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { coils, devices, liquids, parts } from "./catalog.ts";
import {
  buildFacets,
  chipsFor,
  exampleCount,
  exampleQueries,
  factLine,
  hasDraw,
  itemsFor,
  matchResult,
  matches,
  parseCatalogSearch,
  query,
  specCells,
  without,
} from "./search.ts";
import type { CatalogSearch } from "./search.ts";

describe("parseCatalogSearch", () => {
  it("acepta filtros válidos y descarta valores fuera de contrato", () => {
    const parsed = parseCatalogSearch({
      q: "  xros  ",
      familia: "pod",
      sub: "pod.abierto",
      marca: "vaporesso",
      vista: "tabla",
      tpd: "si",
      calada: "MTL",
      ohm: "media",
      conector: "510",
      hilo: "malla",
      plataforma: "xros",
      bateria: "integrada",
      potencia: "baja",
      genero: "sales",
      tieneNicotina: "con",
      ratio: "50/50",
      orden: "vatios",
    });
    assert.equal(parsed.q, "  xros  ");
    assert.equal(parsed.vista, "tabla");
    assert.equal(parsed.tieneNicotina, true);
    assert.equal(parsed.ratio, "50/50");
    assert.equal(parsed.orden, "vatios");

    const discarded = parseCatalogSearch({
      q: "   ",
      vista: "mosaico",
      tpd: "no",
      calada: "xx",
      ohm: "xx",
      conector: "810",
      hilo: "mesh",
      bateria: "ambas",
      potencia: "tope",
      tieneNicotina: "quizas",
      ratio: "50-50",
      orden: "precio",
    });
    assert.deepEqual(discarded, {});

    assert.equal(parseCatalogSearch({ tieneNicotina: true }).tieneNicotina, true);
    assert.equal(parseCatalogSearch({ tieneNicotina: "true" }).tieneNicotina, true);
    assert.equal(parseCatalogSearch({ tieneNicotina: "si" }).tieneNicotina, true);
    assert.equal(parseCatalogSearch({ tieneNicotina: false }).tieneNicotina, false);
    assert.equal(parseCatalogSearch({ tieneNicotina: "false" }).tieneNicotina, false);
    assert.equal(parseCatalogSearch({ tieneNicotina: "no" }).tieneNicotina, false);
    assert.equal(parseCatalogSearch({ tieneNicotina: "sin" }).tieneNicotina, false);
    assert.equal(parseCatalogSearch({ ratio: "70,5/29,5" }).ratio, "70,5/29,5");
  });
});

describe("consulta, chips y tabla", () => {
  it("itemsFor cubre los cuatro dominios", () => {
    assert.equal(itemsFor("device"), devices);
    assert.equal(itemsFor("coil"), coils);
    assert.equal(itemsFor("liquid"), liquids);
    assert.equal(itemsFor("part"), parts);
  });

  it("hasDraw no inventa calada si el texto no trae tokens", () => {
    assert.equal(hasDraw("sin calada publicada", "DL"), false);
  });

  it("query ordena por marca, ohmios y vatios", () => {
    const byBrand = query("device", { orden: "marca" });
    assert.ok(byBrand.length > 1);
    const byOhm = query("coil", { orden: "ohm" });
    assert.ok(byOhm.length > 1);
    if (byOhm[0]?.domain === "coil" && byOhm[1]?.domain === "coil") {
      assert.ok(byOhm[0].ohms <= byOhm[1].ohms);
    }
    const byWatts = query("device", { orden: "vatios" });
    assert.ok(byWatts.length > 1);
    const liquidsByWatts = query("liquid", { orden: "vatios" });
    assert.ok(liquidsByWatts.length > 0);
  });

  it("matches aplica filtros de dispositivo, coil, líquido y componente", () => {
    const device = devices[0]!;
    assert.equal(matches(device, { familia: "familia-inexistente" }), false);
    assert.equal(matches(device, { tpd: "si" }), device.tpd === "si");
    assert.equal(matches(device, { calada: "DL" }), device.draws.includes("DL"));
    assert.equal(matches(device, { bateria: device.batteryKind }), true);
    assert.equal(matches(device, { conector: device.connector }), true);
    if (device.powerMaxW != null) {
      assert.equal(typeof matches(device, { potencia: "alta" }), "boolean");
    }
    assert.equal(matches(device, { ohm: "media" }), false);
    assert.equal(matches(device, { hilo: "malla" }), false);
    assert.equal(matches(device, { genero: "sales" }), false);

    const coil = coils[0]!;
    assert.equal(matches(coil, { hilo: "alambre" }) || matches(coil, { hilo: "malla" }), true);
    assert.equal(matches(coil, { bateria: "integrada" }), false);
    assert.equal(matches(coil, { potencia: "baja" }), false);

    const part = parts[0]!;
    assert.equal(matches(part, { calada: "MTL" }), false);
    assert.equal(matches(part, { tpd: "si" }), false);
    assert.equal(matches(part, { conector: "propietario" }), false);

    const liquid = liquids[0]!;
    assert.equal(matches(liquid, { q: liquid.name }), true);
    assert.equal(matches(liquid, { q: "zzzz-no-aparece" }), false);
    const miss = matchResult(liquid, { q: "zzzz-no-aparece" });
    assert.equal(miss.matches, false);
    const deviceHit = matchResult(device, {});
    assert.equal(deviceHit.matches, true);
    assert.deepEqual(deviceHit.matchingVariantIds, []);
  });

  it("buildFacets publica potencia y batería en dispositivos", () => {
    const facets = buildFacets("device", { familia: "pod" });
    assert.ok(facets.some((facet) => facet.key === "bateria"));
    assert.ok(facets.some((facet) => facet.key === "potencia"));
    const partsFacets = buildFacets("part", {});
    assert.equal(
      partsFacets.some((facet) => facet.key === "conector"),
      false,
      "ningún componente publicado declara fitsConnector 510 tras retirar boquilla-rosca-510",
    );
    assert.ok(parts.every((part) => part.fitsConnector !== "510"));
  });

  it("chipsFor etiqueta cada filtro activo y without limpia familia+sub", () => {
    const search: CatalogSearch = {
      q: "xros",
      familia: "pod",
      sub: "pod.abierto",
      marca: "vaporesso",
      calada: "MTL",
      ohm: "media",
      hilo: "ceramica",
      conector: "propietario",
      plataforma: "xros",
      bateria: "externa",
      potencia: "alta",
      genero: "sales",
      tieneNicotina: false,
      ratio: "50/50",
      tpd: "si",
    };
    const chips = chipsFor(search);
    assert.ok(chips.some((chip) => chip.key === "q"));
    assert.ok(chips.some((chip) => chip.key === "hilo" && chip.label === "Cerámica"));
    assert.ok(chips.some((chip) => chip.key === "conector" && /propio/.test(chip.label)));
    assert.ok(chips.some((chip) => chip.key === "bateria" && /externa/i.test(chip.label)));
    assert.ok(chips.some((chip) => chip.key === "tieneNicotina" && /Sin/.test(chip.label)));
    assert.ok(chips.some((chip) => chip.key === "ratio" && chip.label === "50/50"));
    assert.ok(chips.some((chip) => chip.key === "tpd"));
    const unknown = chipsFor({
      familia: "no-taxon",
      marca: "no-marca",
      plataforma: "no-plat",
      genero: "no-genero",
      hilo: "malla",
      conector: "510",
      bateria: "integrada",
      ohm: "baja",
      potencia: "media",
      ratio: "70/30",
      tieneNicotina: true,
    });
    assert.ok(unknown.some((chip) => chip.label === "no-taxon"));
    assert.ok(unknown.some((chip) => chip.label === "Malla"));
    assert.ok(unknown.some((chip) => /510/.test(chip.label)));
    assert.ok(unknown.some((chip) => /70 VG/.test(chip.label)));

    const cleared = without(search, "familia");
    assert.equal(cleared.familia, undefined);
    assert.equal(cleared.sub, undefined);
    assert.equal(without(search, "q").q, undefined);
  });

  it("exampleCount, specCells y factLine leen el catálogo publicado", () => {
    for (const example of exampleQueries) {
      assert.ok(exampleCount(example) >= 0);
    }
    const coilCells = specCells(coils[0]!);
    assert.ok(coilCells.length > 0);
    assert.ok(coilCells.some((cell) => cell.label === "Plataforma" || cell.value.length > 0));
    assert.ok(specCells(devices[0]!).length > 0);
    assert.ok(specCells(liquids[0]!).length > 0);
    assert.ok(specCells(parts[0]!).length > 0);
    assert.match(factLine(devices[0]!), /·/);
  });
});
