import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadLibrary } from "../src/lib/content.ts";
import { localCloneDir } from "../src/lib/git.ts";

const loadRack = () => loadLibrary({ contentDir: join(import.meta.dirname, "../content") }).sets.find((s) => s.id === "rack");

// Runs against the real content and the real local clone at the pin, when the clone is present.
describe.skipIf(!existsSync(localCloneDir("rack/rack")))("real Rack content", () => {
  it("the Rack set is pinned to the v3.2.9 commit", () => {
    const rack = loadRack();
    expect(rack?.repo).toBe("rack/rack");
    expect(rack?.pin.commit).toBe("52941a02842fd956e3c5532147116354a0240149");
    expect(rack?.pin.release).toBe("v3.2.9");
    expect(rack?.parts.map((p) => p.title)).toEqual(["Protocol", "Building", "Request", "Response", "Middleware"]);
  });

  it("lists twelve chapters", () => {
    expect(loadRack()?.chapters.map((c) => c.id)).toEqual([
      "01-repository-map",
      "02-spec-and-lint",
      "03-env-hash",
      "04-builder",
      "05-urlmap-cascade",
      "06-request",
      "07-query-params",
      "08-multipart",
      "09-response",
      "10-body-proxy",
      "11-middleware-tour",
      "12-mock-request",
    ]);
  });

  it("03 · Anatomy of the env hash loads against the pin", () => {
    const article = loadRack()?.chapters.find((c) => c.id === "03-env-hash")?.articles.find((a) => a.format.code === "AN");
    if (article?.body.format !== "AN") throw new Error("03-env-hash has no Anatomy body");
    const { struct, sections } = article.body.data;
    expect(struct.groups.map((g) => g.key)).toEqual(["RQ", "SV", "RK", "BD"]);
    expect(struct.groups.flatMap((g) => g.fields)).toHaveLength(12);
    expect(sections.map((s) => s.kind)).toEqual(["reference-grid", "reference-grid"]);
    expect(struct.source.url.endsWith("lib/rack/mock_request.rb#L98-L159")).toBe(true);
  });

  it("04 has a Guided Trace of nine steps", () => {
    const article = loadRack()?.chapters.find((c) => c.id === "04-builder")?.articles.find((a) => a.format.code === "GT");
    if (article?.body.format !== "GT") throw new Error("04-builder has no Guided Trace body");
    expect(article.body.data.steps).toHaveLength(9);
  });

  it("07 has a Guided Trace of nine steps", () => {
    const article = loadRack()?.chapters.find((c) => c.id === "07-query-params")?.articles.find((a) => a.format.code === "GT");
    if (article?.body.format !== "GT") throw new Error("07-query-params has no Guided Trace body");
    expect(article.body.data.steps).toHaveLength(9);
  });

  it("only three chapters have articles", () => {
    const written = loadRack()?.chapters.filter((c) => c.articles.length > 0).map((c) => c.id);
    expect(written).toEqual(["03-env-hash", "04-builder", "07-query-params"]);
  });
});
