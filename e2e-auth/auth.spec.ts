import { expect, test } from "@playwright/test";
import { addVirtualAuthenticator, e2eIpc } from "./support";

test.setTimeout(90_000);

interface DeviceList {
  devices: Array<{
    id: string;
    label: string;
    credentials: Array<{ id: string; rpId: string | null; activeSessionCount: number }>;
  }>;
}

test("shows explicit registration on an empty RP, logs in, and revokes the last passkey", async ({
  page,
  request,
}) => {
  await expect
    .poll(
      async () => {
        const response = await request.get("/api/bootstrap");
        const body = (await response.json()) as { initialized?: boolean };
        return body.initialized;
      },
      { timeout: 30_000 },
    )
    .toBe(true);

  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  const authenticatorId = await addVirtualAuthenticator(page);

  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  const registerMain = page.getByRole("button", { name: "注册 Passkey", exact: true });
  await expect(registerMain).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("[data-request-id]")).toHaveCount(0);

  // Refresh before interacting must not create a pairing request.
  await page.reload();
  await expect(registerMain).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("[data-request-id]")).toHaveCount(0);

  await registerMain.click();
  const waiting = page.locator("[data-request-id][data-stage='waiting']");
  await expect(waiting).toBeVisible({ timeout: 10_000 });
  const requestId = await waiting.getAttribute("data-request-id");
  expect(requestId).toBeTruthy();
  const approved = e2eIpc<{ code: string }>("approve", requestId ?? "");
  expect(approved.code).toBeTruthy();

  await page.getByLabel("配对码").fill(approved.code);
  await page.getByRole("button", { name: "兑换配对码" }).click();
  const createPasskey = page.getByRole("button", { name: "创建 Passkey", exact: true });
  await expect(createPasskey).toBeEnabled({ timeout: 10_000 });
  await expect(page.getByTestId("workspace-home")).toHaveCount(0);
  await createPasskey.click();

  await expect(page.getByTestId("workspace-home")).toBeVisible({ timeout: 15_000 });

  await page.getByTestId("logout-button").click();
  const loginButton = page.getByRole("button", { name: "使用 Passkey 登录", exact: true });
  await expect(loginButton).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("[data-request-id]")).toHaveCount(0);

  await loginButton.click();
  await expect(page.getByTestId("workspace-home")).toBeVisible({ timeout: 15_000 });

  const session = await page.request.get("/api/auth/session");
  expect(session.ok()).toBe(true);
  const { deviceId } = (await session.json()) as { deviceId: string };
  const listed = e2eIpc<DeviceList>("devices");
  const device = listed.devices.find((item) => item.id === deviceId);
  expect(device).toBeTruthy();
  expect(device?.credentials).toHaveLength(1);
  expect(device?.credentials[0]?.rpId).toBe("localhost");
  const credentialId = device?.credentials[0]?.id;
  expect(credentialId).toBeTruthy();

  const revoked = e2eIpc<{ ok: boolean; revokedCredentials: number }>(
    "revoke",
    deviceId,
    credentialId ?? "",
  );
  expect(revoked).toMatchObject({ ok: true, revokedCredentials: 1 });

  await expect(page.getByTestId("workspace-home")).toHaveCount(0, { timeout: 10_000 });
  await expect(registerMain).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("[data-request-id]")).toHaveCount(0);

  const storageKeys = await page.evaluate(() => Object.keys(localStorage));
  expect(storageKeys.join(",")).not.toContain("larness_session");
  expect(pageErrors).toEqual([]);
  expect(authenticatorId).toBeTruthy();
});
