import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { coils, devices, liquids, parts } from "./catalog.ts";
import { compareFacts, powerSummary, relationRows } from "./specs.ts";
import type { Device } from "./types.ts";

describe("powerSummary y relaciones", () => {
  it("resume potencia publicada en los cuatro casos", () => {
    const base = devices[0]!;
    const both: Device = { ...base, powerMinW: 5, powerMaxW: 30 };
    const same: Device = { ...base, powerMinW: 20, powerMaxW: 20 };
    const maxOnly: Device = { ...base, powerMinW: null, powerMaxW: 40 };
    const minOnly: Device = { ...base, powerMinW: 10, powerMaxW: null };
    const none: Device = { ...base, powerMinW: null, powerMaxW: null };
    assert.match(powerSummary(both), /5/);
    assert.match(powerSummary(both), /30/);
    assert.match(powerSummary(same), /20 W/);
    assert.match(powerSummary(maxOnly), /Hasta/);
    assert.match(powerSummary(minOnly), /Desde/);
    assert.equal(powerSummary(none), "");
  });

  it("relationRows cubre dispositivo, coil, componente y líquido", () => {
    const deviceRows = relationRows(devices[0]!);
    assert.ok(deviceRows.some((row) => row.key === "platforms"));
    assert.ok(deviceRows.some((row) => row.key === "kit_platforms"));
    const coilRows = relationRows(coils[0]!);
    assert.equal(coilRows[0]?.key, "platforms");
    const partRows = relationRows(parts[0]!);
    assert.equal(partRows[0]?.key, "platforms");
    assert.deepEqual(relationRows(liquids[0]!), []);
    const emptyPlatforms = relationRows({ ...devices[0]!, platformIds: [], kitPlatformIds: [] });
    assert.ok(emptyPlatforms.every((row) => row.value === "Sin dato publicado"));
    const unknownPlatform = relationRows({ ...coils[0]!, platformIds: ["plataforma-fantasma"] });
    assert.match(unknownPlatform[0]!.value, /plataforma-fantasma/);
  });

  it("compareFacts vacío no inventa filas", () => {
    assert.deepEqual(compareFacts([]), []);
  });
});
