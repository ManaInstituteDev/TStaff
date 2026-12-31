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

const ALLOWED_ALIGN = new Set(["left", "right", "center", "justify"]);

function isSafeUrl(raw: string): boolean {
  return /^(https?:\/\/|mailto:|#)/i.test(raw.trim());
}

function cleanNode(node: Node): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return document.createTextNode(node.textContent ?? "");
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (!ALLOWED_TAGS.has(tag)) {
    const fragment = document.createDocumentFragment();
    for (const child of Array.from(el.childNodes)) {
      const cleaned = cleanNode(child);
      if (cleaned) fragment.appendChild(cleaned);
    }
    return fragment;
  }

  const cleanEl = document.createElement(tag);
  if (tag === "a") {
    const href = el.getAttribute("href") ?? "";
    if (isSafeUrl(href)) {
      cleanEl.setAttribute("href", href.trim());
      cleanEl.setAttribute("target", "_blank");
      cleanEl.setAttribute("rel", "noopener noreferrer nofollow");
    }
  }

  const align = el.style?.textAlign?.toLowerCase();
  if (align && ALLOWED_ALIGN.has(align)) {
    cleanEl.style.textAlign = align;
  }

  for (const child of Array.from(el.childNodes)) {
    const cleaned = cleanNode(child);
    if (cleaned) cleanEl.appendChild(cleaned);
  }
  return cleanEl;
}

export function sanitizeRichHtml(input: string): string {
  if (typeof window === "undefined" || !input) return "";
  const parser = new DOMParser();
  const doc = parser.parseFromString(input, "text/html");
  const container = document.createElement("div");
  for (const child of Array.from(doc.body.childNodes)) {
    const cleaned = cleanNode(child);
    if (cleaned) container.appendChild(cleaned);
  }
  return container.innerHTML;
}
