/**
 * Text set in the website builder's section panel, or the section's own default.
 * Sites saved before this carry the template's old filler text, which was never shown. Keep it hidden.
 */
const OLD_FILLER = [
  /delivers the highest standards of quality/i,
  /^Built with passion and dedication to excellence/i,
  /^Browse our curated departments and collections/i,
  /^Exclusive Limited Offer$/i,
  /^Save big on selected items/i,
];

export function sectionText(value: unknown, fallback: string): string {
  const text = typeof value === "string" ? value.trim() : "";
  return !text || OLD_FILLER.some((re) => re.test(text)) ? fallback : text;
}
