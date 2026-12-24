"use client";

import { unzipSync } from "fflate";
import { computeContentSha256 } from "@/lib/chapter-integrity";

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|avif|gif)$/i;

export interface ProcessedPage {
  id: string;
  name: string;
  previewUrl: string;
  blob: Blob;
  width: number;
  height: number;
  originalBytes: number;
  optimizedBytes: number;
  wasSplit: boolean;
  isCredit?: boolean;
  contentSha256?: string;
}

export interface PipelineOptions {
  autoSplitLongStrip: boolean;
  maxSliceHeight: number;
  maxImageWidth: number;
  webpQuality: number; // 50 - 95
}

export function naturalSortNames(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

/**
 * Extracts a chapter number from common scanlation archive/folder names
 * e.g. "SoloLeveling_Ch_06.cbz" -> 6, "ep-12.5.zip" -> 12.5
 */
export function parseChapterNumberFromName(filename: string): number | null {
  const base = filename.replace(/\.[^.]+$/, "");
  const patterns = [
    /(?:ch(?:apter)?|ep(?:isode)?|c)[\s._-]*(\d+(?:\.\d+)?)/i,
    /(\d+(?:\.\d+)?)\s*$/,
    /(\d+(?:\.\d+)?)/,
  ];
  for (const re of patterns) {
    const m = base.match(re);
    if (m && m[1]) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n >= 0) return n;
    }
  }
  return null;
}

function extToMime(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".avif")) return "image/avif";
  if (lower.endsWith(".gif")) return "image/gif";
  return "image/jpeg";
}

/**
 * Fast in-browser ZIP / CBZ extraction via fflate.
 */
export async function extractArchiveImages(
  file: File
): Promise<Array<{ name: string; blob: Blob }>> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const unzipped = unzipSync(bytes);
  const entries = Object.entries(unzipped)
    .filter(([entryPath]) => {
      if (entryPath.endsWith("/")) return false;
      if (entryPath.includes("__MACOSX/")) return false;
      const base = entryPath.split("/").pop() || entryPath;
      if (base.startsWith(".")) return false;
      return IMAGE_EXT_RE.test(base);
    })
    .sort(([a], [b]) => naturalSortNames(a, b));

  return entries.map(([entryPath, data]) => {
    const name = entryPath.split("/").pop() || entryPath;
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    return {
      name,
      blob: new Blob([copy.buffer], { type: extToMime(name) }),
    };
  });
}

/**
 * Parse .docx plain text in-browser using fflate + DOMParser (zero Node polyfills).
 */
export async function extractDocxText(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const unzipped = unzipSync(bytes);
  const docBytes = unzipped["word/document.xml"];
  if (!docBytes) {
    throw new Error("Invalid .docx file: missing word/document.xml");
  }
  const xml = new TextDecoder("utf-8").decode(docBytes);
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, "application/xml");
  const paragraphs = Array.from(doc.getElementsByTagName("w:p"));
  return paragraphs
    .map((p) =>
      Array.from(p.getElementsByTagName("w:t"))
        .map((t) => t.textContent || "")
        .join("")
    )
    .join("\n\n")
    .trim();
}

function loadBitmap(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to decode image"));
    };
    img.src = url;
  });
}

/**
 * Gutter-aware vertical cut finder: scans +-120px around targetY for the
 * horizontal pixel row with lowest brightness variance (solid whitespace/panel gap).
 */
function findQuietCutRow(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  targetY: number
): number {
  const searchRadius = 120;
  const startY = Math.max(200, Math.floor(targetY - searchRadius));
  const endY = Math.min(height - 200, Math.floor(targetY + searchRadius));
  if (endY <= startY) return Math.floor(targetY);

  const bandH = endY - startY;
  const sampleW = Math.min(width, 240);
  const stepX = Math.max(1, Math.floor(width / sampleW));
  let bestY = Math.floor(targetY);
  let bestVar = Number.POSITIVE_INFINITY;

  try {
    const imgData = ctx.getImageData(0, startY, width, bandH).data;
    for (let y = 0; y < bandH; y += 2) {
      let sum = 0;
      let sumSq = 0;
      let count = 0;
      const rowOffset = y * width * 4;
      for (let x = 0; x < width; x += stepX) {
        const i = rowOffset + x * 4;
        const lum = imgData[i] * 0.299 + imgData[i + 1] * 0.587 + imgData[i + 2] * 0.114;
        sum += lum;
        sumSq += lum * lum;
        count++;
      }
      const mean = sum / count;
      const variance = sumSq / count - mean * mean;
      if (variance < bestVar) {
        bestVar = variance;
        bestY = startY + y;
      }
    }
  } catch {
    return Math.floor(targetY);
  }
  return bestY;
}

function canvasToWebP(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (b) => {
        if (b) return resolve(b);
        canvas.toBlob((fallback) => resolve(fallback || new Blob()), "image/jpeg", quality);
      },
      "image/webp",
      quality
    );
  });
}

/**
 * Processes an uploaded page: optional gutter-aware Webtoon auto-splitting,
 * max-width downscaling, WebP conversion, and exact width/height capture.
 */
export async function processPageFile(
  blob: Blob,
  name: string,
  opts: PipelineOptions
): Promise<ProcessedPage[]> {
  const img = await loadBitmap(blob);
  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;

  const scale = origW > opts.maxImageWidth ? opts.maxImageWidth / origW : 1;
  const outW = Math.max(1, Math.round(origW * scale));
  const outH = Math.max(1, Math.round(origH * scale));

  const fullCanvas = document.createElement("canvas");
  fullCanvas.width = outW;
  fullCanvas.height = outH;
  const fullCtx = fullCanvas.getContext("2d");
  if (!fullCtx) throw new Error("Canvas 2D context unavailable");
  fullCtx.drawImage(img, 0, 0, outW, outH);

  const q = Math.min(0.95, Math.max(0.5, opts.webpQuality / 100));
  const shouldSplit = opts.autoSplitLongStrip && outH > opts.maxSliceHeight;

  if (!shouldSplit) {
    const webp = await canvasToWebP(fullCanvas, q);
    const contentSha256 = await computeContentSha256(webp);
    return [
      {
        id: `pg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: name.replace(/\.[^.]+$/, ".webp"),
        previewUrl: URL.createObjectURL(webp),
        blob: webp,
        width: outW,
        height: outH,
        originalBytes: blob.size,
        optimizedBytes: webp.size,
        wasSplit: false,
        contentSha256,
      },
    ];
  }

  // Compute gutter-aware vertical slice boundaries
  const cuts: number[] = [0];
  let cursor = 0;
  while (outH - cursor > opts.maxSliceHeight) {
    const ideal = cursor + opts.maxSliceHeight;
    const cut = findQuietCutRow(fullCtx, outW, outH, ideal);
    const safeCut = Math.max(cursor + 600, Math.min(cut, outH - 200));
    cuts.push(safeCut);
    cursor = safeCut;
  }
  cuts.push(outH);

  const results: ProcessedPage[] = [];
  const baseName = name.replace(/\.[^.]+$/, "");
  const sliceCount = cuts.length - 1;
  for (let i = 0; i < sliceCount; i++) {
    const y0 = cuts[i];
    const y1 = cuts[i + 1];
    const h = Math.max(1, y1 - y0);
    const sc = document.createElement("canvas");
    sc.width = outW;
    sc.height = h;
    const sCtx = sc.getContext("2d");
    if (!sCtx) continue;
    sCtx.drawImage(fullCanvas, 0, y0, outW, h, 0, 0, outW, h);
    const webp = await canvasToWebP(sc, q);
    const contentSha256 = await computeContentSha256(webp);
    const partLabel = String(i + 1).padStart(2, "0");
    results.push({
      id: `pg-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
      name: `${baseName}_part${partLabel}.webp`,
      previewUrl: URL.createObjectURL(webp),
      blob: webp,
      width: outW,
      height: h,
      originalBytes: Math.round(blob.size / sliceCount),
      optimizedBytes: webp.size,
      wasSplit: true,
      contentSha256,
    });
  }
  return results;
}

/**
 * Generates a crisp 1080x1520 scanlation credit page on-the-fly as WebP.
 */
export async function generateGroupCreditPage(params: {
  siteName: string;
  chapterLabel: string;
  credits: { tl: string; pr: string; cl: string; ts: string; qc: string };
  signature: string;
  accentHex?: string;
}): Promise<ProcessedPage> {
  const W = 1080;
  const H = 1520;
  const accent = params.accentHex || "#a855f7";

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#050508");
  bg.addColorStop(0.5, "#0d0916");
  bg.addColorStop(1, "#050508");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Accent glow
  const glow = ctx.createRadialGradient(W / 2, H * 0.32, 40, W / 2, H * 0.32, 540);
  glow.addColorStop(0, `${accent}44`);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Border frame
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.lineWidth = 3;
  ctx.strokeRect(56, 56, W - 112, H - 112);

  // Empress Crest emblem centered at top of credit page
  try {
    const crestImg = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = "/brand/logo-crest.png?v=crimson1";
    });
    ctx.drawImage(crestImg, (W - 210) / 2, 104, 210, 210);
  } catch {}

  // Eyebrow
  ctx.fillStyle = accent;
  ctx.font = "bold 24px monospace";
  ctx.textAlign = "center";
  ctx.fillText("SCANLATION RELEASE CREDITS", W / 2, 355);

  // Brand name
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 84px system-ui, sans-serif";
  ctx.fillText(params.siteName.toUpperCase(), W / 2, 445);

  // Chapter label
  ctx.fillStyle = "#a3a3b5";
  ctx.font = "600 32px system-ui, sans-serif";
  ctx.fillText(params.chapterLabel, W / 2, 505);

  // Divider
  ctx.fillStyle = accent;
  ctx.fillRect(W / 2 - 90, 545, 180, 4);

  // Credits rows
  const rows = [
    ["TRANSLATION (TL)", params.credits.tl || "Staff Translator"],
    ["PROOFREADING (PR)", params.credits.pr || "Staff Proofreader"],
    ["CLEANING / REDRAW", params.credits.cl || "Staff Cleaner"],
    ["TYPESETTING (TS)", params.credits.ts || "Staff Typesetter"],
    ["QUALITY CHECK (QC)", params.credits.qc || "Group Lead"],
  ];

  let y = 650;
  for (const [role, person] of rows) {
    ctx.fillStyle = "#8a8b99";
    ctx.font = "bold 20px monospace";
    ctx.fillText(role, W / 2, y);

    ctx.fillStyle = "#ffffff";
    ctx.font = "700 40px system-ui, sans-serif";
    ctx.fillText(person, W / 2, y + 50);
    y += 126;
  }

  // Footer signature
  ctx.fillStyle = "#6e7080";
  ctx.font = "500 24px system-ui, sans-serif";
  ctx.fillText(params.signature || `Read more on ${params.siteName}`, W / 2, H - 150);

  const webp = await canvasToWebP(canvas, 0.9);
  const contentSha256 = await computeContentSha256(webp);
  return {
    id: `credit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: "00_mommyscans_credits.webp",
    previewUrl: URL.createObjectURL(webp),
    blob: webp,
    width: W,
    height: H,
    originalBytes: webp.size,
    optimizedBytes: webp.size,
    wasSplit: false,
    isCredit: true,
    contentSha256,
  };
}
