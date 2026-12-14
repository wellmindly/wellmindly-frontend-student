/**
 * Counselor areas of expertise, as students see them.
 *
 * Since C-24 the API sends `expertise: [{ key, label }]` (a fixed list) next to
 * the older `specializations: string[]` (the same labels). Older servers and
 * cached responses only have `specializations`; the public directory also has
 * `specs`, its first three. Labels are taken from the first of those that is
 * present, in the counselor's own order, without blanks or repeats.
 */
export interface ExpertiseArea {
  key: string;
  label: string;
}

export interface HasExpertise {
  expertise?: unknown;
  specializations?: unknown;
  specs?: unknown;
}

function clean(values: unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    if (typeof v !== "string") continue;
    const label = v.trim();
    if (!label || seen.has(label)) continue;
    seen.add(label);
    out.push(label);
  }
  return out;
}

export function expertiseLabels(source: HasExpertise | null | undefined): string[] {
  if (!source) return [];
  if (Array.isArray(source.expertise)) {
    const labels = clean(
      source.expertise.map((e) => (e && typeof e === "object" ? (e as { label?: unknown }).label : undefined)),
    );
    if (labels.length > 0) return labels;
  }
  if (Array.isArray(source.specializations)) {
    const labels = clean(source.specializations);
    if (labels.length > 0) return labels;
  }
  if (Array.isArray(source.specs)) return clean(source.specs);
  return [];
}

/** The first `max` labels, and how many more there are. */
export function splitExpertise(labels: string[], max: number): { shown: string[]; more: number } {
  return { shown: labels.slice(0, max), more: Math.max(0, labels.length - max) };
}
