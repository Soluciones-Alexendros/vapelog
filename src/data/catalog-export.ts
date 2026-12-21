/**
 * Instantánea de uso/integración. Deriva del JSON publicado; no añade fichas.
 */
import {
  brands,
  coils,
  devices,
  liquidGenres,
  liquids,
  parts,
  platforms,
  taxa,
  withdrawnRecords,
} from "./catalog.ts";
import type { WithdrawnRecord } from "./catalog.ts";
import { hasCatalogPhoto } from "./images.ts";
import { catalogSources, type CatalogSource } from "./source-registry.ts";
import type { Brand, Coil, Device, Genre, Liquid, Part, Platform, Taxon } from "./types.ts";
import { CATALOG_REVISION, SCHEMA_VERSION } from "./types.ts";

export const EXPORT_SCHEMA_VERSION = "1.0.0" as const;

export interface CatalogExportPhoto {
  slug: string;
  hasPhoto: boolean;
}

export interface CatalogExport {
  exportSchemaVersion: typeof EXPORT_SCHEMA_VERSION;
  schemaVersion: typeof SCHEMA_VERSION;
  catalogRevision: typeof CATALOG_REVISION;
  dictionaries: {
    brands: Brand[];
    platforms: Platform[];
    taxa: Taxon[];
    liquidGenres: Genre[];
  };
  records: {
    devices: Device[];
    coils: Coil[];
    liquids: Liquid[];
    parts: Part[];
  };
  sources: CatalogSource[];
  photos: CatalogExportPhoto[];
  withdrawn: WithdrawnRecord[];
}

export function exportCatalog(): CatalogExport {
  const items = [...devices, ...coils, ...liquids, ...parts];
  return {
    exportSchemaVersion: EXPORT_SCHEMA_VERSION,
    schemaVersion: SCHEMA_VERSION,
    catalogRevision: CATALOG_REVISION,
    dictionaries: {
      brands: [...brands],
      platforms: [...platforms],
      taxa: [...taxa],
      liquidGenres: [...liquidGenres],
    },
    records: {
      devices: [...devices],
      coils: [...coils],
      liquids: [...liquids],
      parts: [...parts],
    },
    sources: catalogSources(items),
    photos: items.map((item) => ({ slug: item.slug, hasPhoto: hasCatalogPhoto(item.slug) })),
    withdrawn: [...withdrawnRecords],
  };
}
