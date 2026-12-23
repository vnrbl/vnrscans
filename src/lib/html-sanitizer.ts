/**
 * Strict allowlist HTML sanitizer for novel reader and rich-text display.
 *
 * Uses a deterministic tokenizer (not brittle black-list regexes) that:
 *  - Drops dangerous elements AND their inner content (script, style, svg, iframe, etc.)
 *  - Emits only explicitly allowlisted tags and attributes
 *  - Decodes numeric and named HTML entities before validating URI schemes
 *  - Restricts `style` declarations to a small set of safe typographic properties
 *  - Escapes all emitted text and attribute values
 */

const STRIP_WITH_CONTENT_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "svg",
  "math",
  "template",
  "noscript",
  "textarea",
  "select",
  "title",
  "head",
]);

const ALLOWED_TAGS = new Set([
  "p", "br", "b", "strong", "i", "em", "u", "s", "strike", "del",
  "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "span", "div",
  "hr", "ul", "ol", "li", "img", "a", "table", "thead", "tbody",
  "tr", "th", "td", "pre", "code",
]);

const VOID_TAGS = new Set(["br", "hr", "img"]);

const GLOBAL_ALLOWED_ATTRS = new Set(["class", "title"]);
const TAG_ALLOWED_ATTRS: Record<string, Set<string>> = {
  img: new Set(["src", "alt", "width", "height"]),
  a: new Set(["href"]),
  th: new Set(["colspan", "rowspan"]),
  td: new Set(["colspan", "rowspan"]),
};

const SAFE_STYLE_PROPS = new Set([
  "text-align",
  "font-weight",
  "font-style",
  "text-decoration",
  "color",
  "background-color",
  "margin",
  "margin-top",
  "margin-bottom",
  "padding",
  "padding-left",
  "line-height",
]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  colon: ":",
  tab: "\t",
  newline: "\n",
};

function decodeEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    })
    .replace(/&#([0-9]+);?/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    })
    .replace(/&([a-z]+);/gi, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
}

function escapeText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeAttr(val: string): string {
  return val
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function stripControlAndWhitespace(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) continue;
    out += input[i];
  }
  return out;
}

function sanitizeUri(rawValue: string, allowMailto: boolean): string | null {
  const decoded = decodeEntities(rawValue);
  // Strip ASCII control characters and whitespace when checking scheme
  const compact = stripControlAndWhitespace(decoded).toLowerCase();
  if (!compact) return null;

  if (decoded.trim().startsWith("/") && !decoded.trim().startsWith("//") && !decoded.trim().startsWith("/\\")) {
    return decoded.trim();
  }

  try {
    const parsed = new URL(decoded.trim());
    const proto = parsed.protocol.toLowerCase();
    if (proto === "http:" || proto === "https:") return parsed.toString();
    if (allowMailto && proto === "mailto:") return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

function sanitizeStyle(rawStyle: string): string | null {
  const decoded = decodeEntities(rawStyle);
  if (/url\s*\(|expression\s*\(|@import|behavior\s*:|-moz-binding|javascript:/i.test(decoded)) {
    return null;
  }
  const safeParts: string[] = [];
  for (const decl of decoded.split(";")) {
    const idx = decl.indexOf(":");
    if (idx === -1) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const val = decl.slice(idx + 1).trim();
    if (!SAFE_STYLE_PROPS.has(prop)) continue;
    if (!/^[a-zA-Z0-9#%.,\s()+-]+$/.test(val)) continue;
    safeParts.push(`${prop}: ${val}`);
  }
  return safeParts.length > 0 ? safeParts.join("; ") : null;
}

function parseAttributes(attrSource: string): Array<{ name: string; value: string }> {
  const attrs: Array<{ name: string; value: string }> = [];
  const re = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrSource)) !== null) {
    const name = m[1].toLowerCase();
    const value = m[2] ?? m[3] ?? m[4] ?? "";
    attrs.push({ name, value });
  }
  return attrs;
}

export function sanitizeHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== "string") return "";

  const out: string[] = [];
  let i = 0;
  let skipDepth = 0;
  let skipTag = "";

  while (i < rawHtml.length) {
    const lt = rawHtml.indexOf("<", i);
    if (lt === -1) {
      if (skipDepth === 0) out.push(escapeText(rawHtml.slice(i)));
      break;
    }

    if (lt > i && skipDepth === 0) {
      out.push(escapeText(rawHtml.slice(i, lt)));
    }

    // Drop HTML comments
    if (rawHtml.startsWith("<!--", lt)) {
      const endComment = rawHtml.indexOf("-->", lt + 4);
      i = endComment === -1 ? rawHtml.length : endComment + 3;
      continue;
    }

    // Find end of tag (respecting quotes)
    let gt = -1;
    let quote: string | null = null;
    for (let j = lt + 1; j < rawHtml.length; j++) {
      const ch = rawHtml[j];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === ">") {
        gt = j;
        break;
      }
    }

    if (gt === -1) {
      // Unclosed tag: emit escaped literal text and stop
      if (skipDepth === 0) out.push(escapeText(rawHtml.slice(lt)));
      break;
    }

    const rawTagBody = rawHtml.slice(lt + 1, gt);
    i = gt + 1;

    const tagMatch = rawTagBody.match(/^\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9:-]*)([\s\S]*)$/);
    if (!tagMatch) continue;

    const isClosing = tagMatch[1] === "/";
    const tagName = tagMatch[2].toLowerCase();
    const rest = tagMatch[3] || "";
    const isSelfClosing = /\/\s*$/.test(rest);

    // Handle skipped dangerous element subtrees
    if (skipDepth > 0) {
      if (tagName === skipTag) {
        if (isClosing) {
          skipDepth -= 1;
          if (skipDepth === 0) skipTag = "";
        } else if (!isSelfClosing) {
          skipDepth += 1;
        }
      }
      continue;
    }

    if (STRIP_WITH_CONTENT_TAGS.has(tagName)) {
      if (!isClosing && !isSelfClosing && tagName !== "embed") {
        skipDepth = 1;
        skipTag = tagName;
      }
      continue;
    }

    if (!ALLOWED_TAGS.has(tagName)) continue;

    if (isClosing) {
      if (!VOID_TAGS.has(tagName)) out.push(`</${tagName}>`);
      continue;
    }

    const tagAttrs = TAG_ALLOWED_ATTRS[tagName];
    const parsedAttrs = parseAttributes(rest.replace(/\/\s*$/, ""));
    const emittedAttrs: string[] = [];

    for (const { name, value } of parsedAttrs) {
      if (name.startsWith("on")) continue;

      if (name === "style") {
        const cleanStyle = sanitizeStyle(value);
        if (cleanStyle) emittedAttrs.push(`style="${escapeAttr(cleanStyle)}"`);
        continue;
      }

      const allowed = GLOBAL_ALLOWED_ATTRS.has(name) || Boolean(tagAttrs?.has(name));
      if (!allowed) continue;

      if (name === "src" && tagName === "img") {
        const safeSrc = sanitizeUri(value, false);
        if (safeSrc) emittedAttrs.push(`src="${escapeAttr(safeSrc)}"`);
        continue;
      }

      if (name === "href" && tagName === "a") {
        const safeHref = sanitizeUri(value, true);
        if (safeHref) emittedAttrs.push(`href="${escapeAttr(safeHref)}"`);
        continue;
      }

      if (name === "width" || name === "height" || name === "colspan" || name === "rowspan") {
        if (/^\d{1,5}$/.test(value.trim())) {
          emittedAttrs.push(`${name}="${value.trim()}"`);
        }
        continue;
      }

      emittedAttrs.push(`${name}="${escapeAttr(decodeEntities(value))}"`);
    }

    if (tagName === "a") {
      emittedAttrs.push('rel="noopener noreferrer"');
    }

    const attrStr = emittedAttrs.length > 0 ? ` ${emittedAttrs.join(" ")}` : "";
    if (VOID_TAGS.has(tagName)) {
      out.push(`<${tagName}${attrStr} />`);
    } else {
      out.push(`<${tagName}${attrStr}>`);
    }
  }

  return out.join("");
}
