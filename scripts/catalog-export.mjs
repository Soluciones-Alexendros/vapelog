#!/usr/bin/env node
/**
 * Exporta el catálogo publicado a JSON (uso / integración).
 *   pnpm run catalog:export
 *   pnpm run catalog:export -- --out /tmp/vapelog-catalog.json
 */
import { writeFile } from "node:fs/promises";
import { exportCatalog } from "../src/data/catalog-export.ts";

const outFlag = process.argv.indexOf("--out");
const outPath = outFlag >= 0 ? process.argv[outFlag + 1] : null;
const payload = `${JSON.stringify(exportCatalog(), null, 2)}\n`;

if (outPath) {
  await writeFile(outPath, payload, "utf8");
  console.error(`Catálogo exportado en ${outPath}`);
} else {
  process.stdout.write(payload);
}
