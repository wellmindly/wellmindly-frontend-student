/* ============================================================================
   dist/home.html: the home page with the landing markup already in #root.

   Used at build time (vite.config.ts, prerenderHome) and tested in
   src/__tests__/homeHtml.test.ts. Pure string functions, no Node or DOM APIs.

   Why: "/" is the only route whose first screen is a large image (the hero
   portrait, the page's Largest Contentful Paint). In the plain SPA shell the
   browser only learns about that image after the whole JS bundle has arrived
   and run. With the markup in the HTML, the parser finds the image at once and
   the header, crisis banner and hero paint as soon as the CSS and image are in.

   CloudFront serves home.html for "/" only (wellmindly-infra, student_edge.tf).
   index.html is unchanged: it stays the shell for every other route, the 404
   page and the Capacitor apps, which never load home.html.
   ========================================================================= */

export const HOME_FILE = "home.html";

/** Marks the prerendered subtree; createRoot replaces it, so it is gone once the app runs. */
export const PRERENDER_ATTR = "data-prerendered";

/** Set on <html> by public/home-boot.js when a signed-in session is stored. */
export const SESSION_ATTR = "data-has-session";

/** Same-origin classic script (the CSP allows no inline script). */
export const HOME_BOOT_SRC = "/home-boot.js";

const ROOT_EMPTY = '<div id="root"></div>';
const MODULE_SCRIPT = /[ \t]*<script type="module" crossorigin src="([^"]+)"><\/script>\n?/;
const STYLESHEET = /[ \t]*<link rel="stylesheet" crossorigin href="[^"]+">\n?/;

/**
 * Turn the built index.html into home.html:
 *   1. the landing markup goes into #root, inside a display:contents wrapper
 *      (no layout box of its own);
 *   2. the entry module script moves to the end of <body> with
 *      fetchpriority="low", so on a slow link the CSS and hero image are
 *      served before the large script. It is a module script, so it still runs
 *      after parsing; main.tsx then waits (2 s at most) for public/home-boot.js
 *      to see the hero painted before replacing the markup;
 *   3. a signed-in visitor (who is sent to the dashboard) does not see a flash
 *      of the marketing page: home-boot.js marks <html>, and the prerendered
 *      markup stays hidden until the app replaces it, as blank as the SPA shell.
 */
export function buildHomeHtml(shell: string, markup: string): string {
  if (!shell.includes(ROOT_EMPTY)) throw new Error("homeHtml: empty #root not found in index.html");
  const script = shell.match(MODULE_SCRIPT);
  if (!script) throw new Error("homeHtml: entry module script not found in index.html");
  const stylesheet = shell.match(STYLESHEET);
  if (!stylesheet) throw new Error("homeHtml: stylesheet link not found in index.html");
  if (!markup.trim()) throw new Error("homeHtml: empty landing markup");
  if (markup.includes("/src/")) throw new Error("homeHtml: unresolved /src/ URL in landing markup");

  const indent = "    ";
  const head =
    `${indent}<script src="${HOME_BOOT_SRC}"></script>\n` +
    `${indent}<style>html[${SESSION_ATTR}] [${PRERENDER_ATTR}]{visibility:hidden}</style>\n` +
    stylesheet[0].replace(/\n?$/, "\n");

  return shell
    .replace(script[0], "")
    .replace(stylesheet[0], head)
    .replace(
      ROOT_EMPTY,
      `<div id="root"><div ${PRERENDER_ATTR}="home" style="display:contents">${markup}</div></div>\n` +
        `${indent}<script type="module" crossorigin fetchpriority="low" src="${script[1]}"></script>`,
    );
}
