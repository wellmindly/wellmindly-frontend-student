import { describe, it, expect } from "vitest";
import codemagic from "../../codemagic.yaml?raw";
import gradleCheck from "../../android/app/release-bundle-check.gradle?raw";
import { GA_MEASUREMENT_ID_LITERAL, releaseBundleProblems } from "../../scripts/check-release-bundle.mjs";

/* The iOS twin of the Android release-bundle check (#123): Codemagic refuses
   a web build that carries a GA4 measurement ID. It runs on the same fixtures
   as the Gradle check and must give the same answers. */

// Paths are relative to the repo root, where vitest runs.
const fixtures = "android/app/src/test/release-bundle";

describe("iOS release-bundle check (Codemagic)", () => {
  it.each([
    ["ok", []],
    ["bundled-client-id", []],
    ["ga-id", ["Google Analytics measurement ID (assets/index.js)"]],
    ["no-index", ["No web app"]],
  ])("fixture %s gives the same answer as the Gradle check", (name, wanted) => {
    const got = releaseBundleProblems(`${fixtures}/${name}`);
    expect(got).toHaveLength(wanted.length);
    wanted.forEach((w, i) => expect(got[i]).toContain(w));
  });

  it("uses the same GA pattern as the Gradle check", () => {
    expect(gradleCheck).toContain(`ext.GA_MEASUREMENT_ID_LITERAL = ~/${GA_MEASUREMENT_ID_LITERAL.source}/`);
  });

  it("finds an ID in index.html and nested chunks, not in other files, and a missing build", () => {
    const nested = "scripts/fixtures/release-bundle-nested";
    expect(releaseBundleProblems(nested)).toEqual([expect.stringContaining("(assets/chunks/a.mjs, index.html)")]);
    expect(releaseBundleProblems(`${nested}/missing`)[0]).toContain("No web app");
  });

  it("Codemagic runs it right after the web build, before the app is built", () => {
    const build = codemagic.indexOf("npm run build");
    const check = codemagic.indexOf("node scripts/check-release-bundle.mjs dist");
    const sync = codemagic.indexOf("npx cap sync ios");
    expect(build).toBeGreaterThan(-1);
    expect(check).toBeGreaterThan(build);
    expect(sync).toBeGreaterThan(check);
  });
});
