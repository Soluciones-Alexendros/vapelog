import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { catalogImage, hasCatalogPhoto, productImage, productImageSource } from "./images.ts";

describe("imágenes de catálogo", () => {
  it("hasCatalogPhoto distingue ficha con y sin original", () => {
    assert.equal(hasCatalogPhoto("vaporesso-xros-4"), true);
    assert.equal(hasCatalogPhoto("ficha-sin-foto-xyz"), false);
  });

  it("productImage resuelve manifiesto y variantes de una ficha publicada", () => {
    const image = productImage("vaporesso-xros-4");
    assert.ok(image);
    assert.ok(image!.width > 0);
    assert.ok(image!.height > 0);
    assert.ok(image!.variants.length > 0);
    assert.match(image!.original, /vaporesso-xros-4/);
  });

  it("productImage y catalogImage devuelven undefined sin foto", () => {
    assert.equal(productImage("ficha-sin-foto-xyz"), undefined);
    assert.equal(productImageSource("ficha-sin-foto-xyz"), undefined);
    assert.equal(catalogImage("ficha-sin-foto-xyz"), undefined);
  });

  it("productImageSource prefiere el WebP de mayor ancho", () => {
    const src = productImageSource("vaporesso-xros-4");
    assert.ok(src);
    assert.match(src!, /\.webp$/);
    assert.equal(catalogImage("vaporesso-xros-4"), src);
  });
});
