#!/usr/bin/env node
// Release-bundle check for the iOS build, the twin of the Android one
// (android/app/release-bundle-check.gradle): the web app that ships in the app
// must not carry a Google Analytics measurement ID. The apps are analytics-free,
// which is what the App Privacy label and Play Data safety say; setting
// VITE_GA_MEASUREMENT_ID for the build would put the ID in the bundle.
//
//   node scripts/check-release-bundle.mjs [dir]     (default: dist)
//
// Exits 1 and says why when the check fails. Same rule as the Gradle check:
// a quoted G-XXXXXXXX literal in any .js, .mjs or .html file, and index.html
// must exist.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** A GA4 measurement ID as Vite inlines it: a quoted literal such as "G-AB12CD34EF". */
export const GA_MEASUREMENT_ID_LITERAL = /["'`]G-[A-Z0-9]{6,12}["'`]/;

/** @param {string} dir @returns {string[]} */
function filesUnder(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });
}

/**
 * @param {string} dir the built web app
 * @returns {string[]} problems; empty means the bundle may ship
 */
export function releaseBundleProblems(dir) {
  if (!existsSync(dir) || !statSync(dir).isDirectory() || !existsSync(join(dir, "index.html"))) {
    return [`No web app in ${dir}. Run \`npm run build\` first.`];
  }
  const gaIn = filesUnder(dir)
    .filter((f) => /\.(js|mjs|html)$/.test(f))
    .filter((f) => GA_MEASUREMENT_ID_LITERAL.test(readFileSync(f, "utf8")))
    .map((f) => relative(dir, f).split(sep).join("/"))
    .sort();
  if (gaIn.length > 0) {
    return [
      `The web build has a Google Analytics measurement ID (${gaIn.join(", ")}). ` +
        "The app build must not set VITE_GA_MEASUREMENT_ID (the App Privacy label and Play Data safety say no analytics). " +
        "Remove it from the build variables, then build again.",
    ];
  }
  return [];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const dir = resolve(process.argv[2] ?? "dist");
  const problems = releaseBundleProblems(dir);
  if (problems.length > 0) {
    for (const p of problems) console.error(p);
    process.exit(1);
  }
  console.log(`Release bundle OK: no Google Analytics measurement ID in ${relative(process.cwd(), dir) || "."}.`);
}
