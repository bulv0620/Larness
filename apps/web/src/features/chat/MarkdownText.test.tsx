import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FileLinkProvider } from "@/features/files/FileLinkProvider";
import { MarkdownText } from "./MarkdownText";

describe("MarkdownText", () => {
  it("renders headings, tables, lists and inline code", () => {
    render(
      <MarkdownText
        text={
          "# 项目概况\n\n| 文件 | 作用 |\n| --- | --- |\n| `source.py` | 主程序 |\n\n- 第一项\n- 第二项"
        }
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "项目概况" })).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "文件" })).toBeInTheDocument();
    expect(screen.getByText("source.py").tagName).toBe("CODE");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByText("| 文件 | 作用 |")).not.toBeInTheDocument();
  });

  it("renders tables in a horizontal scroll container with natural width", () => {
    render(<MarkdownText text={"| 名称 | 状态 |\n| --- | --- |\n| 构建 | 通过 |"} />);

    const table = screen.getByRole("table");
    expect(table).toHaveClass("min-w-max");
    expect(table.parentElement).toHaveClass("overflow-x-auto");
    expect(table.parentElement).toHaveClass("overscroll-x-contain");
  });

  it("forwards GFM column alignment to header cells", () => {
    render(<MarkdownText text={"| 名称 | 状态 |\n| :---: | --- |\n| 构建 | 通过 |"} />);

    expect(screen.getByRole("columnheader", { name: "名称" })).toHaveStyle({
      textAlign: "center",
    });
  });
});

describe("MarkdownText file links", () => {
  it("opens workspace file links through the app opener instead of a browser tab", () => {
    const open = vi.fn();
    render(
      <FileLinkProvider onOpen={open}>
        <MarkdownText text={"见 [编辑器](./apps/web/src/editor.tsx:12)。"} />
      </FileLinkProvider>,
    );

    const link = screen.getByRole("link", { name: "编辑器" });
    expect(link).toHaveAttribute("title", "在 Larness 中打开 apps/web/src/editor.tsx");
    expect(link).not.toHaveAttribute("target");

    fireEvent.click(link);
    expect(open).toHaveBeenCalledWith("apps/web/src/editor.tsx");
  });

  it("keeps external links as new-tab links", () => {
    const open = vi.fn();
    render(
      <FileLinkProvider onOpen={open}>
        <MarkdownText text={"[文档](https://example.com/docs)"} />
      </FileLinkProvider>,
    );

    const link = screen.getByRole("link", { name: "文档" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noreferrer");
    expect(open).not.toHaveBeenCalled();
  });

  it("keeps the previous link behavior without an opener", () => {
    render(<MarkdownText text={"[note.txt](note.txt)"} />);

    expect(screen.getByRole("link", { name: "note.txt" })).toHaveAttribute("target", "_blank");
  });

  it("lets embedded documents opt out of workspace file links", () => {
    const open = vi.fn();
    render(
      <FileLinkProvider onOpen={open}>
        <MarkdownText text={"[note.txt](note.txt)"} fileLinks={false} />
      </FileLinkProvider>,
    );

    expect(screen.getByRole("link", { name: "note.txt" })).toHaveAttribute("target", "_blank");
    expect(open).not.toHaveBeenCalled();
  });
});
