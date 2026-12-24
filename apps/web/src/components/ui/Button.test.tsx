import { Button } from "@larness/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

describe("Button", () => {
  it("keeps the legacy default appearance unchanged", () => {
    render(<Button>保存</Button>);
    const button = screen.getByRole("button", { name: "保存" });
    expect(button).toHaveAttribute("type", "button");
    expect(button.className).toContain("h-8");
    expect(button.className).toContain("bg-surface");
    expect(button.className).toContain("focus-visible:ring-accent/50");
    expect(button.className).not.toContain("bg-ds-action");
  });

  it("supports V3.2.1 variants, sizes and appearance opt-in", () => {
    const { rerender } = render(
      <Button appearance="v321" variant="primary">
        主操作
      </Button>,
    );
    const primary = screen.getByRole("button", { name: "主操作" });
    expect(primary.className).toContain("bg-ds-action");
    expect(primary.className).toContain("text-ds-action-ink");
    expect(primary.className).toContain("hover:bg-ds-action-hover");
    expect(primary.className).toContain("min-h-8");
    expect(primary.className).toContain("max-[899px]:min-h-11");
    expect(primary.className).toContain("rounded-ds-button");
    expect(primary.className).toContain("ds-focus-ring");
    expect(primary.className).not.toContain("dark:");

    rerender(
      <Button appearance="v321" variant="secondary">
        次操作
      </Button>,
    );
    expect(screen.getByRole("button", { name: "次操作" }).className).toContain("bg-ds-secondary");

    rerender(
      <Button appearance="v321" variant="text">
        文字操作
      </Button>,
    );
    const text = screen.getByRole("button", { name: "文字操作" });
    expect(text.className).toContain("text-ds-brand");
    expect(text.className).toContain("hover:bg-ds-accent-soft");

    rerender(
      <Button appearance="v321" variant="danger">
        删除
      </Button>,
    );
    expect(screen.getByRole("button", { name: "删除" }).className).toContain("bg-ds-danger");

    rerender(
      <Button appearance="v321" variant="primary" size="sm">
        小按钮
      </Button>,
    );
    expect(screen.getByRole("button", { name: "小按钮" }).className).toContain("min-h-8");
    expect(screen.getByRole("button", { name: "小按钮" }).className).toContain(
      "max-[899px]:min-h-11",
    );

    rerender(
      <Button appearance="v321" variant="primary" size="auth-primary">
        使用 Passkey 登录
      </Button>,
    );
    const authPrimary = screen.getByRole("button", { name: "使用 Passkey 登录" });
    expect(authPrimary.className).toContain("min-h-[52px]");
    expect(authPrimary.className).toContain("rounded-ds-auth-primary");
    expect(authPrimary.className).toContain("ds-type-auth-action");
    expect(authPrimary.className).toContain("shadow-ds-auth-primary");

    rerender(
      <Button appearance="v321" variant="text" size="auth-secondary">
        注册 Passkey
      </Button>,
    );
    const authSecondary = screen.getByRole("button", { name: "注册 Passkey" });
    expect(authSecondary.className).toContain("min-h-[46px]");
    expect(authSecondary.className).toContain("rounded-ds-auth-secondary");
    expect(authSecondary.className).toContain("ds-type-auth-secondary");
  });

  it("prevents duplicate activation while loading and keeps the accessible state", async () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <Button appearance="v321" variant="primary" onClick={onClick}>
        保存
      </Button>,
    );
    const button = screen.getByRole("button", { name: "保存" });
    const idleClasses = [...button.classList].sort();

    rerender(
      <Button
        appearance="v321"
        variant="primary"
        loading
        loadingLabel="正在保存…"
        onClick={onClick}
      >
        保存
      </Button>,
    );
    const loading = screen.getByRole("button", { name: "正在保存…" });
    expect(loading).toBeDisabled();
    expect(loading).toHaveAttribute("aria-busy", "true");
    expect(loading.className).toContain("min-h-8");
    expect(loading.className).toContain("max-[899px]:min-h-11");
    expect(loading.className).toContain("rounded-ds-button");
    expect([...loading.classList].sort().filter((name) => name.includes("min-h"))).toEqual(
      idleClasses.filter((name) => name.includes("min-h")),
    );
    await userEvent.setup().click(loading);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("activates with keyboard and does not activate when disabled", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <Button appearance="v321" variant="primary" onClick={onClick}>
        确认
      </Button>,
    );
    const button = screen.getByRole("button", { name: "确认" });
    button.focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(onClick).toHaveBeenCalledTimes(2);

    rerender(
      <Button appearance="v321" variant="primary" disabled onClick={onClick}>
        确认
      </Button>,
    );
    await user.click(screen.getByRole("button", { name: "确认" }));
    expect(onClick).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "确认" }).className).toContain(
      "disabled:bg-ds-secondary",
    );
    expect(screen.getByRole("button", { name: "确认" }).className).toContain(
      "disabled:text-ds-disabled",
    );
  });
});
