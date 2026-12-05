import { guide as bots } from "./do-property-alert-bots-actually-work";
import { guide as renting } from "./how-to-rent-a-flat-in-london";
import { guide as canaryWharf } from "./renting-in-canary-wharf";
import type { Guide } from "./types";

export type { Block, Guide, Photo, Question } from "./types";
export { contents, minutes } from "./types";

/**
 * Every published guide, in the order the index page shows them.
 *
 * A hand-written array rather than a directory read: the order is editorial —
 * the long "start here" piece first, then the two that answer a narrower
 * question — and `generateStaticParams` needs the list at build time, where a
 * filesystem scan is one more thing that can behave differently on a build
 * machine than it does here.
 */
export const GUIDES: Guide[] = [renting, bots, canaryWharf];

export function guideBySlug(slug: string): Guide | undefined {
  return GUIDES.find((guide) => guide.slug === slug);
}

/**
 * The guides a given one points at, resolved and in the order it names them.
 *
 * A `related` slug that no longer resolves is dropped rather than thrown on: a
 * guide that is unpublished should take its cards off the other pages with it,
 * not break them.
 */
export function relatedTo(guide: Guide): Guide[] {
  return guide.related
    .map(guideBySlug)
    .filter((found): found is Guide => found !== undefined && found.slug !== guide.slug);
}
