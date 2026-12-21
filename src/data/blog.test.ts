import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { blogPosts, categoryLabel, formatPostDate, postBySlug } from "./blog.ts";

describe("blog residual", () => {
  it("no publica artículos: el listado está vacío", () => {
    assert.deepEqual(blogPosts, []);
    assert.equal(postBySlug("cualquier-slug"), undefined);
  });

  it("etiqueta las categorías residuales", () => {
    assert.equal(categoryLabel("estudio"), "Estudio");
    assert.equal(categoryLabel("opinion"), "Opinión");
  });

  it("formatea una fecha ISO y deja pasar un valor incompleto", () => {
    const formatted = formatPostDate("2026-10-17");
    assert.match(formatted, /2026/);
    assert.match(formatted, /octubre/i);
    assert.equal(formatPostDate("2026-10"), "2026-10");
    assert.equal(formatPostDate("sin-fecha"), "sin-fecha");
  });
});
