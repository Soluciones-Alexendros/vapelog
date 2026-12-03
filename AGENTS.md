# AGENTS.md

### Propósito de este documento

- **Objetivos:** Fijar el contrato operativo para agentes de código y el rol
  Mantenedor: fuentes de verdad, autonomía, comandos y Definition of Done.
- **Estructura:** Destinatarios → fuentes de verdad → unidad de trabajo →
  autonomía → stack y comandos → convenciones → layout → Definition of Done →
  §9 producto.
- **Contenido a integrar según contexto:** Adapta layout, scripts pnpm y
  umbrales de cobertura de este catálogo. No reintroduzcas auth, multiplayer
  ni broker Grok sin ADR. No inventes datos de fichas.

**Destinatarios:** agentes de código y el rol Mantenedor.  
**Propósito:** contrato operativo. Homogeneizamos **nombres y contratos**, no
el lenguaje ni la UI del producto.

## Fuentes de verdad (orden)

1. [README.md](./README.md)
2. Este archivo
3. [ARCHITECTURE.md](./ARCHITECTURE.md)
4. [docs/architecture/decisions/](./docs/architecture/decisions/)
5. [CONTRIBUTING.md](./CONTRIBUTING.md)
6. [SECURITY.md](./SECURITY.md)
7. [SUPPORT.md](./SUPPORT.md) y [docs/runbooks/](./docs/runbooks/)

No reinventes requisitos. Si falta ancla, paras y preguntas.

## Unidad de trabajo

```
Objetivo: <resultado verificable>
Traza: <ADR / issue / ruta>
Alcance: <archivos>
Exclusiones: <qué no harás>
Pruebas: pnpm test / pnpm run smoke
```

## Autonomía

- Puedes editar código, tests y docs del alcance acordado.
- No crees repos, ni pushes, ni compras, ni cambies DNS sin confirmación.
- No inventes especificaciones de producto: si la fuente no publica el dato,
  la casilla queda `Sin dato publicado`.

## Stack y comandos

- Node 22, pnpm, TanStack Start, React 19, Tailwind v4, OKLCH.
- `pnpm run typecheck` · `pnpm run lint` · `pnpm test` · `pnpm run build` ·
  `pnpm run smoke` · `pnpm run icons` · `pnpm run sitemap` · `pnpm run images` ·
  `pnpm run a11y` · `pnpm run visual-smoke` · `pnpm run aceptacion:capturas` ·
  `make validate`.

## Convenciones

- Español en docs contractuales; Conventional Commits.
- Meta-sección «### Propósito de este documento» tras el H1 en `.md`
  contractuales.
- Tokens semánticos shadcn (`bg-background`, `text-foreground`, `bg-card`…).

## Layout

```
src/components/   UI y fichas
src/data/         catálogo tipado + lógica + tests
src/routes/       TanStack Router
assets/catalog/   imágenes fuente originales (tracked, no se sirven)
public/catalog/   variantes webp/avif generadas (regenerar con `pnpm run images`)
docs/             arquitectura, guías, runbooks
scripts/          smoke, check-env, brand-check, browser-smoke(+verdict), a11y-pass, release, build-icons, build-sitemap, build-images, visual-smoke, aceptacion-v2-capturas
```

## Definition of Done

- Typecheck, lint y tests verdes.
- Cobertura de líneas ≥ 70 % (ámbito: `src/data/` + `scripts/`, runner
  node:test) en el job `test` de CI.
- Build + smoke OK si tocas rutas o el shell.
- Docs/ADR actualizados si cambia arquitectura o contratos.

## §9 — Hechos de producto (Vapelog)

- Catálogo de referencia para adultos (UE/España). No es tienda ni vende
  nicotina.
- Dominios: dispositivos, resistencias (coils), líquidos, componentes.
- Marca visible: **Vapelog** (no «Archivo 510»). `archiveId` es identificador
  de ficha, no marca.
- Compatibilidad eléctrica/nativa/kit y calculadoras (nicokit) viven en
  `src/data/logic.ts` y rutas `/compatibilidad`, `/herramientas`.
- Temas claro y oscuro con clase `.dark` y persistencia `vapelog-theme`.
- Fuera de alcance salvo ADR: auth de usuarios, multiplayer, PWA Grok,
  conectores de plataforma.

## Learned User Preferences

- Tras mergear a `main`, verificar pipelines verdes y limpiar ramas locales/remotas
  para dejar solo `main`.
- No debilitar tests para pasar gates; si falla la instalación de un navegador u
  otra dependencia de aceptación, marcar `BLOQUEADO`, no `PASS`.
- UI sobria y técnica (referencia Grok/xAI): sin neón, glow ni adornos que
  compitan con el contenido; semántica y a11y antes que efectos.
- El nombre accesible debe coincidir con el texto visible; atajos `<kbd>` fuera
  del nombre (`aria-hidden` / hermanos) o vía `aria-keyshortcuts`.
- Preferir automatización por webhooks frente a scripts locales frágiles de
  polling para seguimiento de preview/CI.

## Learned Workspace Facts

- Ruta canónica del repo: `/home/alexendros/Work/web/vapelog` (GitHub
  `Soluciones-Alexendros/vapelog`).
- Node local vía mise (Node 22.x), alineado con el stack del contrato.
- Gates de aceptación relevantes: `scripts/a11y-pass.mjs`, matriz de navegador y
  el check `preview-e2e`.
- Dirección visual vigente tras la migración: estética técnica sobria coherente
  con las referencias Grok/xAI aprobadas.
