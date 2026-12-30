import { Fragment, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Check, Copy, Download, ExternalLink } from "lucide-react";
import type { HLJSApi } from "highlight.js";
import { HTML_BADGE_PATTERN, isDocumentUrl, parseHtmlBadge } from "./htmlBadge";
import type { HtmlBadge } from "./htmlBadge";

let hljsInstance: HLJSApi | null = null;
let hljsPromise: Promise<HLJSApi> | null = null;

function loadHljs(): Promise<HLJSApi> {
  if (hljsInstance) return Promise.resolve(hljsInstance);
  if (!hljsPromise) {
    hljsPromise = import("highlight.js/lib/common").then((mod) => {
      hljsInstance = mod.default;
      return mod.default;
    });
  }
  return hljsPromise;
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

type Segment =
  | { type: "text"; value: string }
  | { type: "code"; language: string; code: string };

const LANGUAGE_ALIASES: Record<string, string> = {
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  ts: "typescript",
  tsx: "typescript",
  py: "python",
  rb: "ruby",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  yml: "yaml",
  md: "markdown",
  html: "xml",
  vue: "xml",
  svg: "xml",
  c: "c",
  h: "c",
  "c++": "cpp",
  cc: "cpp",
  hpp: "cpp",
  cs: "csharp",
  "c#": "csharp",
  kt: "kotlin",
  rs: "rust",
  go: "go",
  sql: "sql",
  json: "json",
  css: "css",
  scss: "scss",
  less: "less",
  php: "php",
  java: "java",
  swift: "swift",
  dockerfile: "dockerfile",
  ini: "ini",
  toml: "ini",
};

const LANGUAGE_EXTENSIONS: Record<string, string> = {
  javascript: "js",
  typescript: "ts",
  python: "py",
  ruby: "rb",
  bash: "sh",
  yaml: "yml",
  markdown: "md",
  xml: "html",
  csharp: "cs",
  kotlin: "kt",
  rust: "rs",
  cpp: "cpp",
  c: "c",
  go: "go",
  sql: "sql",
  json: "json",
  css: "css",
  scss: "scss",
  less: "less",
  php: "php",
  java: "java",
  swift: "swift",
  ini: "ini",
};

function parseSegments(body: string): Segment[] {
  const lines = body.split("\n");
  const segments: Segment[] = [];
  let text: string[] = [];
  let index = 0;
  while (index < lines.length) {
    const opening = /^\s*```([A-Za-z0-9_+#.-]*)\s*$/.exec(lines[index]);
    if (opening) {
      let closing = index + 1;
      while (closing < lines.length && !/^\s*```\s*$/.test(lines[closing])) closing += 1;
      if (closing < lines.length) {
        if (text.length) segments.push({ type: "text", value: text.join("\n") });
        text = [];
        segments.push({
          type: "code",
          language: opening[1].toLowerCase(),
          code: lines.slice(index + 1, closing).join("\n"),
        });
        index = closing + 1;
        continue;
      }
    }
    text.push(lines[index]);
    index += 1;
  }
  if (text.length) segments.push({ type: "text", value: text.join("\n") });
  return segments;
}

function highlight(code: string, language: string, hljs: HLJSApi | null): { html: string; label: string } {
  const requested = LANGUAGE_ALIASES[language] ?? language;
  if (!hljs) return { html: escapeHtml(code), label: requested || "text" };
  try {
    if (requested && hljs.getLanguage(requested)) {
      return { html: hljs.highlight(code, { language: requested, ignoreIllegals: true }).value, label: requested };
    }
    const auto = hljs.highlightAuto(code);
    return { html: auto.value, label: auto.language ?? (language || "text") };
  } catch {
    return { html: escapeHtml(code), label: language || "text" };
  }
}

function CodeBlock({ language, code, interactive, hljs }: { language: string; code: string; interactive: boolean; hljs: HLJSApi | null }) {
  const rendered = useMemo(() => highlight(code, language, hljs), [code, language, hljs]);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch { /* Clipboard access can be blocked; the download button still works. */ }
  }

  function download() {
    const extension = LANGUAGE_EXTENSIONS[rendered.label] ?? "txt";
    const url = URL.createObjectURL(new Blob([code], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `code.${extension}`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <figure className="code-block">
      <figcaption>
        <span className="code-language">{rendered.label}</span>
        {interactive && <span className="code-actions">
          <button type="button" onClick={() => void copy()} aria-label="Copy code">{copied ? <Check size={12} strokeWidth={2.2} /> : <Copy size={12} strokeWidth={2} />} {copied ? "Copied" : "Copy"}</button>
          <button type="button" onClick={download} aria-label="Download code"><Download size={12} strokeWidth={2} /> Download</button>
        </span>}
      </figcaption>
      <pre><code className="hljs" dangerouslySetInnerHTML={{ __html: rendered.html }} /></pre>
    </figure>
  );
}

function safeLinkHref(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function safeMediaHref(raw: string): string | null {
  return safeLinkHref(raw) ?? (raw.startsWith("/api/") && !raw.startsWith("//") ? raw : null);
}

function formatHref(href: string): string {
  try {
    const url = new URL(href);
    const path = url.pathname === "/" ? "" : url.pathname.length > 32 ? `${url.pathname.slice(0, 31)}…` : url.pathname;
    return `${url.host.replace(/^www\./, "")}${path}`;
  } catch {
    return href;
  }
}

function renderAutoLinks(text: string): ReactNode[] {
  const parts = text.split(/(https?:\/\/[^\s<>"')\]]+)/g);
  return parts.map((part, index) => {
    const trailing = part.match(/[.,;:!?]+$/)?.[0] ?? "";
    const candidate = trailing ? part.slice(0, -trailing.length) : part;
    const href = safeLinkHref(candidate);
    if (href) return <Fragment key={index}><a className="md-link md-autolink" href={href} target="_blank" rel="noopener noreferrer" title={href}>{candidate}<ExternalLink size={11} strokeWidth={2} aria-hidden="true" /></a>{trailing}</Fragment>;
    return <Fragment key={index}>{part}</Fragment>;
  });
}

const INLINE_TOKENS = new RegExp(`(${HTML_BADGE_PATTERN.source}|!\\[[^\\]\\n]*\\]\\([^)\\s]+\\)|\`[^\`\\n]+\`|\\[[^\\]\\n]+\\]\\([^)\\s]+\\)|\\*\\*[^*\\n]+\\*\\*|__[^_\\n]+__|~~[^~\\n]+~~|\\*[^*\\n]+\\*|_[^_\\n]+_)`, "gi");

function HtmlBadgeFrame({ badge }: { badge: HtmlBadge }) {
  const frame = <iframe className="md-badge-frame" src={badge.src} title={badge.alt} width={badge.width} height={badge.height}
    loading="lazy" scrolling="no" tabIndex={-1} referrerPolicy="no-referrer" />;
  const safeHref = badge.href ? isDocumentUrl(badge.href) : null;
  if (!safeHref) return <span className="md-badge">{frame}</span>;
  return <a className="md-badge" href={safeHref} target="_blank" rel="noopener noreferrer" title={safeHref}>
    {frame}<span className="md-badge-overlay" aria-hidden="true" />
  </a>;
}

function renderInlineMarkdown(text: string, interactive = true): ReactNode[] {
  const tokens = text.split(INLINE_TOKENS);
  return tokens.filter(Boolean).map((token, index) => {
    if (token.startsWith("<")) {
      const badge = parseHtmlBadge(token);
      if (badge) return interactive ? <HtmlBadgeFrame key={index} badge={badge} /> : <Fragment key={index}>{badge.alt}</Fragment>;
    }
    if (token.startsWith("![") && token.includes("](") && token.endsWith(")")) {
      const split = token.indexOf("](");
      const alt = token.slice(2, split);
      const src = safeMediaHref(token.slice(split + 2, -1));
      if (interactive && src) return <img className="md-inline-image" src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" key={index} />;
      return <Fragment key={index}>{alt}</Fragment>;
    }
    if (token.startsWith("`") && token.endsWith("`") && token.length >= 2) {
      return <code className="inline-code" key={index}>{token.slice(1, -1)}</code>;
    }
    if (token.startsWith("[") && token.includes("](") && token.endsWith(")")) {
      const split = token.indexOf("](");
      const label = token.slice(1, split);
      const href = safeLinkHref(token.slice(split + 2, -1));
      if (href) {
        if (!interactive) return <Fragment key={index}>{label} ({formatHref(href)})</Fragment>;
        return <a className="md-link" key={index} href={href} target="_blank" rel="noopener noreferrer" title={href}>
          {renderInlineMarkdown(label)}<span className="md-link-url">{formatHref(href)}</span><ExternalLink size={11} strokeWidth={2} aria-hidden="true" />
        </a>;
      }
    }
    if ((token.startsWith("**") && token.endsWith("**")) || (token.startsWith("__") && token.endsWith("__"))) {
      return <strong key={index}>{renderInlineMarkdown(token.slice(2, -2), interactive)}</strong>;
    }
    if (token.startsWith("~~") && token.endsWith("~~")) {
      return <del key={index}>{renderInlineMarkdown(token.slice(2, -2), interactive)}</del>;
    }
    if ((token.startsWith("*") && token.endsWith("*")) || (token.startsWith("_") && token.endsWith("_"))) {
      return <em key={index}>{renderInlineMarkdown(token.slice(1, -1), interactive)}</em>;
    }
    return <Fragment key={index}>{interactive ? renderAutoLinks(token) : token}</Fragment>;
  });
}

function MarkdownText({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }

    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      blocks.push(<hr className="md-hr" key={blocks.length} />);
      index += 1;
      continue;
    }

    const badge = parseHtmlBadge(line.trim());
    if (badge) {
      blocks.push(<HtmlBadgeFrame key={blocks.length} badge={badge} />);
      index += 1;
      continue;
    }

    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const content = renderInlineMarkdown(heading[2]);
      const Tag = level === 1 ? "h3" : level === 2 ? "h4" : level === 3 ? "h5" : "h6";
      blocks.push(<Tag className={`md-h md-h${level}`} key={blocks.length}>{content}</Tag>);
      index += 1;
      continue;
    }

    const image = /^!\[([^\]\n]*)\]\(([^)\s]+)\)$/.exec(line.trim());
    if (image) {
      const src = safeMediaHref(image[2]);
      if (src) blocks.push(<figure className="md-figure" key={blocks.length}>
        <img className="md-image" src={src} alt={image[1]} loading="lazy" referrerPolicy="no-referrer" />
        {image[1] && <figcaption>{image[1]}</figcaption>}
      </figure>);
      index += 1;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        quoteLines.push(lines[index].replace(/^\s*>\s?/, ""));
        index += 1;
      }
      blocks.push(
        <blockquote className="md-quote" key={blocks.length}>
          {quoteLines.map((q, i) => <Fragment key={i}>{i > 0 && <br />}{renderInlineMarkdown(q)}</Fragment>)}
        </blockquote>
      );
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*[-*+]\s+/, ""));
        index += 1;
      }
      blocks.push(<ul className="md-list" key={blocks.length}>{items.map((item, i) => <li key={i}>{renderInlineMarkdown(item)}</li>)}</ul>);
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+\.\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*\d+\.\s+/, ""));
        index += 1;
      }
      blocks.push(<ol className="md-list" key={blocks.length}>{items.map((item, i) => <li key={i}>{renderInlineMarkdown(item)}</li>)}</ol>);
      continue;
    }

    const paragraph: string[] = [];
    while (
      index < lines.length
      && lines[index].trim()
      && !/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(lines[index])
      && !/^(#{1,4})\s+/.test(lines[index])
      && !/^\s*>\s?/.test(lines[index])
      && !/^\s*[-*+]\s+/.test(lines[index])
      && !/^\s*\d+\.\s+/.test(lines[index])
    ) {
      paragraph.push(lines[index]);
      index += 1;
    }
    blocks.push(
      <p className="md-p" key={blocks.length}>
        {paragraph.map((p, i) => <Fragment key={i}>{i > 0 && <br />}{renderInlineMarkdown(p)}</Fragment>)}
      </p>
    );
  }

  return <div className="note-text">{blocks}</div>;
}

function renderCardMarkdown(text: string): ReactNode[] {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 4);
  const result: ReactNode[] = [];
  lines.forEach((line, index) => {
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line) || /^!\[[^\]\n]*\]\([^)\s]+\)$/.test(line)) return;
    const prefix = index > 0 && result.length > 0 ? " " : "";
    const clean = line.replace(HTML_BADGE_PATTERN, (snippet) => parseHtmlBadge(snippet)?.alt ?? "")
      .replace(/!\[([^\]\n]*)\]\([^)\s]+\)/g, "$1");
    const heading = /^#{1,4}\s+(.+)$/.exec(clean);
    if (heading) { result.push(<Fragment key={index}>{prefix}<strong>{renderInlineMarkdown(heading[1], false)}</strong></Fragment>); return; }
    if (/^>\s?/.test(clean)) { result.push(<Fragment key={index}>{prefix}<em>{renderInlineMarkdown(clean.replace(/^>\s?/, ""), false)}</em></Fragment>); return; }
    if (/^[-*+]\s+/.test(clean)) { result.push(<Fragment key={index}>{result.length > 0 && <br />}• {renderInlineMarkdown(clean.replace(/^[-*+]\s+/, ""), false)}</Fragment>); return; }
    result.push(<Fragment key={index}>{prefix}{renderInlineMarkdown(clean, false)}</Fragment>);
  });
  return result;
}

export default function NoteBody({ text, variant = "reader" }: { text: string; variant?: "reader" | "card" }) {
  const segments = useMemo(() => parseSegments(text), [text]);
  const hasCode = useMemo(() => segments.some((segment) => segment.type === "code"), [segments]);
  const [hljs, setHljs] = useState<HLJSApi | null>(hljsInstance);
  useEffect(() => {
    if (!hasCode || hljs) return;
    let active = true;
    void loadHljs().then((loaded) => { if (active) setHljs(loaded); });
    return () => { active = false; };
  }, [hasCode, hljs]);

  if (variant === "card") {
    return <span className="note-body card-note-body">
      {segments.map((segment, index) => segment.type === "text"
        ? <span className="note-text" key={index}>{renderCardMarkdown(segment.value)}</span>
        : null)}
    </span>;
  }
  return <div className="note-body">
    {segments.map((segment, index) => segment.type === "text"
      ? <MarkdownText key={index} text={segment.value} />
      : <CodeBlock key={index} language={segment.language} code={segment.code} interactive hljs={hljs} />)}
  </div>;
}
