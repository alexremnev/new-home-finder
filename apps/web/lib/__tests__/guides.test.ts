import { describe, expect, it } from "vitest";

import { GUIDES, contents, guideBySlug, minutes, relatedTo } from "../guides";
import { plain, tokenise } from "../guides/inline";

describe("the inline markup an article body is allowed", () => {
  it("leaves plain prose alone", () => {
    expect(tokenise("Rents in E14 are high.")).toEqual([
      { kind: "text", text: "Rents in E14 are high." },
    ]);
  });

  it("reads bold out of the middle of a sentence", () => {
    expect(tokenise("Ask **which way the windows face** first.")).toEqual([
      { kind: "text", text: "Ask " },
      { kind: "strong", text: "which way the windows face" },
      { kind: "text", text: " first." },
    ]);
  });

  it("reads a link and keeps its href", () => {
    expect(tokenise("See [GOV.UK](https://www.gov.uk/x) for the caps.")).toEqual([
      { kind: "text", text: "See " },
      { kind: "link", text: "GOV.UK", href: "https://www.gov.uk/x" },
      { kind: "text", text: " for the caps." },
    ]);
  });

  it("handles both forms in one line, in order", () => {
    expect(tokenise("**Note:** read [the guide](/guides/x) first")).toEqual([
      { kind: "strong", text: "Note:" },
      { kind: "text", text: " read " },
      { kind: "link", text: "the guide", href: "/guides/x" },
      { kind: "text", text: " first" },
    ]);
  });

  it("shows half-written markup as itself rather than swallowing it", () => {
    // A link missing its closing paren should look wrong in the article. A
    // renderer that dropped it would hide the mistake until somebody noticed a
    // sentence had lost three words.
    expect(tokenise("a **stray and [half a link](x")).toEqual([
      { kind: "text", text: "a **stray and [half a link](x" },
    ]);
  });

  it("strips the markup for a meta description or a JSON-LD answer", () => {
    expect(plain("**Yes** — see [the rules](https://www.gov.uk/x).")).toBe(
      "Yes — see the rules.",
    );
  });
});

describe("the published guides", () => {
  it("have slugs that are unique and url-safe", () => {
    const slugs = GUIDES.map((guide) => guide.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("are all reachable by slug", () => {
    for (const guide of GUIDES) expect(guideBySlug(guide.slug)).toBe(guide);
    expect(guideBySlug("not-a-guide")).toBeUndefined();
  });

  it("only point at guides that exist", () => {
    // A `related` slug is written by hand and is the one part of a guide that
    // can refer to something that was never published.
    for (const guide of GUIDES) {
      expect(relatedTo(guide).map((found) => found.slug)).toEqual(guide.related);
    }
  });

  it("have a table of contents and a believable reading time", () => {
    for (const guide of GUIDES) {
      expect(contents(guide).length).toBeGreaterThan(2);
      expect(minutes(guide)).toBeGreaterThan(1);
      // The ids the contents list links to have to be unique within a page, or
      // a jump lands on whichever one the browser found first.
      const ids = contents(guide).map(({ id }) => id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("describe every photo for a reader who cannot see it", () => {
    for (const guide of GUIDES) {
      const photos = [
        guide.hero,
        ...guide.body.flatMap((block) =>
          block.kind === "figure" ? [block.image] : [],
        ),
      ];
      for (const photo of photos) {
        expect(photo.alt.length).toBeGreaterThan(20);
        expect(photo.src).toMatch(/^\/guides\/.+-1600\.jpg$/);
        expect(photo.small).toBe(photo.src.replace("-1600", "-800"));
      }
    }
  });

  it("keep every summary short enough to survive a search result", () => {
    for (const guide of GUIDES) expect(guide.summary.length).toBeLessThanOrEqual(160);
  });

  it("link to the site and to the bot from every article", () => {
    // Both were asked for explicitly, and both are easy to lose in an edit —
    // a guide that stops linking anywhere is a guide that earns a visit and
    // then does nothing with it. `bot:telegram` is resolved at render time
    // from TELEGRAM_BOT_USERNAME; see `resolve` in prose.tsx.
    for (const guide of GUIDES) {
      const prose = [
        ...guide.intro,
        ...guide.body.flatMap((block) => {
          if (block.kind === "p" || block.kind === "h2" || block.kind === "h3") {
            return [block.text];
          }
          if (block.kind === "list") return block.items;
          if (block.kind === "callout") return [block.title, block.text];
          if (block.kind === "steps") {
            return block.items.flatMap((item) => [item.title, item.text]);
          }
          return [];
        }),
      ].join(" ");

      const links = [...prose.matchAll(/\[[^\]]+\]\(([^)\s]+)\)/g)].map(
        (match) => match[1],
      );

      expect(links).toContain("/");
      expect(links).toContain("bot:telegram");
      // And at least one other guide, which is what makes the three a set.
      expect(links.some((href) => href?.startsWith("/guides/"))).toBe(true);
    }
  });

  it("only use hrefs a renderer knows how to resolve", () => {
    for (const guide of GUIDES) {
      const prose = JSON.stringify(guide);
      for (const match of prose.matchAll(/\[[^\]]+\]\(([^)\s\\]+)\)/g)) {
        const href = match[1] ?? "";
        expect(
          href.startsWith("/") ||
            href.startsWith("https://") ||
            href === "bot:telegram" ||
            href === "bot:whatsapp",
        ).toBe(true);
      }
    }
  });

  it("give every table rows the same width as its header", () => {
    for (const guide of GUIDES) {
      for (const block of guide.body) {
        if (block.kind !== "table") continue;
        for (const row of block.rows) expect(row).toHaveLength(block.head.length);
      }
    }
  });
});
