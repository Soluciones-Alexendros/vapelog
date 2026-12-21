# Datos de producto — captura, integración y uso

### Propósito de este documento

- **Objetivos:** Contrato operativo para dar de alta, actualizar y exportar
  fichas de dispositivos, resistencias, líquidos y componentes.
- **Estructura:** Inventario → identificadores → huecos → evidencia → lote
  → CLI.
- **Contenido a integrar según contexto:** JSON en `src/data/records/`;
  validación en `src/data/validate-catalog.ts` y `src/data/capture.ts`;
  [ADR-0019](../architecture/decisions/ADR-0019-captura-catalogo.md).

## Inventario publicado

Fuente de verdad: JSON en `src/data/records/`. `catalog.ts` carga esos
ficheros. Recuento en `CATALOG_REVISION`
`2026-12-21.json-retirada-sin-fuente` / `SCHEMA_VERSION` `1.5.0`:

| Conjunto     | Cantidad                                 | Archivo                     |
| ------------ | ---------------------------------------- | --------------------------- |
| Dispositivos | 30                                       | `records/devices.json`      |
| Resistencias | 86                                       | `records/coils.json`        |
| Líquidos     | 321                                      | `records/liquids.json`      |
| Componentes  | 5                                        | `records/parts.json`        |
| Retiradas    | 7                                        | `records/withdrawn.json`    |
| Diccionarios | marcas / plataformas / taxones / géneros | `records/dictionaries.json` |

Imágenes fuente: `assets/catalog/` ( tracked, no se sirven). Variantes:
`public/catalog/` (`pnpm run images`). SQL objetivo: `public/vapelog-esquema.sql`
(no runtime). Compatibilidad y calculadoras: `src/data/logic.ts`,
`/compatibilidad`, `/herramientas`.

## Identificadores

| Campo                               | Rol                                                       |
| ----------------------------------- | --------------------------------------------------------- |
| `id`                                | Clave interna estable                                     |
| `slug`                              | Ruta pública y clave de foto                              |
| `archiveId`                         | Identificador de ficha (`A510-…`); no es la marca Vapelog |
| `brandId` / `platformIds` / taxones | Diccionarios; FK validadas                                |

## Huecos

Si la fuente no publica el valor, el campo queda `null`. La ficha muestra
`Sin dato publicado`. Un lote que guarde esa frase como valor se rechaza.

## Evidencia por campo

En runtime cada campo con valor recibe un `FieldEvidence` derivado de la
primera URL de la ficha. `consultedAt` solo se copia si la etiqueta ya
dice `consultado YYYY-MM-DD`. Si falta la fecha, esa casilla es
`Sin dato publicado`. No se inventan fechas ni se marca `verified`.

## Fichas retiradas

Siete fichas salieron del catálogo publicado por no tener URL:
`dinner-lady-lemon-tart-shortfill`, `dinner-lady-lemon-tart-sales`,
`nasty-juice-bad-blood-shortfill`, `just-juice-mango-passion-sales`,
`ivg-blue-raspberry-sales`, `halo-tribeca`, `boquilla-rosca-510`.
Siguen en `withdrawn.json` con `sources: []`. Un lote no puede
republicarlas sin URL.

## Lote de captura

```json
{
  "captureSchemaVersion": "1.0.0",
  "catalogSchemaVersion": "1.5.0",
  "catalogRevision": "2026-12-21.json-retirada-sin-fuente",
  "capturedAt": "2026-12-21T12:00:00Z",
  "operatorNote": null,
  "records": [
    {
      "intent": "alta",
      "item": {},
      "fieldEvidence": []
    }
  ]
}
```

`item` usa el mismo esquema que `Device` | `Coil` | `Liquid` | `Part`.
Esquema JSON: [captura-catalogo.schema.json](../schemas/captura-catalogo.schema.json).

Flujo: fuente publicada → lote JSON → `pnpm run catalog:capture` → revisión
editorial → PR que edita `src/data/records/*.json`. El lote no genera
TypeScript ni escribe el JSON.

## CLI

```bash
pnpm run catalog:export
pnpm run catalog:export -- --out /tmp/vapelog-catalog.json
pnpm run catalog:capture -- ./lote.json
```

La exportación incluye diccionarios, registros publicados, retiradas,
registro de fuentes (id estable por URL) y si hay foto. No añade
`exportedAt` ni fechas de consulta inventadas.
