import { describe, expect, it } from "vitest";
import {
  AccessConfirmationSchema,
  DeviceRevokeParamsSchema,
  errorResponse,
  InitApplyParamsSchema,
  IpcError,
  type IpcResponse,
  PROTOCOL_VERSION,
  SessionRevokeParamsSchema,
  ShutdownParamsSchema,
} from "../../src/ipc/protocol.js";

describe("IPC protocol", () => {
  it("keeps the unpublished development protocol at version 1", () => {
    expect(PROTOCOL_VERSION).toBe(1);
  });
  it("validates init.apply params", () => {
    expect(
      InitApplyParamsSchema.safeParse({
        adminPassword: "short",
        host: "127.0.0.1",
        port: 3210,
      }).success,
    ).toBe(false);

    expect(
      InitApplyParamsSchema.safeParse({
        host: "127.0.0.1",
        port: 3210,
        channel: "stable",
      }).success,
    ).toBe(true);

    expect(
      InitApplyParamsSchema.safeParse({
        host: "127.0.0.1",
        port: 3210,
        extra: true,
      }).success,
    ).toBe(false);
  });

  it("accepts default initialization without a password and rejects removed publicUrl and password parameters", () => {
    expect(InitApplyParamsSchema.safeParse({}).success).toBe(true);
    expect(
      InitApplyParamsSchema.safeParse({ adminPassword: "correct horse battery" }).success,
    ).toBe(false);
    expect(InitApplyParamsSchema.safeParse({ port: 70000 }).success).toBe(false);
    expect(
      InitApplyParamsSchema.safeParse({ publicUrl: "https://larness.example.com" }).success,
    ).toBe(false);
    expect(InitApplyParamsSchema.safeParse({ publicUrl: null }).success).toBe(false);
  });

  it("validates access confirmation objects on pairing approval", () => {
    expect(
      AccessConfirmationSchema.safeParse({
        origin: "https://agent.example.test",
        accessKind: "https-candidate",
        bindingRevision: 0,
      }).success,
    ).toBe(true);
    expect(
      AccessConfirmationSchema.safeParse({
        origin: "https://agent.example.test",
        accessKind: "https-candidate",
        bindingRevision: 1,
      }).success,
    ).toBe(true);
    expect(
      AccessConfirmationSchema.safeParse({
        origin: "https://agent.example.test",
        accessKind: "lan-http",
        bindingRevision: -1,
      }).success,
    ).toBe(false);
    expect(
      AccessConfirmationSchema.safeParse({
        origin: "https://agent.example.test/path",
        accessKind: "https-candidate",
        bindingRevision: 0,
      }).success,
    ).toBe(false);
    expect(
      AccessConfirmationSchema.safeParse({
        origin: "https://agent.example.test",
        accessKind: "unknown",
        bindingRevision: 0,
      }).success,
    ).toBe(false);
    expect(
      AccessConfirmationSchema.safeParse({
        origin: "https://agent.example.test",
        accessKind: "https-candidate",
        bindingRevision: 0,
        extra: true,
      }).success,
    ).toBe(false);
  });

  it("accepts an optional shutdown source", () => {
    expect(ShutdownParamsSchema.safeParse({ confirm: true }).success).toBe(true);
    expect(ShutdownParamsSchema.safeParse({ confirm: true, source: "cli" }).success).toBe(true);
    expect(ShutdownParamsSchema.safeParse({ confirm: true, source: "tui" }).success).toBe(true);
    expect(ShutdownParamsSchema.safeParse({ confirm: true, source: "api" }).success).toBe(false);
    expect(ShutdownParamsSchema.safeParse({ confirm: false }).success).toBe(false);
    expect(ShutdownParamsSchema.safeParse({ confirm: true, extra: 1 }).success).toBe(false);
  });

  it("requires a target credential record on device revocation and only a session id on session revocation", () => {
    expect(
      DeviceRevokeParamsSchema.safeParse({ deviceId: "dev_1", credentialId: "cred_1" }).success,
    ).toBe(true);
    expect(DeviceRevokeParamsSchema.safeParse({ deviceId: "dev_1" }).success).toBe(false);
    expect(DeviceRevokeParamsSchema.safeParse({ credentialId: "cred_1" }).success).toBe(false);
    expect(
      DeviceRevokeParamsSchema.safeParse({
        deviceId: "dev_1",
        credentialId: "cred_1",
        rawCredentialId: "secret",
      }).success,
    ).toBe(false);
    expect(
      DeviceRevokeParamsSchema.safeParse({ deviceId: "", credentialId: "cred_1" }).success,
    ).toBe(false);

    expect(SessionRevokeParamsSchema.safeParse({ sessionId: "bs_1" }).success).toBe(true);
    expect(SessionRevokeParamsSchema.safeParse({ sessionId: "" }).success).toBe(false);
    expect(
      SessionRevokeParamsSchema.safeParse({ sessionId: "bs_1", deviceId: "dev_1" }).success,
    ).toBe(false);
    expect(
      SessionRevokeParamsSchema.safeParse({ sessionId: "bs_1", credentialId: "cred_1" }).success,
    ).toBe(false);
  });

  it("maps IpcError and unexpected errors into stable responses", () => {
    expect(errorResponse("1", new IpcError("FORBIDDEN", "no"))).toEqual({
      id: "1",
      ok: false,
      error: { code: "FORBIDDEN", message: "no" },
    });

    const internal = errorResponse("2", new Error("secret detail")) as IpcResponse;
    expect(internal).toEqual({
      id: "2",
      ok: false,
      error: { code: "INTERNAL", message: "Internal IPC error" },
    });
  });
});
