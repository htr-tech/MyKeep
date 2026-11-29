const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const HTML_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Cache-Control": "no-cache",
};

function publicWebUrl(value: string): URL | null {
  if (value.length > 2048) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password
      || (url.port && url.port !== "80" && url.port !== "443")
      || !host.includes(".") || host.startsWith("[") || /^\d+\.\d+\.\d+\.\d+$/.test(host)
      || /(?:^|\.)(?:localhost|local|internal|test|invalid|example|onion)$/.test(host)) return null;
    return url;
  } catch {
    return null;
  }
}

function decodeEntities(value: string): string {
  return value.replace(/&(#(?:x[0-9a-f]+|\d+)|amp|quot|apos|lt|gt);/gi, (match, entity: string) => {
    const named: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
    if (entity.startsWith("#")) {
      const code = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return named[entity.toLowerCase()] ?? match;
  });
}

function tagAttributes(tag: string): Map<string, string> {
  const attrs = new Map<string, string>();
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    attrs.set(match[1].toLowerCase(), decodeEntities(match[2] ?? match[3] ?? match[4] ?? ""));
  }
  return attrs;
}

function metadata(html: string): Map<string, string> {
  const result = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attrs = tagAttributes(tag);
    const key = (attrs.get("property") ?? attrs.get("name") ?? "").toLowerCase();
    if (key && !result.has(key)) result.set(key, attrs.get("content") ?? "");
  }
  return result;
}

async function readText(response: Response, limit: number, stopAtHead: boolean): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let html = "";
  let bytes = 0;
  try {
    while (bytes < limit) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      html += decoder.decode(value.slice(0, Math.max(0, limit - (bytes - value.byteLength))), { stream: true });
      if (stopAtHead && /<\/head\s*>/i.test(html)) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return html;
}

async function fetchPublicPage(target: URL, signal: AbortSignal): Promise<{ response: Response; url: URL }> {
  let current = target;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    // Check each hop before fetching so a public URL cannot redirect to an internal host.
    const response = await fetch(current.toString(), { redirect: "manual", headers: HTML_HEADERS, signal });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("Location");
      await response.body?.cancel().catch(() => undefined);
      if (!location || redirects === MAX_REDIRECTS) throw new Error("Invalid redirect");
      const next = publicWebUrl(new URL(location, current).toString());
      if (!next) throw new Error("Unsafe redirect");
      current = next;
      continue;
    }
    const finalUrl = response.url ? publicWebUrl(response.url) : current;
    if (!finalUrl) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error("Unsafe response URL");
    }
    return { response, url: finalUrl };
  }
  throw new Error("Too many redirects");
}

function youtubeVideoId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  let id = "";
  if (host === "youtu.be") {
    id = url.pathname.split("/").filter(Boolean)[0] ?? "";
  } else if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com" || host === "youtube-nocookie.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "watch") id = url.searchParams.get("v") ?? "";
    else if (["shorts", "live", "embed", "v"].includes(parts[0] ?? "")) id = parts[1] ?? "";
  } else {
    return null;
  }
  return /^[A-Za-z0-9_-]{6,32}$/.test(id) ? id : null;
}

async function youtubePreview(target: URL, videoId: string, signal: AbortSignal): Promise<Response> {
  const fallbackImage = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  let title = "";
  let description = "";
  let image = fallbackImage;
  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`;
    const res = await fetch(oembedUrl, { headers: { Accept: "application/json" }, signal });
    if (res.ok) {
      const data = await res.json() as { title?: unknown; author_name?: unknown; thumbnail_url?: unknown };
      if (typeof data.title === "string") title = data.title.trim();
      if (typeof data.author_name === "string") description = data.author_name.trim();
      if (typeof data.thumbnail_url === "string") {
        image = publicWebUrl(data.thumbnail_url)?.toString() || fallbackImage;
      }
    }
  } catch { /* Fall back to the deterministic YouTube thumbnail URL when oEmbed is unavailable. */ }
  return Response.json({
    title: title.slice(0, 300) || target.hostname,
    description: description.slice(0, 500),
    image,
    hostname: target.hostname,
  }, { headers: { "Cache-Control": "private, max-age=3600" } });
}

export async function linkPreview(request: Request): Promise<Response> {
  const target = publicWebUrl(new URL(request.url).searchParams.get("url") ?? "");
  if (!target) return Response.json({ error: "The URL is invalid." }, { status: 400 });
  const ytId = youtubeVideoId(target);
  if (ytId) return youtubePreview(target, ytId, AbortSignal.timeout(9000));
  try {
    const { response, url } = await fetchPublicPage(target, AbortSignal.timeout(9000));
    if (!response.ok || !/^(text\/html|application\/xhtml\+xml)\b/i.test(response.headers.get("Content-Type") ?? "")) {
      return Response.json({ error: "Could not fetch the preview." }, { status: 502 });
    }
    const html = await readText(response, MAX_HTML_BYTES, true);
    const meta = metadata(html);
    const titleTag = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html);
    const foundTitle = (meta.get("og:title") || meta.get("twitter:title") || (titleTag ? decodeEntities(titleTag[1]) : "")).trim();
    const description = (meta.get("og:description") || meta.get("twitter:description") || meta.get("description") || "").trim();
    const imageSource = meta.get("og:image") || meta.get("og:image:url") || meta.get("twitter:image") || meta.get("twitter:image:src") || "";
    let image = "";
    if (imageSource) {
      try { image = publicWebUrl(new URL(imageSource, url).toString())?.toString() ?? ""; }
      catch { /* Keep the title preview even if the image URL is malformed. */ }
    }
    return Response.json({
      title: foundTitle.slice(0, 300) || url.hostname,
      description: description.slice(0, 500),
      image,
      hostname: url.hostname,
    }, { headers: { "Cache-Control": "private, max-age=3600" } });
  } catch {
    return Response.json({ error: "Could not fetch the preview." }, { status: 502 });
  }
}
