// One-off generator for public/og-image.png (1200x630) from the brand logo, palette and
// hero headline. Not part of the build: run `node scripts/make-og-image.mjs` after changing
// the brand, then commit the PNG. Uses the already-installed Playwright (dev dependency).
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const logo = readFileSync(new URL('../public/logo.png', import.meta.url)).toString('base64')
const html = `<!doctype html><html><body style="margin:0;width:1200px;height:630px;background:#F7F9F7;font-family:Outfit,Inter,system-ui,sans-serif;position:relative;overflow:hidden">
<div style="position:absolute;right:-140px;top:-160px;width:620px;height:620px;border-radius:50%;background:#EDE7F3"></div>
<div style="position:absolute;right:120px;bottom:-200px;width:420px;height:420px;border-radius:50%;background:#E4EDE7"></div>
<img src="data:image/png;base64,${logo}" style="position:absolute;left:84px;top:72px;height:96px">
<div style="position:absolute;left:84px;top:215px;font-size:92px;font-weight:700;line-height:1.08;color:#1B2433;letter-spacing:-1px">Clearer minds.<br><span style="color:#6A4E80">Lighter days.</span></div>
<div style="position:absolute;left:84px;top:450px;width:780px;font-size:32px;line-height:1.35;color:#4a5568;font-family:Inter,system-ui,sans-serif">A private space for students to check in, discover strengths and talk to a counselor.</div>
</body></html>`
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH })
const p = await b.newPage({ viewport: { width: 1200, height: 630 } })
await p.setContent(html)
await p.screenshot({ path: new URL('../public/og-image.png', import.meta.url).pathname })
await b.close()
