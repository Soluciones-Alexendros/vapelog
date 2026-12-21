/**
 * Catálogo publicado. La fuente de verdad son los JSON de `src/data/records/`.
 * Los módulos TypeScript históricos no se cargan en runtime.
 */
import type {
  Brand,
  Coil,
  Device,
  Genre,
  Liquid,
  LiquidVariation,
  Part,
  Platform,
  Taxon,
  TpdStatus,
  CatalogItem,
} from "./types.ts";
import { aggregateVariationTpd } from "./tpd.ts";
import dictionaries from "./records/dictionaries.json" with { type: "json" };
import devicesJson from "./records/devices.json" with { type: "json" };
import coilsJson from "./records/coils.json" with { type: "json" };
import liquidsJson from "./records/liquids.json" with { type: "json" };
import partsJson from "./records/parts.json" with { type: "json" };
import withdrawnJson from "./records/withdrawn.json" with { type: "json" };

export interface WithdrawnRecord {
  reason: "sin-url-de-fuente";
  item: CatalogItem;
}

export const brands: Brand[] = dictionaries.brands as Brand[];
export const platforms: Platform[] = dictionaries.platforms as Platform[];
export const taxa: Taxon[] = dictionaries.taxa as Taxon[];
export const liquidGenres: Genre[] = dictionaries.liquidGenres as Genre[];

export const devices: Device[] = devicesJson as Device[];
export const coils: Coil[] = coilsJson as Coil[];
export const liquids: Liquid[] = liquidsJson as Liquid[];
export const parts: Part[] = partsJson as Part[];
export const withdrawnRecords: WithdrawnRecord[] = withdrawnJson as WithdrawnRecord[];

export function genreById(id: string): Genre | undefined {
  return liquidGenres.find((genre) => genre.id === id);
}

export function primaryVariation(liquid: Liquid): LiquidVariation | undefined {
  return liquid.variations[0];
}

export interface VariationRange {
  count: number;
  fillVolumeMl: { min: number; max: number };
  containerCapacityMl: { min: number; max: number };
  nicotineMgPerMl: { min: number; max: number } | null;
}

export function variationRange(liquid: Liquid): VariationRange | null {
  if (liquid.variations.length === 0) return null;
  const fills = liquid.variations.map((variation) => variation.fillVolumeMl);
  const containers = liquid.variations.map((variation) => variation.containerCapacityMl);
  const strengths = liquid.variations
    .map((variation) => variation.nicotineMgPerMl)
    .filter((mg): mg is number => mg != null);
  return {
    count: liquid.variations.length,
    fillVolumeMl: { min: Math.min(...fills), max: Math.max(...fills) },
    containerCapacityMl: { min: Math.min(...containers), max: Math.max(...containers) },
    nicotineMgPerMl:
      strengths.length === 0 ? null : { min: Math.min(...strengths), max: Math.max(...strengths) },
  };
}

export function liquidTpd(liquid: Liquid): TpdStatus {
  return aggregateVariationTpd(liquid);
}

export function brandById(id: string): Brand | undefined {
  return brands.find((brand) => brand.id === id);
}

export function platformById(id: string): Platform | undefined {
  return platforms.find((platform) => platform.id === id);
}

export function taxonById(id: string): Taxon | undefined {
  return taxa.find((taxon) => taxon.id === id);
}

export function deviceBySlug(slug: string): Device | undefined {
  return devices.find((device) => device.slug === slug);
}

export function coilBySlug(slug: string): Coil | undefined {
  return coils.find((coil) => coil.slug === slug);
}

export function liquidBySlug(slug: string): Liquid | undefined {
  return liquids.find((liquid) => liquid.slug === slug);
}

export function partBySlug(slug: string): Part | undefined {
  return parts.find((part) => part.slug === slug);
}

export function withdrawnBySlug(slug: string): WithdrawnRecord | undefined {
  return withdrawnRecords.find((row) => row.item.slug === slug);
}
