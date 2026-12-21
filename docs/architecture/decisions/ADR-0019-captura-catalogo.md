# ADR-0019 — Captura, integración y uso del catálogo

### Propósito de este documento

- **Objetivos:** Fijar el contrato de lote JSON para altas y actualizaciones,
  sin cambiar la fuente de verdad en TypeScript ni inventar datos de ficha.
- **Estructura:** Estado → contexto → decisión → consecuencias.
- **Contenido a integrar según contexto:** `src/data/capture.ts`,
  `src/data/catalog-export.ts`, [guía de datos](../../guides/datos-producto.md).

## Estado

Aceptado (2026-12-21)

## Contexto

El catálogo publicado vive en TypeScript (`src/data/`) con `SCHEMA_VERSION` y
`CATALOG_REVISION` (ADR-0011). El SQL de `public/vapelog-esquema.sql` no es
runtime (ADR-0014). La ingestión histórica (`docs/guides/catalog-ingestion.md`)
documenta pasadas, no un formato de lote. `FieldEvidence` existe en
`src/data/evidence.ts` y no está unido a las fichas. Siete fichas publicadas
no tienen URL de fuente.

## Decisión

1. **Fuente de verdad de runtime:** sigue siendo el TypeScript del catálogo.
   Un lote de captura no se escribe solo en `catalog.ts`.
2. **Lote:** `captureSchemaVersion` `1.0.0`, `catalogSchemaVersion` igual a
   `SCHEMA_VERSION`, registros con `intent` `alta` | `actualizacion` e `item`
   del dominio (`device` | `coil` | `liquid` | `part`).
3. **Identificadores:** `id`, `slug` y `archiveId` son estables. `archiveId`
   no es la marca Vapelog. En una actualización no se reasigna `archiveId`.
4. **Huecos:** se almacenan como `null`. El lote rechaza marcadores como
   «Sin dato publicado». La UI sigue mostrando esa frase.
5. **Procedencia:** un alta exige `sources[]` con URL. Una actualización de
   ficha ya publicada sin fuente emite aviso; no se inventa la URL.
   `consultedAt` solo se deriva si la etiqueta ya dice `consultado YYYY-MM-DD`.
6. **Evidencia por campo:** `fieldEvidence` es opcional en el lote. No se
   rellena en las fichas actuales: no hay fechas de consulta publicadas para
   cada campo.
7. **Uso:** `exportCatalog()` serializa diccionarios, fichas, registro de
   fuentes y presencia de foto. CLI: `pnpm run catalog:export` y
   `pnpm run catalog:capture`.

## Consecuencias

- Las altas nuevas pasan por validación de lote + `validateCatalog`.
- Quedan decisiones de producto fuera de este ADR: prefijo `A510-*`,
  obligatoriedad retroactiva de fuente, evidencia por campo en runtime, y
  migrar la fuente de verdad a JSON o SQL.
