import { Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { brandById } from "@/data/catalog";
import { normalize } from "@/data/logic";
import { exampleCount, exampleQueries, itemsFor } from "@/data/search";
import type { Domain } from "@/data/types";
import { domainLabel } from "@/components/labels";
import { FichaLink } from "@/components/ficha-link";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/**
 * Paleta de comandos y búsqueda (F7).
 *
 * Lee `src/data/search.ts` (`itemsFor`, `exampleQueries`) sin nuevas
 * dependencias (Radix Dialog ya está). Atajos `/` y Ctrl/Cmd+K para abrir,
 * `Esc` para cerrar (Radix), navegación por teclado con flechas entre
 * enlaces, accesible con rol `dialog` + título/descripción ARIA.
 */

const COMMANDS = [
  { id: "inicio", label: "Inicio", hint: "Catálogo técnico", to: "/" },
  {
    id: "dispositivos",
    label: "Dispositivos",
    hint: "Formato, vatios y batería",
    to: "/dispositivos",
  },
  {
    id: "resistencias",
    label: "Resistencias",
    hint: "Ohmios, calada y malla",
    to: "/resistencias",
  },
  { id: "liquidos", label: "Líquidos", hint: "Sales y shortfill", to: "/liquidos" },
  { id: "componentes", label: "Componentes", hint: "Celdas y boquillas", to: "/componentes" },
  { id: "buscar", label: "Resultados", hint: "Por característica", to: "/buscar" },
  {
    id: "cruce",
    label: "Compatibilidad",
    hint: "Dispositivo × resistencia",
    to: "/compatibilidad",
  },
  { id: "calculo", label: "Calculadoras", hint: "Ohm y nicokit", to: "/herramientas" },
  { id: "tabla", label: "Catálogo completo", hint: "Todas las fichas", to: "/archivo" },
  { id: "modelo", label: "Modelo de datos", hint: "Cómo se organiza el archivo", to: "/modelo" },
  { id: "comparar", label: "Comparador", hint: "Hasta cuatro fichas", to: "/comparar" },
] as const;

type CommandTo = (typeof COMMANDS)[number]["to"];

interface FichaHit {
  id: string;
  domain: Domain;
  slug: string;
  name: string;
  brand: string;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function resultAnchors(list: HTMLElement | null): HTMLAnchorElement[] {
  if (!list) return [];
  return Array.from(list.querySelectorAll<HTMLAnchorElement>("a"));
}

function chordLabel(): string {
  if (typeof navigator === "undefined") return "Ctrl K";
  const platform = navigator.platform ?? "";
  const ua = navigator.userAgent ?? "";
  const mac = /Mac|iPhone|iPad|iPod/.test(platform) || /Mac OS|iPhone|iPad|iPod/.test(ua);
  return mac ? "⌘K" : "Ctrl K";
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [modChord, setModChord] = useState("Ctrl K");
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Atajos `/` y Ctrl/Cmd+K (fuera de campos editables).
  useEffect(() => {
    if (open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      const chordK =
        (event.key === "k" || event.key === "K") &&
        (event.metaKey || event.ctrlKey) &&
        !event.altKey;
      const slash = event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey;
      if (!chordK && !slash) return;
      if (isEditableTarget(event.target)) return;
      event.preventDefault();
      setQ("");
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    // Etiqueta del atajo según plataforma; SSR arranca con Ctrl K.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setModChord(chordLabel());
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const hits = useMemo<FichaHit[]>(() => {
    const needle = normalize(q.trim());
    if (!needle) return [];
    const domains: Domain[] = ["device", "coil", "liquid", "part"];
    const out: FichaHit[] = [];
    for (const domain of domains) {
      for (const item of itemsFor(domain)) {
        const brand = brandById(item.brandId)?.name ?? "";
        const haystack = normalize(`${item.name} ${brand} ${item.archiveId} ${item.summary}`);
        if (!haystack.includes(needle)) continue;
        out.push({ id: item.id, domain, slug: item.slug, name: item.name, brand });
        if (out.length >= 8) return out;
      }
    }
    return out;
  }, [q]);

  const commands = useMemo<{ id: string; label: string; hint: string; to: CommandTo }[]>(() => {
    const needle = normalize(q.trim());
    if (!needle) return [...COMMANDS];
    return COMMANDS.filter((command) =>
      normalize(`${command.label} ${command.hint}`).includes(needle),
    );
  }, [q]);

  const close = () => setOpen(false);

  const focusResult = (index: number) => {
    const anchors = resultAnchors(listRef.current);
    if (anchors.length === 0) return;
    const clamped = ((index % anchors.length) + anchors.length) % anchors.length;
    anchors[clamped]?.focus();
  };

  // Flechas entre resultados: un solo manejador en el contenedor (burbujeo
  // desde cualquier enlace), así las fichas (FichaLink) no necesitan props.
  const onListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const target = event.target;
    if (!(target instanceof HTMLAnchorElement)) return;
    const anchors = resultAnchors(listRef.current);
    const at = anchors.indexOf(target);
    if (at < 0) return;
    event.preventDefault();
    if (event.key === "ArrowDown") focusResult(at + 1);
    else if (at === 0) inputRef.current?.focus();
    else focusResult(at - 1);
  };

  return (
    <>
      <span className="inline-flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setQ("");
            setOpen(true);
          }}
          aria-labelledby="command-palette-trigger-label"
          aria-keyshortcuts="/ Control+K Meta+K"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-sm px-2 text-sm text-muted-foreground hover:text-foreground focus-visible:text-foreground"
        >
          <Search className="size-4" aria-hidden />
          <span id="command-palette-trigger-label" className="hidden md:inline">
            Buscar
          </span>
        </button>
        <kbd
          aria-hidden
          className="hidden rounded-sm border border-border px-1 text-xs text-muted-foreground md:inline"
        >
          /
        </kbd>
        <kbd
          aria-hidden
          className="hidden rounded-sm border border-border px-1 text-xs text-muted-foreground md:inline"
        >
          {modChord}
        </kbd>
      </span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          aria-label="Buscar en Vapelog"
          className="max-h-[80dvh] overflow-y-auto"
          onOpenAutoFocus={(event) => {
            // El input ya recibe foco por efecto; evita el scroll de Radix.
            event.preventDefault();
            inputRef.current?.focus();
          }}
        >
          <DialogTitle>Buscar en Vapelog</DialogTitle>
          <DialogDescription>
            Fichas y secciones del archivo. Pulsa / o Ctrl/Cmd+K para abrir y Esc para cerrar; las
            flechas mueven el foco entre resultados.
          </DialogDescription>
          <div className="mt-4">
            <label className="sr-only" htmlFor="paleta-q">
              Buscar fichas y secciones
            </label>
            <div className="flex items-center gap-2">
              <span aria-hidden="true" className="font-mono text-lg text-primary">
                &gt;
              </span>
              <Input
                id="paleta-q"
                ref={inputRef}
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="XROS, 0,4 Ω, sales…"
                autoComplete="off"
                aria-controls="paleta-lista"
                className="font-mono"
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown") {
                    event.preventDefault();
                    focusResult(0);
                  }
                }}
              />
            </div>
          </div>
          <div
            ref={listRef}
            id="paleta-lista"
            role="group"
            aria-label="Resultados"
            onKeyDown={onListKeyDown}
          >
            <p className="mt-4 text-sm text-muted-foreground" aria-live="polite">
              {hits.length} fichas · {commands.length} secciones
            </p>
            {hits.length > 0 ? (
              <section aria-label="Fichas" className="mt-3">
                <h3 className="text-xs font-medium tracking-widest text-muted-foreground uppercase">
                  Fichas
                </h3>
                <ul className="mt-2 flex flex-col gap-1">
                  {hits.map((hit) => (
                    <li key={hit.id}>
                      <FichaLink
                        domain={hit.domain}
                        slug={hit.slug}
                        onNavigate={close}
                        className="flex min-h-11 flex-col justify-center rounded-sm px-3 py-1.5 hover:bg-muted focus-visible:bg-muted"
                      >
                        <span className="font-mono text-sm text-foreground">
                          {domainLabel(hit.domain)} · {hit.name}
                        </span>
                        <span className="text-xs text-muted-foreground">{hit.brand}</span>
                      </FichaLink>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {commands.length > 0 ? (
              <section aria-label="Secciones" className="mt-4">
                <h3 className="text-xs font-medium tracking-widest text-muted-foreground uppercase">
                  Secciones
                </h3>
                <ul className="mt-2 flex flex-col gap-1">
                  {commands.map((command) => (
                    <li key={command.id}>
                      <Link
                        to={command.to}
                        onClick={close}
                        className="flex min-h-11 flex-col justify-center rounded-sm px-3 py-1.5 hover:bg-muted focus-visible:bg-muted"
                      >
                        <span className="text-sm text-foreground">{command.label}</span>
                        <span className="text-xs text-muted-foreground">{command.hint}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {q.trim() && hits.length === 0 && commands.length === 0 ? (
              <p className="mt-4 rounded-md border border-border p-4 text-sm text-muted-foreground">
                Sin coincidencias en el archivo. Prueba con marca, modelo u ohmios.
              </p>
            ) : null}
            {!q.trim() ? (
              <section aria-label="Consultas armadas" className="mt-4">
                <h3 className="text-xs font-medium tracking-widest text-muted-foreground uppercase">
                  Consultas armadas
                </h3>
                <ul className="mt-2 flex flex-col gap-1">
                  {exampleQueries.slice(0, 3).map((example) => (
                    <li key={example.id}>
                      <Link
                        to={
                          example.domain === "coil"
                            ? "/resistencias"
                            : example.domain === "device"
                              ? "/dispositivos"
                              : "/liquidos"
                        }
                        search={example.search}
                        onClick={close}
                        className="flex min-h-11 flex-col justify-center rounded-sm px-3 py-1.5 hover:bg-muted focus-visible:bg-muted"
                      >
                        <span className="text-sm text-foreground">
                          {example.title} · {exampleCount(example)} fichas
                        </span>
                        <span className="text-xs text-muted-foreground">{example.text}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
