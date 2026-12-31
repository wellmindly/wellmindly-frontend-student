export function readAndroidVersion(gradle: string): { versionCode: number; versionName: string };
export function readMarketingVersions(pbxproj: string): string[];
export function iosBuildNumber(gradle: string, pbxproj: string): number;
