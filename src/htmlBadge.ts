export interface HtmlBadge {
  src: string;
  href: string | null;
  alt: string;
  width: number;
  height: number;
}

const ANCHOR_IMAGE = /^<a\b([^>]*)>\s*<img\b([^>]*)>\s*<\/a>$/i;
const STANDALONE_IMAGE = /^<img\b([^>]*)>$/i;
const ATTRIBUTE = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
export const HTML_BADGE_PATTERN = /<a\b[^>]*>\s*<img\b[^>]*>\s*<\/a>|<img\b[^>]*>/gi;

function readAttributes(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const match of source.matchAll(ATTRIBUTE)) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? "";
  }
  return attrs;
}

function toPixels(raw: string | undefined, max: number): number | null {
  if (!raw) return null;
  const match = /^(\d+(?:\.\d+)?)\s*(?:px)?$/i.exec(raw.trim());
  return match ? Math.min(max, Math.max(1, Math.round(Number(match[1])))) : null;
}

export function parseHtmlBadge(raw: string): HtmlBadge | null {
  const snippet = raw.trim();
  const wrapped = ANCHOR_IMAGE.exec(snippet);
  const standalone = wrapped ? null : STANDALONE_IMAGE.exec(snippet);
  if (!wrapped && !standalone) return null;
  const image = readAttributes(wrapped ? wrapped[2] : standalone![1]);
  const src = image.src?.trim() ?? "";
  if (!/^(https?:\/\/|\/api\/)/i.test(src)) return null;
  const height = toPixels(image.height, 600) ?? 39;
  const width = toPixels(image.width, 600) ?? Math.min(600, Math.round(height * (184 / 39)));
  const anchor = wrapped ? readAttributes(wrapped[1]) : null;
  const href = anchor?.href?.trim() || null;
  return { src, href, alt: (image.alt?.trim() || "Embedded button").slice(0, 200), width, height };
}

export function isDocumentUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname.includes(".") || /^(localhost|127\.0\.0\.1)$/i.test(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function replaceHtmlBadgesWithLinks(text: string): string {
  return text.replace(HTML_BADGE_PATTERN, (snippet) => {
    const badge = parseHtmlBadge(snippet);
    return badge?.href ? ` ${badge.href} ` : " ";
  });
}
