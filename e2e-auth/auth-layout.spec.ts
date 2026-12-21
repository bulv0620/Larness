import { expect, type Page, test } from "@playwright/test";
import { addVirtualAuthenticator, e2eIpc } from "./support";

test.setTimeout(120_000);

interface DeviceList {
  devices: Array<{
    id: string;
    credentials: Array<{ id: string; rpId: string | null }>;
  }>;
}

function revokeAllCredentials(): void {
  const listed = e2eIpc<DeviceList>("devices");
  for (const device of listed.devices) {
    for (const credential of device.credentials) {
      e2eIpc("revoke", device.id, credential.id);
    }
  }
}

function expectNear(actual: number | null | undefined, expected: number, tolerance = 1): void {
  expect(actual).not.toBeNull();
  expect(actual).not.toBeUndefined();
  expect(Math.abs((actual as number) - expected)).toBeLessThanOrEqual(tolerance);
}

async function measureShell(page: Page) {
  return page.evaluate(() => {
    const rect = (el: Element | null) => {
      if (!el) return null;
      const box = el.getBoundingClientRect();
      return {
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
        right: box.right,
        bottom: box.bottom,
      };
    };
    const styles = (el: Element | null, props: string[]) => {
      if (!el) return null;
      const computed = getComputedStyle(el);
      return Object.fromEntries(props.map((prop) => [prop, computed[prop]]));
    };
    const main = document.querySelector("main");
    const block = document.querySelector("[data-auth-block]");
    const logo = document.querySelector("[data-auth-logo]");
    const title = block?.querySelector("h1") ?? null;
    const buttons = Array.from(block?.querySelectorAll("button") ?? []).map((button) => ({
      text: button.textContent?.trim() ?? "",
      disabled: button.disabled,
      ariaBusy: button.getAttribute("aria-busy"),
      className: button.className,
      rect: rect(button),
      style: styles(button, [
        "height",
        "borderRadius",
        "backgroundColor",
        "fontSize",
        "lineHeight",
        "fontWeight",
      ]),
    }));
    const register = buttons.find((button) => button.text === "注册 Passkey") ?? null;
    const login = buttons.find((button) => button.text === "使用 Passkey 登录") ?? null;
    return {
      theme: document.documentElement.dataset.theme,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      document: {
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      },
      main: styles(main, ["backgroundColor", "minHeight"]),
      block: {
        rect: rect(block),
        style: styles(block, ["maxWidth", "transform"]),
      },
      logo: {
        rect: rect(logo),
        style: styles(logo, ["borderRadius", "backgroundColor", "boxShadow"]),
      },
      title: {
        text: title?.textContent ?? null,
        rect: rect(title),
        style: styles(title, [
          "fontSize",
          "lineHeight",
          "fontWeight",
          "marginTop",
          "letterSpacing",
        ]),
      },
      buttons,
      register,
      login,
      help: {
        rect: rect(
          block?.querySelector(
            'button[aria-controls="login-help"], button[aria-controls="register-help"]',
          ) ?? null,
        ),
        expanded:
          block
            ?.querySelector(
              'button[aria-controls="login-help"], button[aria-controls="register-help"]',
            )
            ?.getAttribute("aria-expanded") ?? null,
      },
    };
  });
}

async function activeFocusRing(page: Page) {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!(element instanceof HTMLElement)) return null;
    const style = getComputedStyle(element);
    return {
      text: element.textContent?.trim() ?? "",
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      outlineColor: style.outlineColor,
      outlineOffset: style.outlineOffset,
    };
  });
}

test("real Server auth layout: R1/R5/R6/L1 geometry, focus, theme, overflow, field error and secret scan", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  let pairingCode = "";
  let pollToken = "";
  try {
    // Start from an empty RP and restore that state in finally.
    revokeAllCredentials();
    await addVirtualAuthenticator(page);
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/");
    const register = page.getByRole("button", { name: "注册 Passkey", exact: true });
    await expect(register).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { level: 1, name: "注册 Passkey" })).toBeVisible();
    await expect(page.locator("[data-request-id]")).toHaveCount(0);

    const r1 = await measureShell(page);
    expect(r1.theme).toBe("light");
    expect(r1.main?.backgroundColor).toBe("rgb(245, 246, 248)");
    expectNear(r1.block.rect?.width, 342, 1);
    expectNear(r1.block.rect ? r1.block.rect.x + r1.block.rect.width / 2 : null, 195, 1);
    expectNear(r1.logo.rect?.width, 64, 0.5);
    expectNear(r1.logo.rect?.height, 64, 0.5);
    expect(r1.logo.style?.borderRadius).toBe("19px");
    expect(r1.logo.style?.boxShadow).not.toBe("none");
    expect(r1.title.text).toBe("注册 Passkey");
    expect(r1.title.style?.fontSize).toBe("28px");
    expect(r1.title.style?.lineHeight).toBe("36px");
    expect(r1.title.style?.fontWeight).toBe("600");
    expect(r1.title.style?.marginTop).toBe("22px");
    expectNear(r1.register?.rect?.height, 52, 0.5);
    expect(r1.register?.style?.borderRadius).toBe("15px");
    expect(r1.register?.style?.fontSize).toBe("16px");
    expectNear(r1.help.rect?.height, 44, 0.5);
    expect(r1.document.scrollWidth).toBeLessThanOrEqual(r1.document.clientWidth + 1);

    // R1 keyboard focus path with visible 2px brand ring.
    await page.keyboard.press("Tab");
    expect(await activeFocusRing(page)).toMatchObject({
      text: "注册 Passkey",
      outlineStyle: "solid",
      outlineWidth: "2px",
      outlineColor: "rgb(71, 105, 178)",
      outlineOffset: "2px",
    });
    await page.keyboard.press("Tab");
    expect(await activeFocusRing(page)).toMatchObject({
      text: "如何注册？",
      outlineStyle: "solid",
      outlineWidth: "2px",
      outlineColor: "rgb(71, 105, 178)",
      outlineOffset: "2px",
    });

    // Explicit dark and system-dark themes.
    await page.evaluate(() => localStorage.setItem("larness.theme", "dark"));
    await page.reload();
    await expect(register).toBeVisible({ timeout: 20_000 });
    const dark = await measureShell(page);
    expect(dark.theme).toBe("dark");
    expect(dark.main?.backgroundColor).toBe("rgb(16, 17, 20)");
    expect(dark.document.scrollWidth).toBeLessThanOrEqual(dark.document.clientWidth + 1);

    await page.evaluate(() => localStorage.setItem("larness.theme", "system"));
    await page.emulateMedia({ colorScheme: "dark" });
    await page.reload();
    await expect(register).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.evaluate(() => localStorage.setItem("larness.theme", "light"));
    await page.emulateMedia({ colorScheme: "light" });
    await page.reload();
    await expect(register).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    // R3/R4: explicit registration request, waiting short code and storage token containment.
    await page.getByRole("button", { name: "注册 Passkey", exact: true }).click();
    const waiting = page.locator("[data-request-id][data-stage='waiting']");
    await expect(waiting).toBeVisible({ timeout: 10_000 });
    const requestId = (await waiting.getAttribute("data-request-id")) ?? "";
    expect(requestId).toBeTruthy();
    pollToken = await page.evaluate((key) => {
      const raw = sessionStorage.getItem(key);
      return raw ? ((JSON.parse(raw) as { pollToken?: string }).pollToken ?? "") : "";
    }, "larness.pairing.request");
    expect(pollToken).toBeTruthy();
    expect(await page.evaluate(() => document.body.textContent ?? "")).not.toContain(pollToken);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
      ),
    ).toBe(true);

    const approved = e2eIpc<{ code: string }>("approve", requestId);
    pairingCode = approved.code;
    const codeInput = page.getByLabel("配对码");
    await expect(codeInput).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("heading", { level: 1, name: "输入配对码" })).toBeVisible();
    const codeGeometry = await page.evaluate(() => {
      const input = document.querySelector("#pair-code");
      if (!(input instanceof HTMLElement)) return null;
      const computed = getComputedStyle(input);
      const box = input.getBoundingClientRect();
      return {
        height: box.height,
        radius: computed.borderRadius,
        fontFamily: computed.fontFamily,
        fontSize: computed.fontSize,
        lineHeight: computed.lineHeight,
      };
    });
    expect(codeGeometry).not.toBeNull();
    expectNear(codeGeometry?.height, 52, 0.5);
    expect(codeGeometry?.radius).toBe("12px");
    expect(codeGeometry?.fontSize).toBe("20px");
    expect(codeGeometry?.lineHeight).toBe("28px");

    // R6: real CODE_INVALID becomes an inline FieldError, not a Toast.
    await codeInput.fill("WRONG-CODE");
    await page.getByRole("button", { name: "兑换配对码" }).click();
    const fieldError = page.getByText(/配对码不正确/);
    await expect(fieldError).toBeVisible({ timeout: 10_000 });
    await expect(codeInput).toHaveValue("WRONG-CODE");
    await expect(codeInput).toHaveAttribute("aria-invalid", "true");
    const describedBy = await codeInput.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    await expect(page.locator(`#${describedBy}`)).toContainText("配对码不正确");
    await expect(codeInput).toBeFocused();
    expect(
      await page.evaluate(() => {
        const layer = document.querySelector("[data-larness-toast-layer]");
        return layer?.textContent ?? "";
      }),
    ).not.toContain("配对码不正确");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
      ),
    ).toBe(true);

    // Complete real enrollment and log out to L1.
    await codeInput.fill(approved.code);
    await expect(page.locator("#pair-code")).not.toHaveAttribute("aria-invalid", "true");
    await page.getByRole("button", { name: "兑换配对码" }).click();
    const createPasskey = page.getByRole("button", { name: "创建 Passkey", exact: true });
    await expect(createPasskey).toBeEnabled({ timeout: 15_000 });
    await createPasskey.click();
    await expect(page.getByTestId("workspace-home")).toBeVisible({ timeout: 15_000 });
    // Logout lives in the desktop sidebar; widen before using it, then verify mobile L1 again.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("logout-button").click();

    const login = page.getByRole("button", { name: "使用 Passkey 登录", exact: true });
    await expect(login).toBeVisible({ timeout: 10_000 });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator("[data-request-id]")).toHaveCount(0);
    const l1 = await measureShell(page);
    expect(l1.theme).toBe("light");
    expect(l1.title.text).toBe("欢迎使用 Larness");
    expectNear(l1.block.rect?.width, 342, 1);
    expectNear(l1.login?.rect?.height, 52, 0.5);
    expectNear(l1.register?.rect?.height, 46, 0.5);
    expect(l1.register?.style?.borderRadius).toBe("13px");
    expect(l1.document.scrollWidth).toBeLessThanOrEqual(l1.document.clientWidth + 1);

    // L1 keyboard order login -> register -> help with visible rings.
    await page.keyboard.press("Tab");
    expect(await activeFocusRing(page)).toMatchObject({
      text: "使用 Passkey 登录",
      outlineStyle: "solid",
      outlineWidth: "2px",
      outlineColor: "rgb(71, 105, 178)",
      outlineOffset: "2px",
    });
    await page.keyboard.press("Tab");
    expect((await activeFocusRing(page))?.text).toBe("注册 Passkey");
    await page.keyboard.press("Tab");
    expect((await activeFocusRing(page))?.text).toBe("无法登录？");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "无法登录？" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(page.locator("#login-help")).toContainText("Passkey");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "无法登录？" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    // Desktop and 320 narrow checks: no overflow and centered block.
    await page.setViewportSize({ width: 1440, height: 900 });
    const l1Desktop = await measureShell(page);
    expectNear(l1Desktop.block.rect?.width, 360, 1);
    expectNear(
      l1Desktop.block.rect ? l1Desktop.block.rect.x + l1Desktop.block.rect.width / 2 : null,
      720,
      1,
    );
    expect(l1Desktop.document.scrollWidth).toBeLessThanOrEqual(l1Desktop.document.clientWidth + 1);

    await page.setViewportSize({ width: 320, height: 568 });
    const l1Narrow = await measureShell(page);
    expectNear(l1Narrow.block.rect?.width, 272, 1);
    expect(l1Narrow.document.scrollWidth).toBeLessThanOrEqual(l1Narrow.document.clientWidth + 1);
    await expect(page.getByRole("button", { name: "使用 Passkey 登录" })).toBeVisible();

    // Secret scan: no pairing code / poll token / session marker in DOM or storage after flow.
    const secrets = await page.evaluate(
      ({ code, token }) => {
        const html = document.documentElement.outerHTML;
        const localStorageText = JSON.stringify({ ...localStorage });
        const sessionStorageText = JSON.stringify({ ...sessionStorage });
        return {
          htmlHasCode: code.length > 0 && html.includes(code),
          htmlHasToken: token.length > 0 && html.includes(token),
          localStorageHasCode: code.length > 0 && localStorageText.includes(code),
          localStorageHasToken: token.length > 0 && localStorageText.includes(token),
          sessionStorageHasToken: token.length > 0 && sessionStorageText.includes(token),
          urlHasCode: code.length > 0 && location.href.includes(code),
          urlHasToken: token.length > 0 && location.href.includes(token),
          cookieHasCode: code.length > 0 && document.cookie.includes(code),
          cookieHasToken: token.length > 0 && document.cookie.includes(token),
          pairingStorage: sessionStorage.getItem("larness.pairing.request"),
          storageKeys: Object.keys(localStorage),
        };
      },
      { code: pairingCode, token: pollToken },
    );
    expect(secrets).toMatchObject({
      htmlHasCode: false,
      htmlHasToken: false,
      localStorageHasCode: false,
      localStorageHasToken: false,
      sessionStorageHasToken: false,
      urlHasCode: false,
      urlHasToken: false,
      cookieHasCode: false,
      cookieHasToken: false,
      pairingStorage: null,
    });
    expect(secrets.storageKeys.join(",")).not.toContain("larness_session");
    expect(pageErrors).toEqual([]);
  } finally {
    try {
      revokeAllCredentials();
    } catch {
      // Best-effort cleanup; test assertions above retain the primary failure.
    }
  }
});
