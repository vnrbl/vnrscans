"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";

export interface SanitizedEmailDocument {
  srcDoc: string;
  blockedRemoteAssets: number;
  hasLegacyLightMarkup: boolean;
}

function createFrameNonce(seed: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `vnr${seed.replace(/[^a-zA-Z0-9]/g, "")}${Math.random().toString(36).slice(2, 12)}`;
}

export function buildSandboxedEmailDocument(params: {
  rawHtml: string;
  allowRemoteImages: boolean;
  renderDark: boolean;
  frameId: string;
}): SanitizedEmailDocument {
  const { rawHtml, allowRemoteImages, renderDark, frameId } = params;
  let blockedRemoteAssets = 0;

  let cleaned = (rawHtml || "")
    // Strip executable, active, or external-navigation tags completely
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object[\s\S]*?<\/object>/gi, "")
    .replace(/<embed[\s\S]*?>/gi, "")
    .replace(/<form[\s\S]*?<\/form>/gi, "")
    .replace(/<meta[\s\S]*?>/gi, "")
    .replace(/<base[\s\S]*?>/gi, "")
    .replace(/<link\b[^>]*?>/gi, "")
    // Strip inline JS event handlers & dangerous URI schemes
    .replace(/\son[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:javascript|vbscript)\s*:/gi, "blocked:")
    .replace(/data\s*:\s*text\/html/gi, "blocked:text/plain");

  if (!allowRemoteImages) {
    cleaned = cleaned.replace(
      /(<img\b[^>]*?\bsrc\s*=\s*)(["'])(https?:\/\/[^"']+)\2/gi,
      (_full, prefix, quote) => {
        blockedRemoteAssets += 1;
        return `${prefix}${quote}data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7${quote} data-blocked-img="1"`;
      }
    );
    cleaned = cleaned.replace(
      /(<img\b[^>]*?\bsrcset\s*=\s*)(["'])([^"']*https?:\/\/[^"']*)\2/gi,
      () => {
        blockedRemoteAssets += 1;
        return 'data-blocked-srcset="1"';
      }
    );
    cleaned = cleaned.replace(
      /url\(\s*(["']?)(https?:\/\/[^)"']+)\1\s*\)/gi,
      () => {
        blockedRemoteAssets += 1;
        return "none";
      }
    );
  }

  // Detect emails with hardcoded light backgrounds or hardcoded black text so users can toggle paper mode or read comfortably
  const hasLegacyLightMarkup =
    /bgcolor\s*=\s*["']?#(?:fff|ffffff|f[0-9a-f]{5})/i.test(cleaned) ||
    /background(?:-color)?\s*:\s*(?:#fff|#ffffff|white|rgb\(\s*255)/i.test(cleaned);

  // Force all links inside sandboxed email preview to open safely in a new tab with noopener
  cleaned = cleaned.replace(
    /<a\b(?![^>]*\btarget=)/gi,
    '<a target="_blank" rel="noopener noreferrer"'
  );

  const nonce = createFrameNonce(frameId);
  const csp = [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    "style-src 'unsafe-inline'",
    allowRemoteImages ? "img-src https: data:" : "img-src data:",
    "font-src data:",
  ].join("; ");

  const bg = renderDark ? "#131720" : "#ffffff";
  const fg = renderDark ? "#e2e8f0" : "#0f172a";
  const linkColor = renderDark ? "#60a5fa" : "#2563eb";
  const quoteBorder = renderDark ? "rgba(148, 163, 184, 0.32)" : "#cbd5e1";
  const quoteFg = renderDark ? "#94a3b8" : "#475569";
  const hrColor = renderDark ? "rgba(148, 163, 184, 0.22)" : "#e2e8f0";
  const safeFrameId = JSON.stringify(frameId);

  const srcDoc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="color-scheme" content="${renderDark ? "dark light" : "light"}" />
<meta http-equiv="Content-Security-Policy" content="${csp}" />
<style>
  *, *::before, *::after {
    box-sizing: border-box;
  }
  html {
    margin: 0;
    padding: 0;
    background: ${bg};
    color: ${fg};
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-text-size-adjust: 100%;
  }
  body {
    margin: 0;
    padding: 16px 20px 18px;
    background: ${bg};
    color: ${fg};
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif;
    font-size: 14.5px;
    line-height: 1.62;
    overflow-wrap: anywhere;
    word-break: normal;
    overflow-x: auto;
    overflow-y: hidden;
  }
  @media (max-width: 520px) {
    body {
      padding: 14px 14px 16px;
      font-size: 14px;
    }
  }
  a {
    color: ${linkColor};
  }
  img {
    max-width: 100% !important;
    height: auto !important;
  }
  img[data-blocked-img="1"] {
    display: none !important;
  }
  table {
    max-width: 100% !important;
  }
  hr {
    border: 0;
    border-top: 1px solid ${hrColor};
    margin: 14px 0;
  }
  blockquote {
    margin: 10px 0;
    padding: 2px 0 2px 12px;
    border-left: 3px solid ${quoteBorder};
    color: ${quoteFg};
  }
  pre, code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12.5px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .vnr-mail-root {
    display: flow-root;
    width: 100%;
    overflow-x: auto;
    overflow-y: hidden;
  }
</style>
</head>
<body>
<div id="vnr-mail-root" class="vnr-mail-root">${cleaned}</div>
<script nonce="${nonce}">
(function () {
  var fid = ${safeFrameId};
  var root = document.getElementById("vnr-mail-root");
  var lastSent = 0;
  function measure() {
    if (!document.body || !root) return;
    var rectH = Math.ceil(root.getBoundingClientRect().height);
    var scrollH = Math.ceil(root.scrollHeight);
    var bodyStyle = window.getComputedStyle(document.body);
    var pad = (parseFloat(bodyStyle.paddingTop) || 0) + (parseFloat(bodyStyle.paddingBottom) || 0);
    var h = Math.max(48, Math.max(rectH, scrollH) + Math.ceil(pad) + 2);
    if (Math.abs(h - lastSent) >= 1) {
      lastSent = h;
      window.parent.postMessage({ type: "vnr-mail-frame-height", frameId: fid, height: h }, "*");
    }
  }
  measure();
  if (typeof ResizeObserver !== "undefined") {
    var ro = new ResizeObserver(measure);
    if (root) ro.observe(root);
    ro.observe(document.body);
  }
  window.addEventListener("load", measure);
  window.addEventListener("resize", measure);
  var imgs = document.images || [];
  for (var i = 0; i < imgs.length; i++) {
    imgs[i].addEventListener("load", measure);
    imgs[i].addEventListener("error", measure);
  }
  setTimeout(measure, 60);
  setTimeout(measure, 240);
})();
</script>
</body>
</html>`;

  return { srcDoc, blockedRemoteAssets, hasLegacyLightMarkup };
}

export function SandboxedEmailFrame({
  messageId,
  rawHtml,
  allowRemoteImages,
  renderDark,
}: {
  messageId: string;
  rawHtml: string;
  allowRemoteImages: boolean;
  renderDark: boolean;
}) {
  const reactId = useId();
  const frameId = `mail-frame-${messageId}-${reactId}`;
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [height, setHeight] = useState<number>(96);

  const doc = useMemo(
    () =>
      buildSandboxedEmailDocument({
        rawHtml,
        allowRemoteImages,
        renderDark,
        frameId,
      }),
    [rawHtml, allowRemoteImages, renderDark, frameId]
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) {
        return;
      }
      const data = event.data;
      if (!data || data.type !== "vnr-mail-frame-height" || data.frameId !== frameId) {
        return;
      }
      const rawH = Number(data.height);
      if (Number.isFinite(rawH) && rawH >= 40 && rawH <= 60_000) {
        setHeight(Math.ceil(rawH));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [frameId]);

  return (
    <iframe
      ref={iframeRef}
      data-testid={`mail-iframe-${messageId}`}
      title={`Email message ${messageId}`}
      // Isolated unique opaque origin (NO allow-same-origin); only our CSP-nonced ResizeObserver script can run
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      scrolling="no"
      srcDoc={doc.srcDoc}
      style={{
        height: `${height}px`,
        overflow: "hidden",
      }}
      className="block w-full border-0 bg-transparent transition-[height] duration-100 ease-out"
    />
  );
}
