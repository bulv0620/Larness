import { useMemo } from "react";
import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useFileLinkOpener } from "@/features/files/FileLinkProvider";
import { parseFileHref } from "@/features/files/fileLinks";

const LINK_CLASS =
  "text-ds-accent underline decoration-ds-accent/40 underline-offset-2 hover:decoration-ds-accent";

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
    a: ({ children, href }) => {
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
    },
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
}: {
  text: string;
  /** Embedded documents keep browser links; chat answers open workspace files. */
  fileLinks?: boolean;
}) {
  const opener = useFileLinkOpener();
  const components = useMemo(
    () => markdownComponents(fileLinks ? opener : null),
    [fileLinks, opener],
  );
  return (
    <div className="markdown-body [&_pre_code]:bg-transparent [&_pre_code]:p-0">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
