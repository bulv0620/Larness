import type { TimelineItem } from "@larness/shared";
import { describe, expect, it } from "vitest";
import {
  conversationDurationLabel,
  conversationStatus,
  formatTurnDuration,
} from "./conversationStatus";

const user = (outcome?: "completed" | "failed" | "cancelled" | "interrupted"): TimelineItem => ({
  id: "u",
  kind: "message",
  role: "user",
  text: "任务",
  createdAt: 1,
  turnOutcome: outcome,
  durationMs: 74_000,
});

describe("conversationStatus", () => {
  it("prioritizes real pending interactions over an idle turn phase", () => {
    expect(
      conversationStatus(
        [
          {
            id: "q",
            kind: "question",
            status: "pending",
            questions: [{ index: 0, header: "选择", question: "继续？" }],
            createdAt: 1,
            expiresAt: Date.now() + 10_000,
          },
        ],
        "idle",
        "connected",
      ),
    ).toEqual({ text: "等待回答", tone: "warn" });
    expect(
      conversationStatus(
        [
          {
            id: "a",
            kind: "approval",
            status: "pending",
            summary: "pnpm check",
            createdAt: 1,
          },
        ],
        "idle",
        "connected",
      ),
    ).toEqual({ text: "等待批准", tone: "warn" });
  });

  it("maps turn phases, outcomes and connection state without inventing success", () => {
    expect(conversationStatus([], "running", "connected")).toEqual({
      text: "运行中",
      tone: "live",
    });
    expect(conversationStatus([], "cancelling", "connected")).toEqual({
      text: "正在停止",
      tone: "warn",
    });
    expect(conversationStatus([], "idle", "reconnecting")).toEqual({
      text: "正在同步",
      tone: "warn",
    });
    expect(conversationStatus([user("failed")], "idle", "connected")).toEqual({
      text: "执行失败",
      tone: "danger",
    });
    expect(conversationStatus([user("cancelled")], "idle", "connected")).toEqual({
      text: "已停止",
      tone: "idle",
    });
    expect(conversationStatus([user("completed")], "idle", "connected")).toEqual({
      text: "已完成",
      tone: "ok",
    });
    expect(conversationStatus([], "idle", "connected")).toEqual({ text: "空闲", tone: "idle" });
  });

  it("formats real turn durations compactly", () => {
    expect(formatTurnDuration(undefined)).toBeNull();
    expect(formatTurnDuration(500)).toBeNull();
    expect(formatTurnDuration(45_000)).toBe("45 秒");
    expect(formatTurnDuration(74_000)).toBe("1 分 14 秒");
    expect(formatTurnDuration(120_000)).toBe("2 分");
    expect(conversationDurationLabel([user("completed")])).toBe("1 分 14 秒");
  });
});
