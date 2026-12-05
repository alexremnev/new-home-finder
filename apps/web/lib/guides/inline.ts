/**
 * The smallest amount of markup an article body needs.
 *
 * The guides are written as data rather than as JSX — the FAQ, the table of
 * contents and the structured data a crawler is handed all have to be derived
 * from the same source, and you cannot read a heading list out of a tree of
 * React elements. But prose without bold and without links is not prose: half
 * the value of the deposit section is the link to GOV.UK beside the number.
 *
 * So two forms, and deliberately no more: `**bold**` and `[text](href)`. No
 * italics, no code, no nesting. Anything a guide needs beyond those two is a
 * block — a callout, a table, a figure — and gets its own kind in `Block`.
 */
export type Token =
  | { kind: "text"; text: string }
  | { kind: "strong"; text: string }
  | { kind: "link"; text: string; href: string };

// One pass, both forms. The alternation is ordered so that a `**` opening is
// tried before a `[`, which matters only for the pathological case of a bold
// run that contains a bracket — it is read as bold, which is the reading the
// author wrote.
const MARKUP = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/**
 * Splits one string of body copy into the runs a renderer can draw.
 *
 * Unmatched `**` and stray brackets are returned as the literal text they are,
 * on purpose: a half-written link should look wrong in the article rather than
 * disappear from it, because a link that vanished is a link nobody notices is
 * missing.
 */
export function tokenise(source: string): Token[] {
  const tokens: Token[] = [];
  let at = 0;

  for (const match of source.matchAll(MARKUP)) {
    const start = match.index;
    if (start > at) tokens.push({ kind: "text", text: source.slice(at, start) });

    const [, bold, label, href] = match;
    if (bold !== undefined) {
      tokens.push({ kind: "strong", text: bold });
    } else if (label !== undefined && href !== undefined) {
      tokens.push({ kind: "link", text: label, href });
    }

    at = start + match[0].length;
  }

  if (at < source.length) tokens.push({ kind: "text", text: source.slice(at) });
  return tokens;
}

/** The same string with the markup taken off, for a `title`, a meta description
 *  or a JSON-LD answer — none of which may contain `**`. */
export function plain(source: string): string {
  return tokenise(source)
    .map((token) => token.text)
    .join("");
}
