import assert from "node:assert/strict";
import { test } from "node:test";
import { coils, devices } from "./catalog.ts";
import { defsFor } from "./spec-def.ts";

test("battery_kind de dispositivo no aplica a una coil y cubre ambos tipos", () => {
  const def = defsFor("device").find((row) => row.key === "battery_kind");
  assert.ok(def);
  assert.equal(def!.read(coils[0]!), null);
  const integrated = devices.find((row) => row.batteryKind === "integrada");
  const external = devices.find((row) => row.batteryKind === "externa");
  assert.ok(integrated && external);
  assert.equal(def!.read(integrated!), "Integrada");
  assert.equal(def!.read(external!), "Celda externa");
});
