import { Toast } from "@larness/ui";
import { Copy, Terminal } from "lucide-react";
import { isValidElement, type ReactNode, useMemo } from "react";
import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useFileLinkOpener } from "@/features/files/FileLinkProvider";
import { parseFileHref } from "@/features/files/fileLinks";
import { useCopyFeedback } from "./copyFeedback";

const LINK_CLASS =
  "text-ds-accent underline decoration-ds-accent/40 underline-offset-2 hover:decoration-ds-accent";

function nodeText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return nodeText(node.props.children);
  return "";
}

function nodeClassName(node: ReactNode): string {
  if (isValidElement<{ className?: string }>(node)) return node.props.className ?? "";
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = nodeClassName(child);
      if (found) return found;
    }
  }
  return "";
}

function declaredLanguage(children: ReactNode): string | null {
  const match = /(?:^|\s)language-([^\s]+)/.exec(nodeClassName(children));
  return match?.[1] ?? null;
}

function renderLink(
  children: ReactNode,
  href: string | undefined,
  openFileLink: ((path: string) => void) | null,
) {
  const path = href ? parseFileHref(href) : null;
  if (path && openFileLink)
    return (
      <a
        href={href}
        title={`在 Larness 中打开 ${path}`}
        className={LINK_CLASS}
        onClick={(event) => {
          event.preventDefault();
          openFileLink(path);
        }}
        onAuxClick={(event) => {
          if (event.button === 1) event.preventDefault();
        }}
      >
        {children}
      </a>
    );
  return (
    <a href={href} target="_blank" rel="noreferrer" className={LINK_CLASS}>
      {children}
    </a>
  );
}

function ChatCodeBlock({ code, language }: { code: string; language: string | null }) {
  const { notice, copy, clear } = useCopyFeedback();
  return (
    <>
      <div className="ws-chat-code-block">
        <div className="ws-chat-code-head">
          <Terminal size={16} aria-hidden="true" />
          {language === null ? null : <span className="ws-chat-code-language">{language}</span>}
          <button
            type="button"
            className="ws-chat-code-copy"
            onClick={() => copy(code, "已复制代码")}
          >
            <Copy size={16} aria-hidden="true" />
            复制代码
          </button>
        </div>
        <pre>
          <code className={language === null ? undefined : `language-${language}`}>{code}</code>
        </pre>
      </div>
      <Toast
        appearance="v321"
        message={notice?.message ?? null}
        tone={notice?.tone}
        onDismiss={clear}
      />
    </>
  );
}

function chatMarkdownComponents(openFileLink: ((path: string) => void) | null): Components {
  return {
    h1: ({ children }) => <h1>{children}</h1>,
    h2: ({ children }) => <h2>{children}</h2>,
    h3: ({ children }) => <h3>{children}</h3>,
    p: ({ children }) => <p>{children}</p>,
    strong: ({ children }) => <strong>{children}</strong>,
    em: ({ children }) => <em>{children}</em>,
    a: ({ children, href }) => renderLink(children, href, openFileLink),
    ul: ({ children }) => <ul>{children}</ul>,
    ol: ({ children }) => <ol>{children}</ol>,
    li: ({ children }) => <li>{children}</li>,
    blockquote: ({ children }) => <blockquote>{children}</blockquote>,
    hr: () => <hr />,
    pre: ({ children }) => (
      <ChatCodeBlock code={nodeText(children)} language={declaredLanguage(children)} />
    ),
    code: ({ children, className }) =>
      className?.includes("language-") ? (
        <code className={className}>{children}</code>
      ) : (
        <code className="ws-chat-inline-code">{children}</code>
      ),
    table: ({ children }) => (
      <div className="ws-chat-table-wrap">
        <table className="ws-chat-table">{children}</table>
      </div>
    ),
    thead: ({ children }) => <thead>{children}</thead>,
    th: ({ children, style }) => <th style={style}>{children}</th>,
    td: ({ children, style }) => <td style={style}>{children}</td>,
    tr: ({ children }) => <tr>{children}</tr>,
  };
}

function markdownComponents(openFileLink: ((path: string) => void) | null): Components {
  return {
    h1: ({ children }) => (
      <h1 className="mb-2 mt-1 text-[15px] font-medium leading-6 text-ds-ink">{children}</h1>
    ),
    h2: ({ children }) => (
      <h2 className="mb-1.5 mt-3 text-[14px] font-medium leading-5 text-ds-ink">{children}</h2>
    ),
    h3: ({ children }) => (
      <h3 className="mb-1 mt-2.5 text-[13px] font-medium leading-5 text-ds-ink">{children}</h3>
    ),
    p: ({ children }) => <p className="my-1.5 leading-[1.65] first:mt-0 last:mb-0">{children}</p>,
    strong: ({ children }) => <strong className="font-medium text-ds-ink">{children}</strong>,
    em: ({ children }) => <em className="italic">{children}</em>,
    a: ({ children, href }) => renderLink(children, href, openFileLink),
    ul: ({ children }) => (
      <ul className="my-1.5 list-disc space-y-0.5 pl-5 marker:text-ds-ink-2">{children}</ul>
    ),
    ol: ({ children }) => (
      <ol className="my-1.5 list-decimal space-y-0.5 pl-5 marker:text-ds-ink-2">{children}</ol>
    ),
    li: ({ children }) => <li className="leading-[1.65]">{children}</li>,
    blockquote: ({ children }) => (
      <blockquote className="my-2 border-l-2 border-ds-accent/30 pl-3 text-ds-ink-2">
        {children}
      </blockquote>
    ),
    hr: () => <hr className="my-3 border-ds-divider" />,
    pre: ({ children }) => (
      <pre className="my-2 overflow-x-auto rounded-lg bg-ds-secondary px-3 py-2.5 font-mono text-[12px] leading-5 text-ds-ink">
        {children}
      </pre>
    ),
    code: ({ children, className }) => (
      <code
        className={
          className
            ? `font-mono ${className}`
            : "rounded bg-ds-secondary px-1 py-[1px] font-mono text-[.92em] text-ds-ink"
        }
      >
        {children}
      </code>
    ),
    table: ({ children }) => (
      <div className="my-2 overscroll-x-contain overflow-x-auto rounded-lg border border-ds-divider">
        <table className="w-full min-w-max border-collapse text-left text-[11.5px] [overflow-wrap:anywhere] min-[900px]:text-[12px]">
          {children}
        </table>
      </div>
    ),
    thead: ({ children }) => <thead className="bg-ds-secondary text-ds-ink-2">{children}</thead>,
    th: ({ children, style }) => (
      <th
        style={style}
        className="whitespace-nowrap border-b border-ds-strong px-3 py-1.5 font-medium"
      >
        {children}
      </th>
    ),
    td: ({ children, style }) => (
      <td
        style={style}
        className="max-w-[320px] border-b border-ds-divider/70 px-3 py-1.5 align-middle"
      >
        {children}
      </td>
    ),
    tr: ({ children }) => (
      <tr className="even:bg-ds-secondary/40 last:[&>td]:border-b-0">{children}</tr>
    ),
  };
}

export function MarkdownText({
  text,
  fileLinks = true,
  variant = "document",
}: {
  text: string;
  /** Embedded documents keep browser links; chat answers open workspace files. */
  fileLinks?: boolean;
  /** Chat answers use the message-stream reading hierarchy and code toolbar. */
  variant?: "document" | "chat";
}) {
  const opener = useFileLinkOpener();
  const chat = variant === "chat";
  const components = useMemo(
    () =>
      chat
        ? chatMarkdownComponents(fileLinks ? opener : null)
        : markdownComponents(fileLinks ? opener : null),
    [chat, fileLinks, opener],
  );
  return (
    <div
      className={
        chat
          ? "markdown-body ws-chat-markdown"
          : "markdown-body [&_pre_code]:bg-transparent [&_pre_code]:p-0"
      }
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
