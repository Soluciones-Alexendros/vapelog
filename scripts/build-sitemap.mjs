#!/usr/bin/env node
// Genera public/sitemap.xml en frío (sin build previo) a partir del catálogo.
// Deriva las fichas importando src/data/catalog.ts con el type-stripping de
// Node (>= 22.18); si no está disponible, lee src/data/records/*.json.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const DATA_DIR = join(ROOT, "src", "data");
const OUT_FILE = join(ROOT, "public", "sitemap.xml");

const DEFAULT_SITE_BASE = "https://vapelog-alexendros.vercel.app";
const SITE_BASE = (process.env.SITE_URL ?? process.env.VITE_SITE_URL ?? DEFAULT_SITE_BASE).replace(
  /\/+$/,
  "",
);

const LASTMOD = new Date().toISOString().slice(0, 10);

const STATIC_ROUTES = [
  { path: "/", changefreq: "weekly", priority: "1.0" },
  { path: "/dispositivos", changefreq: "weekly", priority: "0.8" },
  { path: "/resistencias", changefreq: "weekly", priority: "0.8" },
  { path: "/liquidos", changefreq: "weekly", priority: "0.8" },
  { path: "/componentes", changefreq: "weekly", priority: "0.8" },
  { path: "/modelo", changefreq: "monthly", priority: "0.4" },
  { path: "/comparar", changefreq: "monthly", priority: "0.5" },
  { path: "/compatibilidad", changefreq: "monthly", priority: "0.5" },
  { path: "/herramientas", changefreq: "monthly", priority: "0.5" },
  { path: "/archivo", changefreq: "monthly", priority: "0.5" },
];

const DOMAIN_ROUTES = [
  { prefix: "/dispositivos", key: "devices" },
  { prefix: "/resistencias", key: "coils" },
  { prefix: "/liquidos", key: "liquids" },
  { prefix: "/componentes", key: "parts" },
];

function slugsOf(items) {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => item?.slug)
    .filter((slug) => typeof slug === "string" && slug.length > 0);
}

async function importData(fileName) {
  return import(pathToFileURL(join(DATA_DIR, fileName)).href);
}

async function loadCatalogFromModule() {
  const catalog = await importData("catalog.ts");
  return {
    source: "module",
    devices: slugsOf(catalog.devices),
    coils: slugsOf(catalog.coils),
    liquids: slugsOf(catalog.liquids),
    parts: slugsOf(catalog.parts),
  };
}

async function loadCatalogFromSource() {
  const recordsDir = join(DATA_DIR, "records");
  const readRecords = async (name) => JSON.parse(await readFile(join(recordsDir, name), "utf8"));
  const [devicesJson, coilsJson, liquidsJson, partsJson] = await Promise.all([
    readRecords("devices.json"),
    readRecords("coils.json"),
    readRecords("liquids.json"),
    readRecords("parts.json"),
  ]);

  return {
    source: "json",
    devices: slugsOf(devicesJson),
    coils: slugsOf(coilsJson),
    liquids: slugsOf(liquidsJson),
    parts: slugsOf(partsJson),
  };
}

async function deriveEntries() {
  let catalog;
  try {
    catalog = await loadCatalogFromModule();
  } catch (error) {
    if (process.env.DEBUG) {
      console.error(`[sitemap] import TS falló, uso parser de fuentes: ${error.message}`);
    }
    catalog = await loadCatalogFromSource();
  }

  const seen = new Set();
  const entries = [];

  const add = (path, changefreq, priority) => {
    if (seen.has(path)) return;
    seen.add(path);
    entries.push({
      loc: `${SITE_BASE}${path}`,
      lastmod: LASTMOD,
      changefreq,
      priority,
    });
  };

  for (const route of STATIC_ROUTES) add(route.path, route.changefreq, route.priority);

  for (const { prefix, key } of DOMAIN_ROUTES) {
    for (const slug of catalog[key]) add(`${prefix}/${slug}`, "monthly", "0.6");
  }

  return { entries, source: catalog.source, catalog };
}

function escapeXml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function renderSitemap(entries) {
  const body = entries
    .map((entry) =>
      [
        "  <url>",
        `    <loc>${escapeXml(entry.loc)}</loc>`,
        `    <lastmod>${entry.lastmod}</lastmod>`,
        `    <changefreq>${entry.changefreq}</changefreq>`,
        `    <priority>${entry.priority}</priority>`,
        "  </url>",
      ].join("\n"),
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

async function main() {
  const { entries, source, catalog } = await deriveEntries();
  if (entries.length === 0) {
    throw new Error("sitemap sin URLs: el catálogo no se pudo derivar");
  }

  await mkdir(dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, renderSitemap(entries), "utf8");

  const fichas =
    catalog.devices.length + catalog.coils.length + catalog.liquids.length + catalog.parts.length;
  console.log(
    `sitemap: ${entries.length} URLs (${STATIC_ROUTES.length} estáticas, ${fichas} fichas) · fuente=${source} · base=${SITE_BASE}`,
  );
}

main().catch((error) => {
  console.error(`[sitemap] ${error.message}`);
  process.exitCode = 1;
});
