const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "h2",
  "h3",
  "h4",
  "ul",
  "ol",
  "li",
  "blockquote",
  "a",
  "div",
  "span",
]);

const STRIP_WITH_CONTENT = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "noscript",
  "svg",
  "math",
]);

const ALLOWED_ALIGN = new Set(["left", "right", "center", "justify"]);

function escapeAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function sanitizeHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^(https?:\/\/|mailto:|#)/i.test(trimmed)) return trimmed;
  return null;
}

/**
 * Pure server-side allowlist sanitizer for rich-text magazine HTML.
 */
export function sanitizeMagazineHtml(input: string): string {
  if (!input) return "";

  let html = input;
  // Remove comments
  html = html.replace(/<!--[\s\S]*?-->/g, "");
  // Remove dangerous elements along with their contents
  for (const tag of STRIP_WITH_CONTENT) {
    const pattern = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "gi");
    html = html.replace(pattern, "");
    const selfClosing = new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi");
    html = html.replace(selfClosing, "");
  }

  return html.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (match, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return "";
    if (match.startsWith("</")) {
      return tag === "br" ? "" : `</${tag}>`;
    }
    if (tag === "br") return "<br>";

    const safeAttrs: string[] = [];

    if (tag === "a") {
      const hrefMatch =
        rawAttrs.match(/\bhref\s*=\s*"([^"]*)"/i) ??
        rawAttrs.match(/\bhref\s*=\s*'([^']*)'/i) ??
        rawAttrs.match(/\bhref\s*=\s*([^\s>]+)/i);
      const safeHref = hrefMatch?.[1] ? sanitizeHref(hrefMatch[1]) : null;
      if (safeHref) {
        safeAttrs.push(`href="${escapeAttr(safeHref)}"`);
        safeAttrs.push('target="_blank"');
        safeAttrs.push('rel="noopener noreferrer nofollow"');
      }
    }

    const styleMatch =
      rawAttrs.match(/\bstyle\s*=\s*"([^"]*)"/i) ??
      rawAttrs.match(/\bstyle\s*=\s*'([^']*)'/i);
    if (styleMatch?.[1]) {
      const alignMatch = styleMatch[1].match(/text-align\s*:\s*([a-z]+)/i);
      const align = alignMatch?.[1]?.toLowerCase();
      if (align && ALLOWED_ALIGN.has(align)) {
        safeAttrs.push(`style="text-align: ${align};"`);
      }
    }

    return safeAttrs.length > 0 ? `<${tag} ${safeAttrs.join(" ")}>` : `<${tag}>`;
  });
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}
