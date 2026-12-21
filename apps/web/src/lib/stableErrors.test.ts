import { describe, expect, it } from "vitest";
import {
  ApiError,
  operationError,
  SafeMessageError,
  sessionLoadErrorText,
  stableErrorText,
} from "./api";

describe("stable error mapping", () => {
  it("never exposes raw server messages and maps statuses to stable Chinese copy", () => {
    const marker = "INTERNAL_DIAGNOSTIC_156_SECRET";
    const cases: Array<[unknown, string]> = [
      [new ApiError(401, "UNAUTHENTICATED", marker), "登录状态已失效，请重新登录。"],
      [new ApiError(403, "FORBIDDEN", marker), "当前操作没有权限。"],
      [new ApiError(403, "ORIGIN_INVALID", marker), "访问来源校验失败，请重新登录。"],
      [new ApiError(404, "NOT_FOUND", marker), "请求的内容不存在或已被移除。"],
      [new ApiError(409, "CONFLICT", marker), "状态已变化，请刷新后重试。"],
      [new ApiError(429, "RATE_LIMITED", marker), "操作过于频繁，请稍后重试。"],
      [new ApiError(500, "INTERNAL", marker), "服务暂时不可用，请稍后重试。"],
      [new ApiError(502, "INTERNAL", marker), "服务暂时不可用，请稍后重试。"],
      [new ApiError(0, "INTERNAL", marker), "无法连接到服务器，请检查网络后重试。"],
      [new TypeError(`fetch failed ${marker}`), "无法连接到服务器，请检查网络后重试。"],
      [new DOMException(`timeout ${marker}`, "TimeoutError"), "请求超时，请检查网络后重试。"],
      [new Error(marker), "操作失败，请重试。"],
    ];
    for (const [error, expected] of cases) {
      const text = stableErrorText(error, "操作失败，请重试。");
      expect(text).toBe(expected);
      expect(text).not.toContain(marker);
    }
  });

  it("keeps known business codes and locally authored safe messages", () => {
    expect(new ApiError(409, "RESOURCE_LOCKED", "raw").code).toBe("RESOURCE_LOCKED");
    expect(operationError(new ApiError(409, "RESOURCE_LOCKED", "raw"), "x")).toBe(
      "项目正在写入，请稍后重试。",
    );
    expect(stableErrorText(new SafeMessageError("文件过大"), "x")).toBe("文件过大");
  });

  it("maps session load failures to clear, non-leaking area copy", () => {
    const marker = "INTERNAL_DIAGNOSTIC_156_SECRET";
    expect(sessionLoadErrorText(new ApiError(500, "INTERNAL", marker))).toBe(
      "服务暂时不可用，请稍后重试。",
    );
    expect(sessionLoadErrorText(new ApiError(403, "FORBIDDEN", marker))).toBe(
      "没有权限查看该会话。",
    );
    expect(sessionLoadErrorText(new ApiError(404, "NOT_FOUND", marker))).toBe(
      "会话不存在或已被归档。",
    );
    expect(sessionLoadErrorText(new Error(marker))).toBe("加载会话失败，请重试。");
  });
});
