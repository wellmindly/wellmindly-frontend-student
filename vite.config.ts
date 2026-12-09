import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { PRIVACY_POLICY, TERMS_OF_SERVICE, type LegalDoc } from './src/pages/legal/legalContent'
import { PRERENDER_ROUTES, applyRouteHead } from './src/lib/seoHtml'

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
    `<main style="max-width:48rem;margin:0 auto;padding:3rem 1.5rem;font-family:Inter,system-ui,sans-serif;line-height:1.6;color:#2b2b33">` +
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

// https://vite.dev/config/
export default defineConfig({
  base: '/',
  plugins: [
    react(),
    tailwindcss(),
    prerenderPublicPages(),
  ],
  server: {
    port: 5173,
  },
})
