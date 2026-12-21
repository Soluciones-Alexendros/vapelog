#!/usr/bin/env node
/**
 * Valida un lote de captura JSON. No escribe el catálogo.
 *   pnpm run catalog:capture -- path/al/lote.json
 */
import { readFile } from "node:fs/promises";
import { integrateCapture } from "../src/data/capture.ts";

const file = process.argv[2];
if (!file) {
  console.error("Uso: pnpm run catalog:capture -- <lote.json>");
  process.exit(2);
}

const raw = JSON.parse(await readFile(file, "utf8"));
const result = integrateCapture(raw);
for (const issue of result.issues) {
  const loc = issue.path ? ` ${issue.path}` : "";
  console.error(`${issue.severity} ${issue.code}${loc}: ${issue.message}`);
}
console.error(
  `altas=${result.inserts.length} actualizaciones=${result.updates.length} ok=${result.ok}`,
);
process.exit(result.ok ? 0 : 1);
