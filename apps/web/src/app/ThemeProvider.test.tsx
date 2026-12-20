import { Dialog, DialogContent, DialogTitle, Toast } from "@larness/ui";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { resolveTheme, ThemeProvider } from "./ThemeProvider";

function mockPrefersDark(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: query === "(prefers-color-scheme: dark)" && matches,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.style.colorScheme = "";
});

describe("resolveTheme", () => {
  it("resolves explicit themes", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("follows the system preference", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
});

describe("ThemeProvider", () => {
  it("writes only html[data-theme] and color-scheme for explicit and system themes", async () => {
    localStorage.setItem("larness.theme", "dark");
    mockPrefersDark(false);
    const view = render(
      <ThemeProvider>
        <span>content</span>
      </ThemeProvider>,
    );
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(localStorage.getItem("larness.theme")).toBe("dark");
    expect(localStorage.length).toBe(1);
    view.unmount();

    localStorage.setItem("larness.theme", "system");
    mockPrefersDark(true);
    const systemView = render(
      <ThemeProvider>
        <span>content</span>
      </ThemeProvider>,
    );
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(localStorage.getItem("larness.theme")).toBe("system");
    systemView.unmount();
  });

  it("keeps Radix portals and body-level Toast descendants of the themed root", async () => {
    localStorage.setItem("larness.theme", "light");
    mockPrefersDark(false);
    render(
      <ThemeProvider>
        <Dialog open>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>主题继承</DialogTitle>
            <Toast message="已保存" />
          </DialogContent>
        </Dialog>
      </ThemeProvider>,
    );
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("light"));
    const dialog = screen.getByRole("dialog");
    expect(dialog.closest("html")).toBe(document.documentElement);
    const toast = screen.getByRole("status");
    expect(toast.closest("[data-larness-toast-host]")).not.toBeNull();
    expect(toast.closest("html")).toBe(document.documentElement);
  });
});
