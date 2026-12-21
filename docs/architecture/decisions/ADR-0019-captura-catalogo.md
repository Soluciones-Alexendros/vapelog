# ADR-0019 — Captura, integración y uso del catálogo

### Propósito de este documento

- **Objetivos:** Fijar el contrato de lote JSON, la fuente de verdad JSON,
  la retirada de fichas sin URL y la unión de `FieldEvidence` en runtime.
- **Estructura:** Estado → contexto → decisión → consecuencias.
- **Contenido a integrar según contexto:** `src/data/records/`,
  `src/data/capture.ts`, `src/data/field-evidence.ts`,
  [guía de datos](../../guides/datos-producto.md).

## Estado

Aceptado (2026-12-21)

## Contexto

El catálogo vivía en módulos TypeScript. Siete fichas no tenían URL de
fuente. `FieldEvidence` existía sin unirse a las fichas. Las fechas de
consulta no están publicadas campo a campo.

## Decisión

1. **`archiveId`:** se conserva el prefijo `A510-`. Es identificador de
   ficha, no la marca Vapelog.
2. **Fuente de verdad:** JSON en `src/data/records/` (`dictionaries`,
   `devices`, `coils`, `liquids`, `parts`, `withdrawn`). `catalog.ts` solo
   carga y tipa esos ficheros. Los `.ts` históricos de semilla no se leen
   en runtime.
3. **Fichas sin URL:** se retiran del catálogo publicado hasta que exista
   una URL citada. No se inventan fuentes. Quedan en `withdrawn.json`.
4. **`FieldEvidence`:** se une en runtime a cada campo con valor. Si la
   etiqueta de fuente no trae `consultado YYYY-MM-DD`, `consultedAt` es
   `null` y la fecha se muestra como `Sin dato publicado`. No se marca
   `verified` sin fecha.
5. **Lote de captura:** importa y exporta. No genera el TypeScript del
   catálogo ni escribe `src/data/records/`.
6. **Huecos de especificación:** siguen en `null`; la UI muestra
   `Sin dato publicado`.

## Consecuencias

- `SCHEMA_VERSION` `1.5.0`; `CATALOG_REVISION`
  `2026-12-21.json-retirada-sin-fuente`.
- El SQL objetivo sigue sin ser runtime.
- Reponer una ficha retirada exige un lote con URL real y edición del JSON.
