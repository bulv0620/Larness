import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ApiCatalogGroup, ApiCatalogModel } from "@/lib/workspaceApi";
import { ModelControl } from "./ModelControl";

const originalMatchMedia = window.matchMedia;

function mockMobileViewport(mobile: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: mobile && query.includes("max-width: 899px"),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

afterEach(() => {
  window.matchMedia = originalMatchMedia;
});

function model(overrides: Partial<ApiCatalogModel> & Pick<ApiCatalogModel, "id" | "label">) {
  return {
    contextWindow: 128_000,
    capabilities: { inputModalities: ["text", "image"], tools: true },
    thinking: {
      supported: true,
      mode: "levels" as const,
      levels: [
        { id: "low", label: "低" },
        { id: "medium", label: "中" },
        { id: "high", label: "高" },
      ],
    },
    default: false,
    ...overrides,
  } satisfies ApiCatalogModel;
}

const deepseekGroup: ApiCatalogGroup = {
  provider: "deepseek",
  credentialProfileId: "cred_ds",
  credentialLabel: "DeepSeek Key",
  billing: "usage",
  syncedAt: 1,
  stale: false,
  lastRefreshError: null,
  models: [
    model({ id: "deepseek-flash", label: "DeepSeek Flash", default: true }),
    model({
      id: "deepseek-chat",
      label: "DeepSeek Chat",
      thinking: { supported: false, levels: [] },
    }),
  ],
};

const glmGroup: ApiCatalogGroup = {
  provider: "glm",
  credentialProfileId: "cred_glm",
  credentialLabel: "GLM Key",
  billing: "subscription",
  syncedAt: 1,
  stale: false,
  lastRefreshError: null,
  models: [
    model({
      id: "glm-4.6",
      label: "GLM-4.6",
      contextWindow: 200_000,
      thinking: { supported: true, mode: "toggle", levels: [] },
      default: true,
    }),
  ],
};

function renderControl(overrides: Partial<Parameters<typeof ModelControl>[0]> = {}) {
  const onSelectModel = vi.fn();
  const onSelectThinking = vi.fn();
  render(
    <ModelControl
      groups={[deepseekGroup, glmGroup]}
      model={deepseekGroup.models[0]}
      credentialProfileId="cred_ds"
      thinking="medium"
      catalogError={null}
      disabled={false}
      onSelectModel={onSelectModel}
      onSelectThinking={onSelectThinking}
      {...overrides}
    />,
  );
  return { onSelectModel, onSelectThinking };
}

describe("ModelControl desktop anchoring and two-level selection", () => {
  it("anchors a fixed popover with option rows, selected state and focus return", async () => {
    mockMobileViewport(false);
    const user = userEvent.setup();
    const { onSelectModel } = renderControl();
    const trigger = screen.getByRole("button", { name: "模型与思考：DeepSeek Flash · 中" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "模型与思考" });
    expect(dialog.className).toContain("fixed");
    expect(dialog.className).toContain("z-[200]");
    expect(dialog.className).toContain("w-[min(368px,calc(100vw-16px))]");
    expect(dialog.className).toContain("rounded-[15px]");
    expect(dialog.className).toContain("bg-ds-content");
    expect(dialog.className).toContain("shadow-ds-float");
    expect(within(dialog).getByText("模型与思考").className).toContain("text-[12px]");
    expect(within(dialog).queryByText(/下一轮生效/)).toBeNull();
    expect(within(dialog).getAllByRole("button")).toEqual([
      within(dialog).getByRole("button", { name: "模型：DeepSeek Flash" }),
      within(dialog).getByRole("button", { name: "思考强度：中" }),
    ]);
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "模型：DeepSeek Flash" })).toHaveFocus(),
    );

    await user.click(within(dialog).getByRole("button", { name: "模型：DeepSeek Flash" }));
    const modelList = within(dialog).getByRole("list", { name: "GLM Key" });
    expect(modelList).toBeVisible();
    const selected = within(dialog).getByRole("button", { name: "DeepSeek Flash" });
    expect(selected).toHaveAttribute("aria-pressed", "true");
    expect(selected.className).toContain("bg-ds-selected");
    expect(selected.className).toContain("min-h-[36px]");
    expect(selected.className).toContain("rounded-[13px]");
    expect(within(dialog).getAllByText("128K 上下文 · DeepSeek")).toHaveLength(2);
    await waitFor(() => expect(selected).toHaveFocus());

    await user.click(within(dialog).getByRole("button", { name: "返回" }));
    const modelRow = within(dialog).getByRole("button", { name: "模型：DeepSeek Flash" });
    expect(within(dialog).queryByRole("button", { name: "返回" })).toBeNull();
    await waitFor(() => expect(modelRow).toHaveFocus());

    await user.click(within(dialog).getByRole("button", { name: "思考强度：中" }));
    const selectedThinking = within(dialog).getByRole("button", { name: "中" });
    expect(selectedThinking).toHaveAttribute("aria-pressed", "true");
    expect(selectedThinking.className).toContain("bg-ds-selected");
    await waitFor(() => expect(selectedThinking).toHaveFocus());
    await user.click(within(dialog).getByRole("button", { name: "返回" }));
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "思考强度：中" })).toHaveFocus(),
    );

    await user.click(within(dialog).getByRole("button", { name: "模型：DeepSeek Flash" }));
    await user.click(within(dialog).getByRole("button", { name: "DeepSeek Chat" }));
    expect(onSelectModel).toHaveBeenCalledWith("deepseek-chat", "cred_ds");
    expect(screen.queryByRole("dialog", { name: "模型与思考" })).toBeNull();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("closes with Escape, returns focus to the trigger and keeps the selection unchanged", async () => {
    mockMobileViewport(false);
    const user = userEvent.setup();
    const { onSelectModel, onSelectThinking } = renderControl();
    const trigger = screen.getByRole("button", { name: "模型与思考：DeepSeek Flash · 中" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "模型与思考" });
    await user.click(within(dialog).getByRole("button", { name: "思考强度：中" }));
    await user.click(within(dialog).getByRole("button", { name: "高" }));
    expect(onSelectThinking).toHaveBeenCalledWith("high");
    await waitFor(() => expect(trigger).toHaveFocus());
    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "模型与思考" })).toBeNull();
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onSelectModel).not.toHaveBeenCalled();
  });

  it("keeps unavailable catalogs non-selectable and reports the empty state", async () => {
    mockMobileViewport(false);
    const user = userEvent.setup();
    const { onSelectModel } = renderControl({ groups: [], model: undefined });
    const trigger = screen.getByRole("button", { name: "模型与思考：选择模型" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "模型与思考" });
    expect(within(dialog).getByRole("button", { name: "思考强度：不支持" })).toBeDisabled();
    await user.click(within(dialog).getByRole("button", { name: "模型：选择模型" }));
    expect(within(dialog).getByText("还没有模型连接")).toBeVisible();
    expect(within(dialog).getByText("还没有模型连接").closest("[data-empty-state]")).not.toBeNull();
    expect(within(dialog).getByRole("link", { name: "打开模型与凭据" })).toHaveAttribute(
      "href",
      "/?view=settings&section=models",
    );
    expect(within(dialog).queryByRole("button", { name: "选择模型" })).toBeNull();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "模型与思考" })).toBeNull();
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onSelectModel).not.toHaveBeenCalled();
  });
});

describe("ModelControl mobile bottom sheet", () => {
  it("uses the shared full-width bottom sheet and preserves selection/focus across the secondary view", async () => {
    mockMobileViewport(true);
    const user = userEvent.setup();
    const { onSelectThinking } = renderControl();
    const trigger = screen.getByRole("button", { name: "模型与思考：DeepSeek Flash · 中" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "模型与思考" });
    expect(dialog.className).toContain("bottom-0");
    expect(dialog.className).toContain("max-w-[520px]");
    expect(dialog.className).toContain("max-h-[86%]");
    expect(dialog.className).toContain("rounded-t-ds-sheet-mobile");
    expect(dialog.className).toContain("pb-[calc(var(--ds-safe-bottom)+16px)]");
    expect(within(dialog).getByRole("button", { name: "关闭" }).className).toContain("h-11");
    expect(within(dialog).getByRole("button", { name: "关闭" }).className).toContain("w-11");
    expect(within(dialog).getByRole("button", { name: "模型：DeepSeek Flash" })).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "思考强度：中" })).toBeVisible();
    expect(within(dialog).queryByRole("button", { name: "返回" })).toBeNull();
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "模型：DeepSeek Flash" })).toHaveFocus(),
    );

    await user.click(within(dialog).getByRole("button", { name: "模型：DeepSeek Flash" }));
    expect(within(dialog).getByText("DeepSeek Key")).toBeVisible();
    const selectedModel = within(dialog).getByRole("button", { name: "DeepSeek Flash" });
    expect(selectedModel).toHaveAttribute("aria-pressed", "true");
    expect(selectedModel.className).toContain("min-h-[52px]");
    expect(selectedModel.className).toContain("rounded-[14px]");
    expect(selectedModel.className).toContain("bg-ds-selected");
    await waitFor(() => expect(selectedModel).toHaveFocus());

    await user.click(within(dialog).getByRole("button", { name: "返回" }));
    const modelRow = within(dialog).getByRole("button", { name: "模型：DeepSeek Flash" });
    await waitFor(() => expect(modelRow).toHaveFocus());
    await user.click(within(dialog).getByRole("button", { name: "思考强度：中" }));
    expect(within(dialog).getByRole("button", { name: "中" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(within(dialog).getByRole("button", { name: "返回" }));
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "思考强度：中" })).toHaveFocus(),
    );

    await user.click(within(dialog).getByRole("button", { name: "思考强度：中" }));
    await user.click(within(dialog).getByRole("button", { name: "高" }));
    expect(onSelectThinking).toHaveBeenCalledWith("high");
    expect(screen.queryByRole("dialog", { name: "模型与思考" })).toBeNull();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("closes on Escape and returns focus to the trigger without changing selection", async () => {
    mockMobileViewport(true);
    const user = userEvent.setup();
    const { onSelectModel, onSelectThinking } = renderControl();
    const trigger = screen.getByRole("button", { name: "模型与思考：DeepSeek Flash · 中" });
    await user.click(trigger);
    expect(screen.getByRole("dialog", { name: "模型与思考" })).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "模型与思考" })).toBeNull();
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onSelectModel).not.toHaveBeenCalled();
    expect(onSelectThinking).not.toHaveBeenCalled();
  });

  it("keeps unavailable mobile models non-selectable and returns focus", async () => {
    mockMobileViewport(true);
    const user = userEvent.setup();
    const { onSelectModel } = renderControl({ groups: [], model: undefined });
    const trigger = screen.getByRole("button", { name: "模型与思考：选择模型" });
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "模型与思考" });
    await user.click(within(dialog).getByRole("button", { name: "模型：选择模型" }));
    expect(within(dialog).getByText("还没有模型连接")).toBeVisible();
    expect(within(dialog).getByText("还没有模型连接").closest("[data-empty-state]")).not.toBeNull();
    expect(within(dialog).queryByRole("button", { name: "选择模型" })).toBeNull();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "模型与思考" })).toBeNull();
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(onSelectModel).not.toHaveBeenCalled();
  });
});
