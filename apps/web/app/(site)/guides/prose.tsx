import Link from "next/link";
import type { ReactNode } from "react";

import { botChat, whatsappChat } from "@/lib/chat-links";
import type { Block, Photo } from "@/lib/guides";
import { tokenise } from "@/lib/guides/inline";

/**
 * The article body: one `Block` in, one element out.
 *
 * Everything an author can write is a case in this switch, which is the point
 * of writing the guides as data — a new kind of block is a compile error here
 * until it is drawn, rather than a paragraph that silently renders as nothing.
 */
export function Prose({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((block, index) => (
        // The index is a legitimate key here and nowhere else on the site: an
        // article body is a fixed list that is never reordered, inserted into
        // or filtered at runtime. Two identical paragraphs would otherwise
        // collide on any key derived from their text.
        <Draw key={index} block={block} />
      ))}
    </>
  );
}

function Draw({ block }: { block: Block }) {
  switch (block.kind) {
    case "p":
      return <p>{inline(block.text)}</p>;

    case "h2":
      // The id is the anchor the table of contents links to; `scroll-margin-top`
      // in the stylesheet keeps the sticky header from covering it on arrival.
      return <h2 id={block.id}>{inline(block.text)}</h2>;

    case "h3":
      return <h3>{inline(block.text)}</h3>;

    case "list":
      return block.ordered ? (
        <ol className="prose-list">
          {block.items.map((item) => (
            <li key={item}>{inline(item)}</li>
          ))}
        </ol>
      ) : (
        <ul className="prose-list">
          {block.items.map((item) => (
            <li key={item}>{inline(item)}</li>
          ))}
        </ul>
      );

    case "callout":
      return (
        <aside className="prose-callout">
          <p className="prose-callout-title">{inline(block.title)}</p>
          <p>{inline(block.text)}</p>
        </aside>
      );

    case "table":
      // Wrapped rather than made responsive: a three-column comparison cannot
      // become one column without losing which cell belongs to which heading,
      // so on a phone it scrolls sideways instead — and the wrapper is
      // focusable so that is reachable without a pointer.
      return (
        <div className="prose-table" tabIndex={0} role="group">
          <table>
            <thead>
              <tr>
                {block.head.map((cell) => (
                  <th key={cell} scope="col">
                    {inline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row.join("|")}>
                  {row.map((cell, column) =>
                    // The first cell of each row labels it, so it is a header
                    // cell for the row rather than a data cell — which is what
                    // lets a screen reader say "Floor, higher" instead of
                    // reading a bare value.
                    column === 0 ? (
                      <th key={cell} scope="row">
                        {inline(cell)}
                      </th>
                    ) : (
                      <td key={cell}>{inline(cell)}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );

    case "figure":
      return (
        <figure className="prose-figure">
          <Shot photo={block.image} sizes="(min-width: 64rem) 44rem, 100vw" />
          {block.caption && <figcaption>{inline(block.caption)}</figcaption>}
        </figure>
      );

    case "steps":
      return (
        <ol className="prose-steps">
          {block.items.map((item, index) => (
            <li key={item.title}>
              <span className="prose-step-number">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <h3>{inline(item.title)}</h3>
                <p>{inline(item.text)}</p>
              </div>
            </li>
          ))}
        </ol>
      );
  }
}

/**
 * A photo, drawn with everything that keeps it off the critical path and out of
 * the layout.
 *
 * Plain `<img>` and a hand-written `srcset` rather than `next/image`: there are
 * two widths of each file in `public/`, both produced once, and that is the
 * whole of what a responsive photo needs here. The alternative bills per
 * optimised image on every deployment to render the same two sizes.
 *
 * `priority` is for the one image above the fold on an article page. Everything
 * else is lazy, which on a page with four figures is most of the bytes.
 */
export function Shot({
  photo,
  sizes,
  priority = false,
  className,
}: {
  photo: Photo;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <img
      src={photo.src}
      srcSet={`${photo.small} 800w, ${photo.src} 1600w`}
      sizes={sizes}
      width={photo.width}
      height={photo.height}
      alt={photo.alt}
      className={className}
      loading={priority ? "eager" : "lazy"}
      decoding={priority ? "sync" : "async"}
      // Only ever on the hero. A fetchpriority hint on every photo is the same
      // as a hint on none of them.
      {...(priority ? { fetchPriority: "high" as const } : {})}
    />
  );
}

/**
 * The two hrefs an article may write that are not really urls.
 *
 * An article cannot contain `https://t.me/<username>` as a literal: the
 * username is an environment variable, and a guide with the wrong one hard-coded
 * into it is a dead link on every deployment but one. So the body writes
 * `bot:telegram` and this resolves it at render time.
 *
 * The fallback is the form on the landing page rather than nothing. A
 * deployment with no bot configured still has somewhere sensible to send a
 * reader, and a sentence that promised a link and delivered plain text reads as
 * a broken article.
 */
function resolve(href: string): string {
  if (href === "bot:telegram") return botChat() ?? "/#start";
  if (href === "bot:whatsapp") return whatsappChat() ?? "/#start";
  return href;
}

/**
 * `**bold**` and `[text](href)`, and nothing else — see `lib/guides/inline`.
 *
 * Internal links go through `next/link` so the guides prefetch each other and
 * navigate without a full load; anything with a scheme is a real outbound link
 * and gets `rel="noopener"` and a new tab, because a reader sent to GOV.UK or
 * into Telegram mid-article should not lose the article.
 */
function inline(source: string): ReactNode[] {
  return tokenise(source).map((token, index) => {
    if (token.kind === "strong") return <strong key={index}>{token.text}</strong>;

    if (token.kind === "link") {
      const href = resolve(token.href);
      return href.startsWith("/") ? (
        <Link key={index} href={href}>
          {token.text}
        </Link>
      ) : (
        <a key={index} href={href} target="_blank" rel="noopener noreferrer">
          {token.text}
        </a>
      );
    }

    return <span key={index}>{token.text}</span>;
  });
}
