import { PageHeader } from "@larness/ui";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

describe("PageHeader", () => {
  it("renders the primary mobile/desktop header with real back action and actions", async () => {
    const onBack = vi.fn();
    const user = userEvent.setup();
    render(
      <PageHeader
        title="设置"
        variant="primary"
        back={{ label: "返回工作空间", onClick: onBack }}
        actions={<button type="button">新建任务</button>}
        description="管理当前工作区的设置"
      />,
    );
    const heading = screen.getByRole("heading", { level: 1, name: "设置" });
    expect(heading.className).toContain("ds-page-title-primary");
    expect(heading.className).toContain("ds-wrap-balance");
    const back = screen.getByRole("button", { name: "返回工作空间" });
    expect(back.className).toContain("min-h-11");
    expect(back.className).toContain("text-ds-brand");
    expect(back.className).toContain("ds-focus-ring");
    expect(back.parentElement?.className).toContain("min-[900px]:hidden");
    await user.click(back);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "新建任务" })).toBeInTheDocument();
    expect(screen.getByText("管理当前工作区的设置").className).toContain("text-ds-ink-2");
    expect(document.querySelector("h1")?.textContent).toBe("设置");
  });

  it("supports detail and responsive variants with link back semantics and heading levels", () => {
    const { rerender } = render(
      <PageHeader
        title="连接详情"
        variant="detail"
        level={2}
        back={{ label: "模型与凭据", href: "#models" }}
      />,
    );
    const detail = screen.getByRole("heading", { level: 2, name: "连接详情" });
    expect(detail.className).toContain("text-[17px]");
    expect(detail.className).toContain("min-[900px]:text-[22px]");
    expect(detail.className).toContain("min-[900px]:leading-[28px]");
    const link = screen.getByRole("link", { name: "模型与凭据" });
    expect(link).toHaveAttribute("href", "#models");
    const linkLabel = within(link).getByText("模型与凭据");
    expect(linkLabel).toHaveClass("whitespace-nowrap");
    expect(linkLabel).not.toHaveClass("truncate");
    expect(link.parentElement?.parentElement?.className).toContain(
      "grid-cols-[minmax(44px,1fr)_auto_minmax(44px,1fr)]",
    );
    expect(link.parentElement?.className).not.toContain("min-[900px]:hidden");

    rerender(
      <PageHeader
        title="模型与凭据"
        variant="responsive"
        back={{ label: "设置", onClick: () => undefined }}
      />,
    );
    const responsive = screen.getByRole("heading", { level: 1, name: "模型与凭据" });
    expect(responsive.className).toContain("min-[900px]:text-[26px]");
    expect(responsive.className).toContain("min-[900px]:leading-[32px]");
    expect(responsive.className).toContain("whitespace-nowrap");
    expect(responsive.className).not.toContain("truncate");
    expect(screen.getByRole("button", { name: "设置" }).parentElement?.className).toContain(
      "min-[900px]:hidden",
    );
  });

  it("renders only the title when description is omitted", () => {
    const { container } = render(<PageHeader title="设置" />);
    expect(screen.getByRole("heading", { level: 1, name: "设置" })).toBeInTheDocument();
    expect(container.querySelector("p")).toBeNull();
    expect(container.querySelector(".ds-type-caption")).toBeNull();
  });

  it("wraps long titles without breaking layout", () => {
    render(<PageHeader title={"很长的页面标题".repeat(20)} />);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.className).toContain("min-w-0");
    expect(heading.className).toContain("flex-1");
    expect(heading.className).not.toContain("truncate");
  });
});
