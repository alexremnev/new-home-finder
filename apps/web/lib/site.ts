/**
 * The site's own origin, with any trailing slash taken off.
 *
 * The same expression appears inline in the root layout, the landing page, the
 * sitemap and robots.txt, which is three more copies than anybody wants to keep
 * in step; everything written since reads it from here. A trailing slash matters
 * because every absolute url on the site is built by concatenation, and
 * `https://host//guides` is a second url for one page as far as a crawler is
 * concerned.
 */
export const SITE = (
  process.env.SITE_URL ?? "https://londonhomefinder.co.uk"
).replace(/\/+$/, "");
