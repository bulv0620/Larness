import { render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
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

it("does not submit or expose the ticket while hidden and submits it once when shown", async () => {
  const submit = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => undefined);
  vi.mocked(resolvePreview).mockResolvedValue({
    origin: "http://abc123.preview.localhost:3211",
    bootstrapUrl: "http://abc123.preview.localhost:3211/__bootstrap",
    ticket: "ticket-hidden",
    expiresAt: Date.now() + 30_000,
    mode: "embedded",
  });
  const view = render(<BrowserView tab={tab} visible={false} />);
  expect(resolvePreview).not.toHaveBeenCalled();
  expect(submit).not.toHaveBeenCalled();
  expect(view.container.querySelector<HTMLInputElement>('input[name="ticket"]')?.value).toBe("");

  view.rerender(<BrowserView tab={tab} visible />);
  await waitFor(() => expect(resolvePreview).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
  await waitFor(() => {
    expect(screen.getByText("http://abc123.preview.localhost:3211/")).toBeVisible();
  });
  expect(view.container.querySelector<HTMLInputElement>('input[name="ticket"]')?.value).toBe(
    "ticket-hidden",
  );

  view.rerender(<BrowserView tab={tab} visible={false} />);
  expect(view.container.querySelector<HTMLInputElement>('input[name="ticket"]')?.value).toBe("");
  expect(view.container.textContent).not.toContain("ticket-hidden");

  view.rerender(<BrowserView tab={tab} visible />);
  expect(submit).toHaveBeenCalledTimes(1);
  expect(resolvePreview).toHaveBeenCalledTimes(1);
  submit.mockRestore();
});
