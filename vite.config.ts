import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, extname, resolve } from 'node:path'
import { createServer, defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { PRIVACY_POLICY, TERMS_OF_SERVICE, type LegalDoc } from './src/pages/legal/legalContent'
import { PRERENDER_ROUTES, applyRouteHead } from './src/lib/seoHtml'
import { HOME_FILE, buildHomeHtml } from './src/lib/homeHtml'

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function legalMarkup(doc: LegalDoc): string {
  const sections = doc.sections
    .map((s) => {
      const blocks = s.blocks
        .map((b) =>
          b.kind === 'ul'
            ? `<ul>${(b.items ?? []).map((i) => `<li>${escapeHtml(i)}</li>`).join('')}</ul>`
            : `<p>${escapeHtml(b.text ?? '')}</p>`,
        )
        .join('')
      return `<section id="${s.id}"><h2>${escapeHtml(s.heading)}</h2>${blocks}</section>`
    })
    .join('')
  return (
    `<main style="max-width:48rem;margin:0 auto;padding:3rem 1.5rem;font-family:Inter,system-ui,sans-serif;line-height:1.6;color:#2b2b33">` + // guard-ignore: inline fallback for the no-JS legal text, not app UI
    `<h1>${escapeHtml(doc.title)}</h1><p>${escapeHtml(doc.tagline)}</p><p><small>Last updated: ${escapeHtml(doc.updated)}</small></p>` +
    doc.intro.map((t) => `<p>${escapeHtml(t)}</p>`).join('') +
    sections +
    `</main>`
  )
}

/**
 * The site is a client-rendered SPA, so every public route is the same empty
 * <div id="root"> shell to anything that doesn't run JavaScript: search
 * crawlers, link-preview bots, and Google's OAuth brand-verification and Play
 * policy reviewers. This writes dist/<route>.html for each public route in
 * PRERENDER_ROUTES (src/lib/seoHtml.ts): the built index.html with that
 * route's unique title, description, canonical and og/twitter tags. /privacy
 * and /terms also get their full text baked into #root (React's createRoot
 * replaces it on load). Other routes keep an empty #root, so first paint is
 * unchanged. The deploy workflow uploads each file to the extensionless S3 key
 * (/about, /privacy, ...) as well; the native app never requests these files.
 */
function prerenderPublicPages(): Plugin {
  let outDir = 'dist'
  return {
    name: 'prerender-public-pages',
    apply: 'build',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir)
    },
    closeBundle() {
      const shell = readFileSync(resolve(outDir, 'index.html'), 'utf8')
      if (!shell.includes('<div id="root"></div>')) throw new Error('prerender-public-pages: #root not found in index.html')
      const legal: Record<string, LegalDoc> = { privacy: PRIVACY_POLICY, terms: TERMS_OF_SERVICE }
      for (const route of PRERENDER_ROUTES) {
        const doc = legal[route.file]
        const body = doc ? legalMarkup(doc) : ''
        const html = applyRouteHead(shell, route).replace('<div id="root"></div>', `<div id="root">${body}</div>`)
        writeFileSync(resolve(outDir, `${route.file}.html`), html)
      }
    },
  }
}

/**
 * Writes dist/home.html: the built index.html with the signed-out landing page
 * rendered into #root (src/prerender/home.tsx, src/lib/homeHtml.ts), so the
 * hero image, the page's Largest Contentful Paint, is found by the HTML parser
 * instead of after the JS bundle has run. CloudFront serves it for "/" only;
 * index.html, the 404 page and the native apps are unchanged.
 *
 * The markup is rendered by a throwaway Vite SSR server from the real
 * components, so it cannot drift from the app. In that server, imported assets
 * are /src/... URLs; each is swapped for the built file with identical bytes in
 * dist/assets, and the build fails if one is missing.
 */
function prerenderHome(): Plugin {
  let outDir = 'dist'
  let root = process.cwd()
  let mode = 'production'
  let configFile: string | undefined
  return {
    name: 'prerender-home',
    apply: 'build',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir)
      root = c.root
      mode = c.mode
      configFile = c.configFile
    },
    async closeBundle() {
      const server = await createServer({
        root,
        mode,
        configFile,
        logLevel: 'error',
        appType: 'custom',
        server: { middlewareMode: true, hmr: false, ws: false },
      })
      let markup: string
      try {
        const mod = await server.ssrLoadModule('/src/prerender/home.tsx')
        markup = (mod.renderHomeMarkup as () => string)()
      } finally {
        await server.close()
      }
      const assetsDir = resolve(outDir, 'assets')
      const built = readdirSync(assetsDir)
      markup = markup.replace(/\/src\/[^"'()\s]+/g, (url) => {
        const source = readFileSync(resolve(root, '.' + url))
        const ext = extname(url)
        const stem = basename(url, ext)
        const match = built.find(
          (f) => f.startsWith(stem + '-') && f.endsWith(ext) && readFileSync(resolve(assetsDir, f)).equals(source),
        )
        if (!match) throw new Error(`prerender-home: no built asset for ${url}`)
        return `/assets/${match}`
      })
      const shell = readFileSync(resolve(outDir, 'index.html'), 'utf8')
      writeFileSync(resolve(outDir, HOME_FILE), buildHomeHtml(shell, markup))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: '/',
  plugins: [
    react(),
    tailwindcss(),
    prerenderPublicPages(),
    prerenderHome(),
  ],
  server: {
    port: 5173,
  },
})
