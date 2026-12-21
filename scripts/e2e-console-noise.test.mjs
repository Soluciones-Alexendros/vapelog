import assert from "node:assert/strict";
import test from "node:test";
import { isBenignConsoleNoise, isPreviewHostNoise } from "./e2e-console-noise.mjs";

test("isPreviewHostNoise exige vercel.live y un síntoma CSP/framing", () => {
  assert.equal(isPreviewHostNoise("vercel.live Content Security Policy"), true);
  assert.equal(isPreviewHostNoise("vercel.live report-only"), true);
  assert.equal(isPreviewHostNoise("vercel.live Framing 'https://x'"), true);
  assert.equal(isPreviewHostNoise("vercel.live otro aviso"), false);
  assert.equal(isPreviewHostNoise("Content Security Policy"), false);
});

test("isBenignConsoleNoise cubre favicon, recurso fallido y preview", () => {
  assert.equal(isBenignConsoleNoise("Failed to load resource: favicon.ico"), true);
  assert.equal(isBenignConsoleNoise("Failed to load resource"), true);
  assert.equal(isBenignConsoleNoise("vercel.live Content Security Policy"), true);
  assert.equal(isBenignConsoleNoise("TypeError: boom"), false);
});
