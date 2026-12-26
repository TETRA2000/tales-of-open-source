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
});
