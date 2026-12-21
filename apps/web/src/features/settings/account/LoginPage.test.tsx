import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import type { SessionData } from "@/lib/api";
import { LoginPage } from "./LoginPage";

const logoutMock = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock("@/features/auth/useAuth", () => ({
  useLogout: () => logoutMock,
}));

vi.mock("@/lib/useServerHost", () => ({
  useServerHost: () => ({ hostname: "studio.local", platform: "macos", arch: "arm64" }),
}));

const session: SessionData = {
  clientSessionId: "bs_secret_identifier",
  deviceId: "dev_secret_identifier",
  kind: "passkey",
  createdAt: 1_700_000_000_000,
  expiresAt: 1_700_003_600_000,
  csrfToken: "csrf-secret-token",
  capabilities: ["workspace.read", "workspace.write"],
  passkey: { backupEligible: true, backupState: true },
};

function renderPage(value: SessionData | null | undefined) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  client.setQueryData(["session"], value);
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/?view=settings&section=login"]}>
        <LoginPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, client };
}

beforeEach(() => {
  logoutMock.mockClear();
});

it("shows real current login facts without exposing tokens or session identifiers", async () => {
  const { container } = renderPage(session);
  expect(screen.getByRole("heading", { level: 1, name: "当前登录" })).toBeInTheDocument();
  expect(screen.getByText(window.location.host)).toHaveClass("font-mono");
  expect(screen.getByText("Passkey")).toBeInTheDocument();
  expect(screen.getByText("studio")).toBeInTheDocument();
  expect(screen.getByText("已备份")).toBeInTheDocument();
  expect(screen.getByText("其他设备的批准与撤销需在本机 TUI 完成。")).toBeInTheDocument();
  const text = container.textContent ?? "";
  expect(text).not.toContain("csrf-secret-token");
  expect(text).not.toContain("bs_secret_identifier");
  expect(text).not.toContain("dev_secret_identifier");
  expect(container.querySelector("[data-theme]")).toBeNull();
});

it("shows neutral placeholders while session details are unavailable", () => {
  renderPage(undefined);
  expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(4);
  expect(screen.queryByText("Passkey")).toBeNull();
});

it("confirms logout and keeps cleanup in the real useLogout flow", async () => {
  renderPage({ ...session, passkey: { backupEligible: false, backupState: false } });
  expect(screen.getByText("不可备份")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "退出登录" }));
  expect(await screen.findByRole("alertdialog", { name: "退出登录？" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "取消" }));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(logoutMock).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "退出登录" }));
  const confirm = await screen.findByRole("alertdialog", { name: "退出登录？" });
  fireEvent.click(withinButton(confirm, "退出登录"));
  await waitFor(() => expect(logoutMock).toHaveBeenCalledTimes(1));
});

function withinButton(root: HTMLElement, name: string): HTMLButtonElement {
  const button = Array.from(root.querySelectorAll("button")).find(
    (candidate) => candidate.textContent?.trim() === name,
  );
  if (button === undefined) throw new Error(`missing button ${name}`);
  return button;
}
