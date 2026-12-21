/**
 * Registro de fuentes derivado del catálogo publicado.
 * El id es estable a partir de la URL; no se inventan fechas de consulta.
 */
import type { CatalogItem, Confidence, SourceRef } from "./types.ts";
import type { SourceKind } from "./evidence.ts";

export interface CatalogSource {
  id: string;
  label: string;
  url: string;
  kind: SourceKind;
  /** Solo si la etiqueta ya publica `consultado YYYY-MM-DD`. */
  consultedAt: string | null;
  itemIds: string[];
}

const CONSULTED = /consultado\s+(\d{4}-\d{2}-\d{2})/i;

/** Hash estable e isomorfo (FNV-1a 64). Evita `node:crypto` en el bundle del navegador. */
export function sourceIdFromUrl(url: string): string {
  const text = url.trim();
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < text.length; i++) {
    hash ^= BigInt(text.charCodeAt(i));
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return `src:${hash.toString(16).padStart(16, "0")}`;
}

export function consultedAtFromLabel(label: string): string | null {
  const match = label.match(CONSULTED);
  return match?.[1] ?? null;
}

export function sourceKindFromConfidence(confidence: Confidence): SourceKind {
  if (confidence === "fabricante") return "manufacturer";
  if (confidence === "distribuidor") return "distributor";
  return "archive";
}

function mergeKind(current: SourceKind, next: SourceKind): SourceKind {
  if (current === next) return current;
  if (current === "manufacturer" || next === "manufacturer") return "manufacturer";
  if (current === "distributor" || next === "distributor") return "distributor";
  return current;
}

export function catalogSources(items: readonly CatalogItem[]): CatalogSource[] {
  const byUrl = new Map<string, CatalogSource>();
  for (const item of items) {
    const kind = sourceKindFromConfidence(item.confidence);
    for (const source of item.sources) {
      upsertSource(byUrl, source, kind, item.id);
    }
  }
  return [...byUrl.values()].sort((a, b) => a.id.localeCompare(b.id));
}

function upsertSource(
  byUrl: Map<string, CatalogSource>,
  source: SourceRef,
  kind: SourceKind,
  itemId: string,
): void {
  const url = source.url.trim();
  if (!url) return;
  const existing = byUrl.get(url);
  const consultedAt = consultedAtFromLabel(source.label);
  if (!existing) {
    byUrl.set(url, {
      id: sourceIdFromUrl(url),
      label: source.label,
      url,
      kind,
      consultedAt,
      itemIds: [itemId],
    });
    return;
  }
  existing.kind = mergeKind(existing.kind, kind);
  if (!existing.itemIds.includes(itemId)) existing.itemIds.push(itemId);
  if (!existing.consultedAt && consultedAt) existing.consultedAt = consultedAt;
}
