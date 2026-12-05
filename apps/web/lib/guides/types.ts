import { plain } from "./inline";

/**
 * What an article body is made of.
 *
 * Data rather than JSX, so that one source can answer every question the page
 * has to answer about itself: which headings go in the table of contents, how
 * long the thing takes to read, what the crawler is told, and what is actually
 * drawn. A body written as markup would answer only the last of those.
 *
 * `h2` and `h3` carry their own `id` rather than having one derived from the
 * text: the anchor is a url, urls get shared, and a heading reworded after
 * publication would silently break every link to it.
 */
export type Block =
  | { kind: "p"; text: string }
  | { kind: "h2"; id: string; text: string }
  | { kind: "h3"; text: string }
  | { kind: "list"; items: string[]; ordered?: boolean }
  /** A short aside in a tinted box — the one piece of advice in a section that
   *  is worth stopping for. */
  | { kind: "callout"; title: string; text: string }
  /** A comparison grid. `head` is the header row; every row must be the same
   *  length as it. */
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "figure"; image: Photo; caption?: string }
  /** Numbered cards — a sequence of actions, where a plain ordered list would
   *  bury the shape of it. */
  | { kind: "steps"; items: { title: string; text: string }[] };

/**
 * A photo and everything needed to draw it without a layout shift.
 *
 * Two files per photo, not one: `src` is the 1600px copy and `small` the 800px
 * one, offered together as a `srcset` so a phone does not pull down a desktop
 * hero. `width` and `height` are the intrinsic size of `src` — without them the
 * browser cannot reserve the box, and every image on the page becomes a jump.
 */
export type Photo = {
  src: string;
  small: string;
  width: number;
  height: number;
  alt: string;
};

export type Question = { q: string; a: string };

export type Guide = {
  /** The last segment of the url. Never changed after publication. */
  slug: string;
  /** The `<h1>`, and the `og:title`. */
  title: string;
  /** The label on the card — "Start here", "Tools", "Areas". */
  category: string;
  /** The standfirst: one sentence under the headline, reused as the meta
   *  description and as the card's summary. Kept under ~160 characters so a
   *  search result is not truncated mid-word. */
  summary: string;
  /** ISO dates. `updated` is what a reader is shown and what `dateModified`
   *  carries; `published` is only ever the first one. */
  published: string;
  updated: string;
  hero: Photo;
  /** The opening paragraphs, above the table of contents. */
  intro: string[];
  body: Block[];
  faq: Question[];
  /** Slugs of two other guides, shown at the foot. Internal links are most of
   *  what tells a crawler these pages are a set rather than three orphans. */
  related: string[];
};

/** The headings a reader can jump to — the table of contents, derived rather
 *  than written, so it cannot fall out of step with the article. */
export function contents(guide: Guide): { id: string; text: string }[] {
  return guide.body
    .filter((block): block is Extract<Block, { kind: "h2" }> => block.kind === "h2")
    .map(({ id, text }) => ({ id, text: plain(text) }));
}

/**
 * How long the article takes to read, in whole minutes.
 *
 * 220 words a minute, which is the middle of the range usually quoted for
 * adults reading prose on a screen. The figure is a courtesy to the reader and
 * not a measurement, so it is rounded up and never shown as zero.
 */
export function minutes(guide: Guide): number {
  const words = [
    guide.title,
    guide.summary,
    ...guide.intro,
    ...guide.body.flatMap(wordsIn),
    ...guide.faq.flatMap(({ q, a }) => [q, a]),
  ]
    .join(" ")
    .split(/\s+/)
    .filter(Boolean).length;

  return Math.max(1, Math.round(words / 220));
}

function wordsIn(block: Block): string[] {
  switch (block.kind) {
    case "p":
    case "h2":
    case "h3":
      return [block.text];
    case "list":
      return block.items;
    case "callout":
      return [block.title, block.text];
    case "table":
      return [...block.head, ...block.rows.flat()];
    case "figure":
      return block.caption ? [block.caption] : [];
    case "steps":
      return block.items.flatMap(({ title, text }) => [title, text]);
  }
}
