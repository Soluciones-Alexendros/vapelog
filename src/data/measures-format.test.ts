import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatRatioLabel,
  formatRatioParts,
  ohmBandId,
  ratioPartsFromVariation,
} from "./measures.ts";

describe("formatRatioLabel y formatRatioParts", () => {
  it("exige ambos porcentajes finitos", () => {
    assert.equal(formatRatioLabel(50, 50), "50/50");
    assert.equal(formatRatioLabel(null, 50), null);
    assert.equal(formatRatioLabel(50, null), null);
    assert.equal(formatRatioLabel(Number.NaN, 50), null);
    assert.deepEqual(formatRatioParts(70, 30), { vg: 70, pg: 30 });
    assert.equal(formatRatioParts(70, Number.POSITIVE_INFINITY), null);
    assert.deepEqual(ratioPartsFromVariation({ ratioVgPct: 60, ratioPgPct: 40 }), {
      vg: 60,
      pg: 40,
    });
  });

  it("ohmBandId cae a muy si ninguna banda encaja", () => {
    assert.equal(ohmBandId(-1), "muy");
  });
});
