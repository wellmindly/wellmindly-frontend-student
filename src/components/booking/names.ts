/* A counselor's display name can start with a title ("Dr. Asha Menon"). The
   row shows a first name and initials, so the title is skipped for both:
   "Asha" and "AM", never "Dr." and "DA". The full name is still used for the
   accessible label and the bio. */
const HONORIFIC = /^(dr|prof|mr|ms|mrs|mx)\.?$/i;

function nameWords(name: string): string[] {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const rest = words.filter((w, i) => !(HONORIFIC.test(w) && i < words.length - 1));
  return rest.length ? rest : words;
}

export function counselorFirstName(name: string): string {
  return nameWords(name)[0] || name;
}

export function counselorInitials(name: string): string {
  const words = nameWords(name);
  if (words.length === 0) return "?";
  const first = words[0][0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1][0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}
