import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { coils, devices, liquids, parts } from "./catalog.ts";
import { parseCompatSearch } from "../components/compat-search.ts";
import {
  compatLabTone,
  compatLabel,
  compatTone,
  confidenceLabel,
  domainLabel,
  domainPath,
  evaluationStatusLabel,
  fitLabel,
  fitTone,
  formatPlain,
  itemTpd,
  liquidFitVariationMeta,
  toneBgClass,
  toneBorderClass,
  toneTextClass,
  tpdLabel,
  tpdTone,
} from "../components/labels.ts";
import { cn } from "../lib/cn.ts";
import { kindOf, KIND_LABEL } from "../lib/kind.ts";
import {
  absoluteUrl,
  breadcrumbJsonLd,
  buildHead,
  DEFAULT_OG_IMAGE,
  productJsonLd,
  SITE_BASE,
} from "../lib/seo.ts";
import {
  prefersReducedMotion,
  startViewTransition,
  supportsViewTransitions,
  transitionNameForPhoto,
} from "../lib/view-transition.ts";
import { resolveStorage, sessionStore, localStore } from "../lib/browser-store.ts";
import { slugExistsInCatalog } from "../lib/compare-store.ts";
import type { LiquidVariation } from "./types.ts";

describe("helpers de UI y SEO", () => {
  it("cn combina clases y resuelve conflictos de Tailwind", () => {
    assert.equal(cn("px-2", "px-4"), "px-4");
    assert.ok(cn("text-sm", "font-medium").includes("text-sm"));
    assert.equal(cn("text-sm", undefined, null, "font-medium").includes("hidden"), false);
  });

  it("kindOf y etiquetas de dominio", () => {
    assert.equal(kindOf("device"), "dispositivo");
    assert.equal(kindOf("coil"), "resistencia");
    assert.equal(kindOf("liquid"), "liquido");
    assert.equal(kindOf("part"), "componente");
    assert.equal(KIND_LABEL.liquido.full, "Líquido");
    assert.equal(domainLabel("device"), "Dispositivo");
    assert.equal(domainLabel("coil"), "Resistencia");
    assert.equal(domainLabel("part"), "Componente");
    assert.equal(domainLabel("liquid"), "Líquido");
    assert.equal(domainPath("device"), "/dispositivos");
    assert.equal(domainPath("coil"), "/resistencias");
    assert.equal(domainPath("part"), "/componentes");
    assert.equal(domainPath("liquid"), "/liquidos");
  });

  it("etiquetas TPD, confianza, compatibilidad y tonos", () => {
    assert.equal(formatPlain(3.333), "3,33");
    assert.equal(confidenceLabel("fabricante"), "Fabricante");
    assert.equal(confidenceLabel("ficha"), "Ficha técnica");
    assert.equal(confidenceLabel("distribuidor"), "Distribuidor");
    assert.equal(itemTpd(devices[0]!), devices[0]!.tpd);
    assert.equal(itemTpd({ ...coils[0]!, tpd: undefined }), "desconocido");
    assert.equal(itemTpd(parts[0]!), "no-aplica");
    assert.equal(typeof itemTpd(liquids[0]!), "string");
    for (const status of [
      "si",
      "parcial",
      "incompleto",
      "no",
      "no-aplica",
      "desconocido",
    ] as const) {
      assert.ok(tpdLabel(status).length > 0);
      assert.ok(tpdTone(status).length > 0);
    }
    for (const kind of ["nativa", "kit", "electrica", "no"] as const) {
      assert.ok(compatLabel(kind).length > 0);
      assert.ok(compatTone(kind).length > 0);
    }
    for (const status of [
      "match",
      "mismatch",
      "unknown",
      "conditional",
      "not_applicable",
    ] as const) {
      assert.ok(evaluationStatusLabel(status).length > 0);
    }
    assert.equal(
      compatLabTone({ kind: "no", physical: "match", electrical: "match", operating: "match" }),
      "warning",
    );
    assert.equal(
      compatLabTone({
        kind: "nativa",
        physical: "mismatch",
        electrical: "match",
        operating: "match",
      }),
      "warning",
    );
    assert.equal(
      compatLabTone({
        kind: "nativa",
        physical: "match",
        electrical: "unknown",
        operating: "match",
      }),
      "info",
    );
    assert.equal(
      compatLabTone({
        kind: "nativa",
        physical: "match",
        electrical: "match",
        operating: "unknown",
      }),
      "info",
    );
    assert.equal(
      compatLabTone({
        kind: "nativa",
        physical: "not_applicable",
        electrical: "match",
        operating: "unknown",
      }),
      "success",
    );
    for (const fit of ["directo", "posible", "preparacion", "evitar"] as const) {
      assert.ok(fitLabel(fit).length > 0);
      assert.ok(fitTone(fit).length > 0);
    }
    for (const tone of ["success", "warning", "info", "primary", "muted"] as const) {
      assert.ok(toneTextClass(tone).length > 0);
      assert.ok(toneBorderClass(tone).length > 0);
      assert.ok(toneBgClass(tone).length > 0);
    }
  });

  it("liquidFitVariationMeta no inventa nicotina ni ratio", () => {
    const unpublished: LiquidVariation = {
      id: "u",
      label: "sin datos",
      fillVolumeMl: Number.NaN,
      containerCapacityMl: 10,
      nicotineMgPerMl: null,
      ratioVgPct: null,
      ratioPgPct: null,
    };
    const meta = liquidFitVariationMeta(unpublished, true);
    assert.equal(meta.volumeText, "Sin dato publicado");
    assert.equal(meta.nicotineText, "Sin dato publicado");
    assert.equal(meta.ratioText, "Sin dato publicado");
    assert.equal(meta.preparationNote, "Requiere preparación");
    const zero = liquidFitVariationMeta(
      { ...unpublished, fillVolumeMl: 10, nicotineMgPerMl: 0, ratioVgPct: 50, ratioPgPct: 50 },
      false,
    );
    assert.equal(zero.nicotineText, "0 mg/ml");
    assert.equal(zero.preparationNote, null);
    const nic = liquidFitVariationMeta(
      { ...unpublished, fillVolumeMl: 10, nicotineMgPerMl: 12, ratioVgPct: 50, ratioPgPct: 50 },
      false,
    );
    assert.match(nic.nicotineText, /12/);
  });

  it("parseCompatSearch solo acepta strings", () => {
    assert.deepEqual(parseCompatSearch({ device: "xros", coil: "corex" }), {
      device: "xros",
      coil: "corex",
    });
    assert.deepEqual(parseCompatSearch({ device: 1, coil: null }), {
      device: undefined,
      coil: undefined,
    });
  });

  it("SEO construye URLs absolutas, head y JSON-LD", () => {
    assert.equal(absoluteUrl("https://example.test/a"), "https://example.test/a");
    assert.equal(absoluteUrl("/archivo"), `${SITE_BASE}/archivo`);
    assert.equal(absoluteUrl("archivo"), `${SITE_BASE}/archivo`);
    const head = buildHead({
      title: "Vapelog",
      description: "Catálogo",
      path: "/",
    });
    assert.ok(head.meta.length > 0);
    assert.equal(head.links[0]?.rel, "canonical");
    const custom = buildHead({
      title: "Ficha",
      description: "Desc",
      path: "/dispositivos/x",
      image: "/catalog/x.webp",
      type: "article",
    });
    assert.ok(custom.meta.some((entry) => "property" in entry && entry.property === "og:type"));
    const product = productJsonLd({
      name: "XROS 4",
      brand: "Vaporesso",
      category: "dispositivo",
      url: "/dispositivos/vaporesso-xros-4",
      image: DEFAULT_OG_IMAGE,
      description: "Pod",
    });
    assert.equal(product["@type"], "Product");
    assert.ok(product.brand);
    const crumbs = breadcrumbJsonLd([{ name: "Inicio", url: "/" }]);
    assert.equal(crumbs.itemListElement[0]?.position, 1);
  });

  it("view transitions sanitiza el slug y cae a update síncrono sin API", () => {
    assert.equal(transitionNameForPhoto("XROS 4!"), "vapelog-photo-xros-4");
    assert.equal(transitionNameForPhoto("@@@"), "vapelog-photo-ficha");
    assert.equal(typeof prefersReducedMotion(), "boolean");
    assert.equal(typeof supportsViewTransitions(), "boolean");
    let ran = false;
    startViewTransition(() => {
      ran = true;
    });
    assert.equal(ran, true);
  });

  it("storage helpers y lookup de comparación", () => {
    assert.equal(
      resolveStorage(() => undefined),
      null,
    );
    assert.equal(
      resolveStorage(() => {
        throw new Error("blocked");
      }),
      null,
    );
    const memory = {
      getItem: () => "ok",
      setItem: () => undefined,
    };
    assert.equal(
      resolveStorage(() => memory),
      memory,
    );
    assert.equal(sessionStore() === null || typeof sessionStore()?.getItem === "function", true);
    assert.equal(localStore() === null || typeof localStore()?.getItem === "function", true);

    const lookup = {
      device: (slug: string) => (slug === "a" ? {} : undefined),
      coil: (slug: string) => (slug === "b" ? {} : undefined),
      liquid: (slug: string) => (slug === "c" ? {} : undefined),
      part: (slug: string) => (slug === "d" ? {} : undefined),
    };
    assert.equal(slugExistsInCatalog("device", "a", lookup), true);
    assert.equal(slugExistsInCatalog("coil", "b", lookup), true);
    assert.equal(slugExistsInCatalog("liquid", "c", lookup), true);
    assert.equal(slugExistsInCatalog("part", "d", lookup), true);
    assert.equal(slugExistsInCatalog("part", "z", lookup), false);
  });
});
