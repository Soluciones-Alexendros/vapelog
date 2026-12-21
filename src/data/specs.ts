import { platformById } from "./catalog.ts";
import { consultedAtDisplay, fieldEvidenceFor, fieldValueIsPublishable } from "./field-evidence.ts";
import { defsFor } from "./spec-def.ts";
import { formatPlain } from "../components/labels.ts";
import type { FieldEvidence } from "./evidence.ts";
import type { CatalogItem, Device, Liquid, LiquidVariation, Part } from "./types.ts";
import { UNPUBLISHED_DISPLAY } from "./unpublished.ts";

export const EMPTY = UNPUBLISHED_DISPLAY;

export interface SpecFact {
  key: string;
  group: string;
  groupLabel: string;
  label: string;
  display: string;
  published: boolean;
  unit: string | null;
  confidence: string | null;
  evidence: FieldEvidence | null;
  consultedAtDisplay: string;
}

export interface SpecGroup {
  id: string;
  label: string;
  facts: SpecFact[];
}

export interface CompareRow {
  key: string;
  label: string;
  values: string[];
  published: boolean[];
}

export interface RelationRow {
  key: string;
  label: string;
  value: string;
}

export function powerSummary(device: Device): string {
  const min = device.powerMinW;
  const max = device.powerMaxW;
  if (min != null && max != null) {
    return min === max ? `${formatPlain(min)} W` : `${formatPlain(min)}–${formatPlain(max)} W`;
  }
  if (max != null) return `Hasta ${formatPlain(max)} W`;
  if (min != null) return `Desde ${formatPlain(min)} W`;
  return "";
}

export function specFacts(item: CatalogItem): SpecFact[] {
  return defsFor(item.domain).map((row) => {
    const value = row.read(item);
    const hasValue = value != null && value.trim() !== "";
    const evidence = hasValue ? fieldEvidenceFor(item, row.key) : null;
    const published = hasValue && fieldValueIsPublishable(item, row.key);
    const confidence = published ? (row.confidence?.(item) ?? null) : null;
    return {
      key: row.key,
      group: row.group,
      groupLabel: row.groupLabel,
      label: row.label,
      published,
      unit: row.unit,
      confidence,
      evidence,
      consultedAtDisplay: consultedAtDisplay(evidence),
      display: published ? (row.unit ? `${value} ${row.unit}` : value!.trim()) : EMPTY,
    };
  });
}

export function specGroups(item: CatalogItem): SpecGroup[] {
  const groups: SpecGroup[] = [];
  for (const row of specFacts(item)) {
    const current = groups.find((group) => group.id === row.group);
    if (current) current.facts.push(row);
    else groups.push({ id: row.group, label: row.groupLabel, facts: [row] });
  }
  return groups;
}

export function relationRows(item: CatalogItem): RelationRow[] {
  if (item.domain === "device") return deviceRelations(item);
  if (item.domain === "coil") {
    return [{ key: "platforms", label: "Plataforma", value: names(item.platformIds) ?? EMPTY }];
  }
  if (item.domain === "part") return partRelations(item);
  return [];
}

function deviceRelations(item: Device): RelationRow[] {
  return [
    { key: "platforms", label: "Plataforma", value: names(item.platformIds) ?? EMPTY },
    {
      key: "kit_platforms",
      label: "Atomizador del kit",
      value: names(item.kitPlatformIds) ?? EMPTY,
    },
  ];
}

function partRelations(item: Part): RelationRow[] {
  return [{ key: "platforms", label: "Plataforma", value: names(item.fitsPlatformIds) ?? EMPTY }];
}

function names(ids: string[]): string | null {
  if (ids.length === 0) return null;
  return ids.map((id) => platformById(id)?.name ?? id).join(", ");
}

export function variationRows(liquid: Liquid): SpecFact[] {
  return liquid.variations.map((variation) => ({
    key: variation.id,
    group: "variaciones",
    groupLabel: "Variaciones",
    label: variation.label,
    display: variationDisplay(variation),
    published: true,
    unit: null,
    confidence: null,
    evidence: fieldEvidenceFor(liquid, variation.id),
    consultedAtDisplay: consultedAtDisplay(fieldEvidenceFor(liquid, variation.id)),
  }));
}

function variationDisplay(variation: LiquidVariation): string {
  const parts: string[] = [`${formatPlain(variation.fillVolumeMl)} ml`];
  if (variation.containerCapacityMl !== variation.fillVolumeMl) {
    parts.push(`envase ${formatPlain(variation.containerCapacityMl)} ml`);
  }
  const mg = variation.nicotineMgPerMl;
  parts.push(
    mg == null ? "nicotina sin dato" : mg > 0 ? `${formatPlain(mg)} mg/ml` : "sin nicotina",
  );
  if (variation.ratioVgPct != null && variation.ratioPgPct != null) {
    parts.push(`${variation.ratioVgPct}/${variation.ratioPgPct}`);
  }
  if (variation.lineVariant) parts.push(variation.lineVariant);
  if (variation.bottle) parts.push(variation.bottle);
  return parts.join(" · ");
}

export function compareFacts(items: CatalogItem[]): CompareRow[] {
  const first = items[0];
  if (!first) return [];
  return specFacts(first).map((row) => ({
    key: row.key,
    label: row.label,
    values: items.map(
      (item) => specFacts(item).find((factRow) => factRow.key === row.key)?.display ?? EMPTY,
    ),
    published: items.map(
      (item) => specFacts(item).find((factRow) => factRow.key === row.key)?.published ?? false,
    ),
  }));
}
