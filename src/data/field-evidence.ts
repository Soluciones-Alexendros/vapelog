/**
 * Une FieldEvidence a cada campo en runtime.
 * No inventa fechas: si la etiqueta no trae `consultado YYYY-MM-DD`,
 * `consultedAt` queda null y la fecha se muestra como no publicada.
 */
import {
  consultedAtFromLabel,
  sourceIdFromUrl,
  sourceKindFromConfidence,
} from "./source-registry.ts";
import { evidenceIsPublishable, type FieldEvidence } from "./evidence.ts";
import { UNPUBLISHED_DISPLAY } from "./unpublished.ts";
import type { CatalogItem } from "./types.ts";

export function fieldEvidenceFor(item: CatalogItem, field: string): FieldEvidence | null {
  const source = item.sources.find((entry) => entry.url.trim() !== "");
  if (!source) return null;
  return {
    field,
    sourceId: sourceIdFromUrl(source.url),
    sourceKind: sourceKindFromConfidence(item.confidence),
    verification: "unverified",
    nature: "declared",
    consultedAt: consultedAtFromLabel(source.label),
    locator: source.url,
  };
}

export function fieldEvidenceList(item: CatalogItem, fields: readonly string[]): FieldEvidence[] {
  return fields
    .map((field) => fieldEvidenceFor(item, field))
    .filter((row): row is FieldEvidence => row != null);
}

export function consultedAtDisplay(evidence: FieldEvidence | null): string {
  const consultedAt = evidence?.consultedAt?.trim() ?? "";
  return consultedAt ? consultedAt : UNPUBLISHED_DISPLAY;
}

export function fieldValueIsPublishable(item: CatalogItem, field: string): boolean {
  const evidence = fieldEvidenceFor(item, field);
  if (!evidence) return false;
  return evidenceIsPublishable(evidence);
}
