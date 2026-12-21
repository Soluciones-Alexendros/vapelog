# Datos de producto — captura, integración y uso

### Propósito de este documento

- **Objetivos:** Contrato operativo para dar de alta, actualizar y exportar
  fichas de dispositivos, resistencias, líquidos y componentes.
- **Estructura:** Inventario → identificadores → huecos → lote → CLI →
  decisiones abiertas.
- **Contenido a integrar según contexto:** Tipos en `src/data/types.ts`;
  validación en `src/data/validate-catalog.ts` y `src/data/capture.ts`;
  [ADR-0019](../architecture/decisions/ADR-0019-captura-catalogo.md).

## Inventario publicado

Fuente de verdad de runtime: TypeScript en `src/data/`. Recuento en
`CATALOG_REVISION` `2026-10-17.entidades-fisicas` / `SCHEMA_VERSION` `1.4.0`:

| Conjunto                       | Cantidad     | Archivos                                 |
| ------------------------------ | ------------ | ---------------------------------------- |
| Dispositivos                   | 30           | `catalog.ts`, `expansion.ts`             |
| Resistencias                   | 86           | `catalog.ts`, `heads.ts`, `expansion.ts` |
| Líquidos                       | 327          | `catalog.ts`, `liquids-*.ts`             |
| Componentes                    | 6            | `expansion.ts`                           |
| Marcas / plataformas / taxones | 15 / 24 / 76 | `catalog.ts`, `expansion.ts`, `heads.ts` |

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

## Lote de captura

```json
{
  "captureSchemaVersion": "1.0.0",
  "catalogSchemaVersion": "1.4.0",
  "catalogRevision": "2026-10-17.entidades-fisicas",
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
editorial → PR que edita los `.ts` del catálogo. El comando no escribe fichas.

## CLI

```bash
pnpm run catalog:export
pnpm run catalog:export -- --out /tmp/vapelog-catalog.json
pnpm run catalog:capture -- ./lote.json
```

La exportación incluye diccionarios, registros, registro de fuentes (id
estable por URL) y si hay foto. No añade `exportedAt` ni fechas de consulta
inventadas.

## Procedencia publicada

Siete fichas no tienen URL: seis líquidos (`dinner-lady-lemon-tart-shortfill`,
`dinner-lady-lemon-tart-sales`, `nasty-juice-bad-blood-shortfill`,
`just-juice-mango-passion-sales`, `ivg-blue-raspberry-sales`, `halo-tribeca`)
y el componente `boquilla-rosca-510`. El alta nueva exige fuente; esas fichas
siguen publicadas hasta una pasada de curaduría con URL real.

## Decisiones abiertas

1. ¿Sustituir el prefijo `A510-` de `archiveId`?
2. ¿Retirar o bloquear fichas publicadas sin fuente hasta citar URL?
3. ¿Unir `FieldEvidence` a cada campo en runtime?
4. ¿Pasar la fuente de verdad de TypeScript a JSON o a Postgres?
5. ¿Generar el TypeScript del catálogo desde el lote, sin edición manual?
