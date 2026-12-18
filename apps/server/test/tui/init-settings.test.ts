import { describe, expect, it, vi } from "vitest";
import { runInitWizard } from "../../src/tui/init-flow.js";
import { NavigationCancelled } from "../../src/tui/terminal.js";
import { testConfig } from "../helpers.js";

const result = { origin: "http://localhost:3210", rpId: "localhost", restartRequired: false };
function prompts(advanced = false) {
  return {
    advanced: vi.fn(async () => advanced),
    host: vi.fn(async () => "127.0.0.1"),
    port: vi.fn(async () => "3210"),
    confirm: vi.fn(async (_summary: string) => true),
    notify: vi.fn(),
  };
}

describe("initialization settings", () => {
  it("uses effective defaults without password, proxy, domain or update-channel questions", async () => {
    const ask = prompts();
    const apply = vi.fn(async () => result);
    await runInitWizard(ask, apply, {
      config: testConfig({ server: { host: "127.0.0.1", port: 3210 } }),
    });
    expect(apply).toHaveBeenCalledWith({});
    expect(ask.host).not.toHaveBeenCalled();
    expect(ask.port).not.toHaveBeenCalled();
    const summary = ask.confirm.mock.calls[0]?.[0] ?? "";
    expect(summary).toContain("监听: 127.0.0.1:3210");
    expect(summary).toContain("浏览器访问地址: http://localhost:3210");
    expect(summary).not.toContain("RP ID");
    expect(summary).not.toContain("Passkey");
  });

  it("only persists explicit advanced changes", async () => {
    const ask = prompts(true);
    ask.port.mockResolvedValue("4000");
    const apply = vi.fn(async () => result);
    await runInitWizard(ask, apply, {
      config: testConfig({ server: { host: "127.0.0.1", port: 3210 } }),
    });
    expect(apply).toHaveBeenCalledWith({ port: 4000 });

    const same = prompts(true);
    const sameApply = vi.fn(async () => result);
    await runInitWizard(same, sameApply, {
      config: testConfig({ server: { host: "127.0.0.1", port: 3210 } }),
    });
    expect(sameApply).toHaveBeenCalledWith({});
  });

  it("rejects changing a field controlled by environment without applying", async () => {
    const ask = prompts(true);
    ask.port.mockResolvedValue("4000");
    const apply = vi.fn(async () => result);
    await expect(
      runInitWizard(ask, apply, {
        config: testConfig({ server: { host: "127.0.0.1", port: 3210 } }),
        env: { LARNESS_PORT: "3210" },
        maxAttempts: 1,
      }),
    ).rejects.toThrow(/LARNESS_PORT/);
    expect(apply).not.toHaveBeenCalled();
  });
  it("returns to the previous initialization field on Escape without submitting", async () => {
    const ask = prompts(true);
    ask.host.mockResolvedValueOnce("127.0.0.1").mockResolvedValue("0.0.0.0");
    ask.port.mockRejectedValueOnce(new NavigationCancelled()).mockResolvedValue("3210");
    const apply = vi.fn(async () => result);
    await runInitWizard(ask, apply, {
      config: testConfig({ server: { host: "127.0.0.1", port: 3210 } }),
    });
    expect(ask.host).toHaveBeenCalledTimes(2);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith({ host: "0.0.0.0" });
  });
});
