import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import { BrowserView } from "./BrowserView";

vi.mock("@/lib/env", () => ({ USE_MOCKS: false }));
vi.mock("@/features/services/api", async (original) => ({
  ...(await original<typeof import("@/features/services/api")>()),
  resolvePreview: vi.fn(),
}));

const { resolvePreview } = await import("@/features/services/api");

const tab = {
  id: "tab-preview",
  kind: "browser" as const,
  resourceId: "browser:svc_00000000-0000-0000-0000-000000000001:/",
  title: "预览 web",
  projectId: "prj_1",
  sourceSessionId: null,
  originType: "artifact" as const,
  browser: {
    serviceId: "svc_00000000-0000-0000-0000-000000000001",
    path: "/",
  },
};

it("resolves a one-time ticket and submits it through a POST bootstrap form, never the URL", async () => {
  const submit = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => undefined);
  vi.mocked(resolvePreview).mockResolvedValue({
    origin: "http://abc123.preview.localhost:3211",
    bootstrapUrl: "http://abc123.preview.localhost:3211/__bootstrap",
    ticket: "ticket-1",
    expiresAt: Date.now() + 30_000,
    mode: "embedded",
  });
  const { container } = render(<BrowserView tab={tab} />);
  expect(screen.getByRole("button", { name: "在独立来源打开" })).toBeTruthy();
  await waitFor(() =>
    expect(resolvePreview).toHaveBeenCalledWith(
      tab.browser.serviceId,
      "/",
      "embedded",
      undefined,
      "prj_1",
    ),
  );
  await waitFor(() => expect(submit).toHaveBeenCalled());
  const form = container.querySelector("form");
  expect(form?.getAttribute("action")).toBe("http://abc123.preview.localhost:3211/__bootstrap");
  expect(form?.getAttribute("method")?.toLowerCase()).toBe("post");
  expect((form?.querySelector('input[name="ticket"]') as HTMLInputElement | null)?.value).toBe(
    "ticket-1",
  );
  const iframe = container.querySelector("iframe");
  expect(iframe?.getAttribute("sandbox")).toBe("allow-scripts allow-forms allow-same-origin");
  expect(container.textContent).not.toContain("ticket-1");
  expect(screen.getByText("独立来源", { exact: true })).toHaveClass("whitespace-nowrap");
  expect(screen.queryByText(/不共享管理 Cookie/)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "后退" })).toBeNull();
  expect(screen.queryByRole("button", { name: "前进" })).toBeNull();
  expect(screen.getByText("已登记服务")).toBeVisible();
  submit.mockRestore();
});

it("renders one compact mobile chrome row with back, address, refresh, external and tabs menu", async () => {
  vi.mocked(resolvePreview).mockResolvedValue({
    origin: "http://abc123.preview.localhost:3211",
    bootstrapUrl: "http://abc123.preview.localhost:3211/__bootstrap",
    ticket: "ticket-mobile",
    expiresAt: Date.now() + 30_000,
    mode: "embedded",
  });
  const onBack = vi.fn();
  const { container } = render(
    <BrowserView
      tab={tab}
      layout="mobile"
      onBackList={onBack}
      tabsMenu={
        <button type="button" aria-label="预览标签（1）">
          tabs
        </button>
      }
    />,
  );
  const chrome = container.querySelector<HTMLElement>(".res321-preview-chrome");
  expect(chrome).not.toBeNull();
  if (!chrome) throw new Error("missing preview chrome");
  const back = within(chrome).getByRole("button", { name: "返回预览列表" });
  expect(back).toBeVisible();
  expect(within(chrome).getByRole("button", { name: "刷新预览" })).toBeVisible();
  expect(within(chrome).getByRole("button", { name: "在独立来源打开" })).toBeVisible();
  expect(within(chrome).getByRole("button", { name: "预览标签（1）" })).toBeVisible();
  expect(within(chrome).queryByText("已登记服务")).toBeNull();
  fireEvent.click(back);
  expect(onBack).toHaveBeenCalledTimes(1);
  await waitFor(() =>
    expect(screen.getByText("http://abc123.preview.localhost:3211/")).toBeVisible(),
  );
});

it("shows a generic unreachable state with refresh when the service is gone", async () => {
  const submit = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => undefined);
  vi.mocked(resolvePreview).mockRejectedValue(
    new ApiError(401, "PREVIEW_UNAVAILABLE", "Service is not available for preview"),
  );
  const { container, findByText, queryByText } = render(<BrowserView tab={tab} />);
  expect(await findByText("无法访问")).toBeTruthy();
  expect(await findByText("刷新")).toBeTruthy();
  expect(await findByText("预览不可用")).toBeInTheDocument();
  expect(await findByText("预览服务不可用，请确认服务仍在运行。")).toBeInTheDocument();
  expect(queryByText("解析预览来源…")).toBeNull();
  expect(queryByText(/preview\.enabled/)).toBeNull();
  expect(container.innerHTML).not.toContain("Service is not available for preview");
  expect(submit).not.toHaveBeenCalled();
  expect(container.querySelector("form")?.getAttribute("action") ?? "").toBe("");
  expect(container.querySelector("iframe")?.getAttribute("src")).toBe("about:blank");
  submit.mockRestore();
});

it("keeps the same unreachable state when the gateway is disabled", async () => {
  vi.mocked(resolvePreview).mockRejectedValue(
    new ApiError(503, "PREVIEW_DISABLED", "Preview is not enabled"),
  );
  const { findByText } = render(<BrowserView tab={tab} />);
  expect(await findByText("无法访问")).toBeTruthy();
  expect(await findByText("刷新")).toBeTruthy();
});
