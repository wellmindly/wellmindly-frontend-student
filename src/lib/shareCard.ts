import { isNativeApp } from "./native";
import { isWellbeingCheckin } from "./wellbeing";
import { isEmotionalCheckin } from "./checkinCopy";

/* ============================================================================
   Share a result card as a picture.
   ----------------------------------------------------------------------------
   The result page shows a colourful card ("My signature strengths", ...). This
   draws the same card onto a 1080x1350 canvas (a portrait size that sits well
   on Instagram and WhatsApp) and hands the PNG to the system share sheet, or
   saves it when there is no share sheet.

   Drawn on a canvas rather than captured from the page: html2canvas is only
   in node_modules as a jsPDF extra, not a dependency of this app, and a
   hand-drawn card gives the same picture on every device.

   WHAT MAY BE SHARED. The card shows a ranked list of strengths or values, or
   the name of a personality archetype, nothing else. Only results of that
   kind get a Share button (`isShareableResult`). The wellbeing check-in, the
   emotional check-in and the mood snapshot never do: their result is how the
   student has been feeling, and that is not something this app invites anyone
   to post. The picture carries no name, email, score or date, and the share
   text is the card's title and nothing about the person.
   ========================================================================= */

/** What the card says. One source for the on-screen card and the picture. */
export interface ShareCardSpec {
  /** Card title, e.g. "My signature strengths". */
  label: string;
  /** A ranked list (strengths, values). Mutually exclusive with `headline`. */
  lines?: string[];
  /** One big phrase (archetype, core strength). */
  headline?: string;
  /** Small line at the bottom of the card. */
  footer: string;
}

export const SHARE_SITE = "wellmindly.com";
export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1350;

/** The `kind` values a result layout can have, and which of them have a card. */
const SHAREABLE_KINDS = new Set(["strengths", "values", "type", "bigfive"]);

/**
 * True only for the strengths / values / personality-style quizzes. The check-ins
 * (`overall`), anything the app recognises as a wellbeing or emotional check-in,
 * and the mood picture are excluded by name as well as by kind, so a new layout
 * for them cannot start offering Share by accident.
 */
export function isShareableResult(
  cur: { title: string; overall?: boolean; kind?: string },
  resultKind: string,
): boolean {
  if (cur.overall || cur.kind === "picture") return false;
  if (isWellbeingCheckin(cur.title) || isEmotionalCheckin(cur.title)) return false;
  return SHAREABLE_KINDS.has(resultKind);
}

/** "My signature strengths on WellMindly". Never anything about the person. */
export function shareTextFor(spec: ShareCardSpec): string {
  return `${spec.label} on WellMindly`;
}

export function shareFileNameFor(spec: ShareCardSpec): string {
  const slug = spec.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `wellmindly-${slug || "card"}.png`;
}

/* ----------------------------------------------------------------- drawing */

/** Resolve `var(--color-x)` (or a plain colour) to a string the canvas accepts. */
function resolveColor(value: string, fallback: string): string {
  const m = /^var\((--[\w-]+)\)$/.exec(value.trim());
  if (!m) return value || fallback;
  const resolved = getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim();
  return resolved || fallback;
}

/** Wait (briefly) for the web fonts so the picture matches the page. */
async function fontsReady(): Promise<void> {
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (!fonts?.load) return;
  const wait = new Promise<void>((r) => setTimeout(r, 1500));
  const load = Promise.all([
    fonts.load('700 64px "Outfit"'),
    fonts.load('600 40px "Inter"'),
  ]).then(() => undefined, () => undefined);
  await Promise.race([load, wait]);
}

const DISPLAY = '"Outfit", "Inter", system-ui, sans-serif';
const BODY = '"Inter", system-ui, sans-serif';

/** Largest font size, down to `min`, at which `text` fits in `maxWidth`. */
function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  family: string,
  max: number,
  min: number,
  maxWidth: number,
): number {
  let size = max;
  while (size > min) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  ctx.font = `${weight} ${size}px ${family}`;
  return size;
}

/** Greedy word wrap. */
function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = w;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Paints the card onto `canvas` (1080 x 1350). Exported for tests, which use a
 * recording context; `renderShareCardPng` is the real entry point.
 */
export function drawShareCard(
  canvas: HTMLCanvasElement,
  spec: ShareCardSpec,
  colors: { from: string; to: string },
): void {
  const W = SHARE_CARD_WIDTH;
  const H = SHARE_CARD_HEIGHT;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not available");

  const PAD = 96;
  const inner = W - PAD * 2;
  const white = "rgba(255, 255, 255, 1)";

  // Same 135 degree gradient as the card on the page.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, colors.from);
  bg.addColorStop(1, colors.to);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Two soft circles for depth. Still, never animated.
  ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
  ctx.beginPath();
  ctx.arc(W - 120, 160, 360, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(80, H - 80, 300, 0, Math.PI * 2);
  ctx.fill();

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  // Wordmark.
  ctx.fillStyle = white;
  ctx.font = `700 52px ${DISPLAY}`;
  ctx.fillText("WellMindly", PAD, 150);

  // Title.
  // Solid white: translucent white fell under 4.5:1 on the lighter end of the gradient.
  ctx.fillStyle = white;
  ctx.font = `700 38px ${DISPLAY}`;
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "6px";
  const label = spec.label.toUpperCase();
  fitFont(ctx, label, 700, DISPLAY, 38, 26, inner);
  ctx.fillText(label, PAD, 330);
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "0px";

  // Body.
  ctx.fillStyle = white;
  if (spec.lines && spec.lines.length > 0) {
    const rowH = 138;
    const start = 450;
    spec.lines.slice(0, 6).forEach((line, i) => {
      const cy = start + i * rowH;
      ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
      ctx.beginPath();
      ctx.arc(PAD + 40, cy, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = white;
      ctx.font = `700 40px ${DISPLAY}`;
      ctx.textAlign = "center";
      ctx.fillText(String(i + 1), PAD + 40, cy + 14);
      ctx.textAlign = "left";
      fitFont(ctx, line, 700, DISPLAY, 68, 36, inner - 120);
      ctx.fillText(line, PAD + 120, cy + 23);
    });
  } else if (spec.headline) {
    let size = 150;
    let rows: string[] = [];
    for (; size >= 72; size -= 6) {
      ctx.font = `700 ${size}px ${DISPLAY}`;
      rows = wrapLines(ctx, spec.headline, inner);
      if (rows.length <= 3 && rows.every((r) => ctx.measureText(r).width <= inner)) break;
    }
    const lineH = Math.round(size * 1.12);
    rows.slice(0, 4).forEach((r, i) => ctx.fillText(r, PAD, 520 + i * lineH));
  }

  // Footer: the card's own line, then the address.
  ctx.fillStyle = white;
  ctx.font = `700 30px ${BODY}`;
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "4px";
  fitFont(ctx, spec.footer.toUpperCase(), 700, BODY, 30, 22, inner);
  ctx.fillText(spec.footer.toUpperCase(), PAD, H - 170);
  (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "0px";

  ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
  ctx.fillRect(PAD, H - 140, inner, 2);
  ctx.fillStyle = white;
  ctx.font = `600 40px ${BODY}`;
  ctx.fillText(SHARE_SITE, PAD, H - 80);
}

/** Renders the card to a PNG blob. */
export async function renderShareCardPng(
  spec: ShareCardSpec,
  accent: string,
  accentTo?: string,
): Promise<Blob> {
  await fontsReady();
  const canvas = document.createElement("canvas");
  const from = resolveColor(accent, "currentColor");
  const to = resolveColor(accentTo || accent, from);
  drawShareCard(canvas, spec, { from, to });
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not make the image"))),
      "image/png",
    );
  });
}

/* ----------------------------------------------------------------- sharing */

export type ShareOutcome = "shared" | "saved" | "cancelled";
export type ShareMethod = "native" | "web_share" | "download";

/** Does this device have a share sheet that accepts a picture? */
export function canShareImageFiles(): boolean {
  if (isNativeApp()) return true;
  try {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") return false;
    if (typeof navigator.canShare !== "function") return false;
    const probe = new File([new Blob(["x"])], "wellmindly.png", { type: "image/png" });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(r.error);
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.readAsDataURL(blob);
  });
}

/**
 * Shares the picture: the device's share sheet where it takes files (the
 * Capacitor share sheet in the app), otherwise a download. Closing the share
 * sheet is "cancelled", not an error, and does not fall through to a download.
 */
export async function shareCardImage(
  blob: Blob,
  spec: ShareCardSpec,
): Promise<{ outcome: ShareOutcome; method: ShareMethod }> {
  const fileName = shareFileNameFor(spec);
  const text = shareTextFor(spec);

  if (isNativeApp()) {
    // The Filesystem and Share plugins are already in the app (the PDF uses
    // them). Anything going wrong falls through to the web path below.
    try {
      const [{ Filesystem, Directory }, { Share }] = await Promise.all([
        import("@capacitor/filesystem"),
        import("@capacitor/share"),
      ]);
      const { uri } = await Filesystem.writeFile({
        path: fileName,
        data: await blobToBase64(blob),
        directory: Directory.Cache,
      });
      try {
        await Share.share({ title: spec.label, text, url: uri, dialogTitle: "Share your card" });
      } finally {
        // Best effort: do not leave the picture in the app cache.
        Filesystem.deleteFile({ path: fileName, directory: Directory.Cache }).catch(() => {});
      }
      return { outcome: "shared", method: "native" };
    } catch (err) {
      if (isAbort(err)) return { outcome: "cancelled", method: "native" };
      console.error("Native card share failed; falling back to the browser:", err);
    }
  }

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      const file = new File([blob], fileName, { type: "image/png" });
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: spec.label, text });
        return { outcome: "shared", method: "web_share" };
      }
    } catch (err) {
      if (isAbort(err)) return { outcome: "cancelled", method: "web_share" };
      // Anything else: save the picture instead.
    }
  }

  downloadBlob(blob, fileName);
  return { outcome: "saved", method: "download" };
}

/** Saves the picture without opening a share sheet. */
export function saveCardImage(blob: Blob, spec: ShareCardSpec): void {
  downloadBlob(blob, shareFileNameFor(spec));
}

function isAbort(err: unknown): boolean {
  const e = err as { name?: string; message?: string } | null;
  return (
    e?.name === "AbortError" ||
    /cancel|dismiss/i.test(e?.message ?? "") // Capacitor Share rejects with "Share canceled"
  );
}
