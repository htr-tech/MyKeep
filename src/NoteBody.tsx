import { Fragment, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Check, Copy, Download } from "lucide-react";
import type { HLJSApi } from "highlight.js";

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

function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens = text.split(/(`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)|\*\*[^*\n]+\*\*|__[^_\n]+__|~~[^~\n]+~~|\*[^*\n]+\*|_[^_\n]+_)/g);
  return tokens.filter(Boolean).map((token, index) => {
    if (token.startsWith("`") && token.endsWith("`") && token.length >= 2) {
      return <code className="inline-code" key={index}>{token.slice(1, -1)}</code>;
    }
    if (token.startsWith("[") && token.includes("](") && token.endsWith(")")) {
      const split = token.indexOf("](");
      const label = token.slice(1, split);
      const href = safeLinkHref(token.slice(split + 2, -1));
      if (href) {
        return <a key={index} href={href} target="_blank" rel="noopener noreferrer">{label}</a>;
      }
    }
    if ((token.startsWith("**") && token.endsWith("**")) || (token.startsWith("__") && token.endsWith("__"))) {
      return <strong key={index}>{renderInlineMarkdown(token.slice(2, -2))}</strong>;
    }
    if (token.startsWith("~~") && token.endsWith("~~")) {
      return <del key={index}>{renderInlineMarkdown(token.slice(2, -2))}</del>;
    }
    if ((token.startsWith("*") && token.endsWith("*")) || (token.startsWith("_") && token.endsWith("_"))) {
      return <em key={index}>{renderInlineMarkdown(token.slice(1, -1))}</em>;
    }
    return <Fragment key={index}>{token}</Fragment>;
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

    const heading = /^(#{1,4})\s+(.+)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const content = renderInlineMarkdown(heading[2]);
      const Tag = level === 1 ? "h3" : level === 2 ? "h4" : level === 3 ? "h5" : "h6";
      blocks.push(<Tag className={`md-h md-h${level}`} key={blocks.length}>{content}</Tag>);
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
  return text.split("\n").map((line, index) => {
    const prefix = index > 0 ? "\n" : "";
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) return <Fragment key={index}>{prefix}</Fragment>;
    const heading = /^#{1,4}\s+(.+)$/.exec(line);
    if (heading) return <Fragment key={index}>{prefix}<strong>{renderInlineMarkdown(heading[1])}</strong></Fragment>;
    if (/^\s*>\s?/.test(line)) return <Fragment key={index}>{prefix}<em>{renderInlineMarkdown(line.replace(/^\s*>\s?/, ""))}</em></Fragment>;
    if (/^\s*[-*+]\s+/.test(line)) return <Fragment key={index}>{prefix}• {renderInlineMarkdown(line.replace(/^\s*[-*+]\s+/, ""))}</Fragment>;
    return <Fragment key={index}>{prefix}{renderInlineMarkdown(line)}</Fragment>;
  });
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
        : <code className="hljs inline-code" key={index} dangerouslySetInnerHTML={{ __html: highlight(segment.code, segment.language, hljs).html }} />)}
    </span>;
  }
  return <div className="note-body">
    {segments.map((segment, index) => segment.type === "text"
      ? <MarkdownText key={index} text={segment.value} />
      : <CodeBlock key={index} language={segment.language} code={segment.code} interactive hljs={hljs} />)}
  </div>;
}
