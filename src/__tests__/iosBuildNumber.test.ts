import { describe, it, expect } from "vitest";
import gradle from "../../android/app/build.gradle?raw";
import pbxproj from "../../ios/App/App.xcodeproj/project.pbxproj?raw";
import codemagic from "../../codemagic.yaml?raw";
import { iosBuildNumber, readAndroidVersion, readMarketingVersions } from "../../scripts/ios-version.mjs";

/* Codemagic sets the iOS build number from the Android versionCode
   (scripts/ios-version.mjs), and refuses a build when the two platforms
   disagree on the version name. */

const g = (code: string, name: string) => `android {\n  defaultConfig {\n        versionCode ${code}\n        versionName "${name}"\n  }\n}\n`;
const p = (...versions: string[]) => versions.map((v) => `\t\t\t\tMARKETING_VERSION = ${v};\n`).join("");

describe("iOS build number from versionCode", () => {
  it("the repo's two platforms agree, and the number is the versionCode", () => {
    const { versionCode, versionName } = readAndroidVersion(gradle);
    expect(readMarketingVersions(pbxproj).length).toBeGreaterThanOrEqual(2); // Debug and Release
    expect(new Set(readMarketingVersions(pbxproj))).toEqual(new Set([versionName]));
    expect(iosBuildNumber(gradle, pbxproj)).toBe(versionCode);
  });

  it("returns the versionCode when every configuration matches", () => {
    expect(iosBuildNumber(g("13", "1.0.12"), p("1.0.12", "1.0.12"))).toBe(13);
  });

  it("fails when one configuration lags behind", () => {
    expect(() => iosBuildNumber(g("13", "1.0.12"), p("1.0.12", "1.0.11"))).toThrow(
      "Version mismatch: Android versionName is 1.0.12 but MARKETING_VERSION is 1.0.12, 1.0.11.",
    );
  });

  it("fails when a version is missing", () => {
    expect(() => iosBuildNumber("android {}", p("1.0.12"))).toThrow(/versionCode or versionName not found/);
    expect(() => iosBuildNumber(g("13", "1.0.12"), "")).toThrow(/no MARKETING_VERSION/);
  });

  it("Codemagic uses it, not its own counter", () => {
    expect(codemagic).toContain("node scripts/ios-version.mjs");
    expect(codemagic).not.toMatch(/agvtool new-version -all "\$BUILD_NUMBER"/);
  });
});
