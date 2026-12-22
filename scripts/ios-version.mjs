#!/usr/bin/env node
// Prints the iOS build number (CFBundleVersion) for Codemagic: the Android
// versionCode from android/app/build.gradle, so one release has the same number
// on both stores. Fails, printing why, when the two platforms disagree on the
// version name (Android versionName vs every MARKETING_VERSION in the Xcode
// project), so a half-bumped release never reaches TestFlight.
//
//   node scripts/ios-version.mjs            -> prints e.g. 13
//
// App Store Connect refuses a build number it has already seen for a version,
// so every upload needs a new versionCode, exactly as for Play.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

/** @param {string} gradle */
export function readAndroidVersion(gradle) {
  const code = gradle.match(/^\s*versionCode\s+(\d+)\s*$/m);
  const name = gradle.match(/^\s*versionName\s+"([^"]+)"\s*$/m);
  if (!code || !name) throw new Error("android/app/build.gradle: versionCode or versionName not found.");
  return { versionCode: Number(code[1]), versionName: name[1] };
}

/** @param {string} pbxproj */
export function readMarketingVersions(pbxproj) {
  return [...pbxproj.matchAll(/MARKETING_VERSION = ([^;]+);/g)].map((m) => m[1].trim().replace(/^"|"$/g, ""));
}

/**
 * @param {string} gradle
 * @param {string} pbxproj
 * @returns {number} the build number to use
 */
export function iosBuildNumber(gradle, pbxproj) {
  const { versionCode, versionName } = readAndroidVersion(gradle);
  const marketing = readMarketingVersions(pbxproj);
  if (marketing.length === 0) throw new Error("ios/App/App.xcodeproj/project.pbxproj: no MARKETING_VERSION found.");
  const off = marketing.filter((v) => v !== versionName);
  if (off.length > 0) {
    throw new Error(
      `Version mismatch: Android versionName is ${versionName} but MARKETING_VERSION is ${[...new Set(marketing)].join(", ")}. ` +
        "Bump both in the same release PR (docs/IOS_RELEASE.md).",
    );
  }
  if (!Number.isInteger(versionCode) || versionCode < 1) throw new Error(`versionCode ${versionCode} is not a positive integer.`);
  return versionCode;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  try {
    const gradle = readFileSync(join(root, "android/app/build.gradle"), "utf8");
    const pbxproj = readFileSync(join(root, "ios/App/App.xcodeproj/project.pbxproj"), "utf8");
    process.stdout.write(`${iosBuildNumber(gradle, pbxproj)}\n`);
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
}
