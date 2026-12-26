/** The names of a pupil's badges. The study coach saves a badge as a record; other activities save its name alone. */
export function badgeNames(saved: unknown): string[] {
  if (!Array.isArray(saved)) return [];
  const names = saved.map((badge) => (typeof badge === "string" ? badge : badge?.name)).filter((name): name is string => typeof name === "string" && name.trim() !== "");
  return Array.from(new Set(names));
}
