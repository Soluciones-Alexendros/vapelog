/**
 * Huecos de ficha: el almacén usa `null`. La UI muestra «Sin dato publicado».
 * Esas frases no se persisten como valor de catálogo.
 */
import { publishedText } from "./measures.ts";
import { EMPTY } from "./specs.ts";

export const UNPUBLISHED_DISPLAY = EMPTY;

const PLACEHOLDER =
  /^(sin dato publicado|no publicada|no publicado|n\/?a|desconocido|unknown|-|—)$/i;

/** `true` si el texto es un marcador de hueco, no un dato de fuente. */
export function isUnpublishedPlaceholder(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (PLACEHOLDER.test(trimmed)) return true;
  return publishedText(trimmed) == null;
}

/**
 * Texto de ficha: `null` si no hay dato publicable.
 * No inventa contenido; solo normaliza huecos.
 */
export function storedText(value: string | null | undefined): string | null {
  if (value == null) return null;
  if (isUnpublishedPlaceholder(value)) return null;
  return value.trim();
}

/** Recorre un valor JSON y lista rutas cuyo texto es un marcador de hueco. */
export function unpublishedPlaceholderPaths(value: unknown, path = "$"): string[] {
  if (typeof value === "string") {
    return isUnpublishedPlaceholder(value) && value.trim() !== "" ? [path] : [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((entry, index) => unpublishedPlaceholderPaths(entry, `${path}[${index}]`));
  }
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, entry]) =>
      unpublishedPlaceholderPaths(entry, `${path}.${key}`),
    );
  }
  return [];
}
