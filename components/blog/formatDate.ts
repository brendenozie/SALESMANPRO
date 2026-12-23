/**
 * One format on the server and in the browser. Using each side's own locale or time zone
 * makes the two disagree, and React then rebuilds the whole page.
 */
export function formatArticleDate(value: string | Date | null | undefined, withTime = false): string {
  if (!value) return "";
  const date = new Date(value);
  if (isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Africa/Nairobi",
  });
}
