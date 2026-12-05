/**
 * The portals, in one place.
 *
 * Read by the badge over the headline, the marquee, the step that says what is
 * watched, the structured data the crawler is given and the guides. Six strings
 * in six files is six places for the seventh portal to be forgotten.
 *
 * It lives in `lib/` rather than beside the sections that first needed it so
 * that plain data modules — the guides, the sitemap — can read it without
 * pulling a tree of React components in behind it.
 */
export const PORTALS = [
  "Rightmove",
  "Zoopla",
  "OpenRent",
  "SpareRoom",
  "OnTheMarket",
  "PrimeLocation",
] as const;

/** "a, b and c" — the portals as a sentence rather than as a list. */
export function portalSentence(join = "and"): string {
  return `${PORTALS.slice(0, -1).join(", ")} ${join} ${PORTALS[PORTALS.length - 1]}`;
}
