import { describe, expect, it } from "vitest";
import {
  type SendTargetContext,
  sendTargetIssue,
  workspaceTrustFromQueryState,
  workspaceTrustFromSnapshot,
} from "./sendTarget";

const readyWorkspace = { status: "ready" as const, projectIds: ["prj_a"] };

function context(overrides: Partial<SendTargetContext> = {}): SendTargetContext {
  return {
    mock: false,
    sessionId: "ses_a",
    timelineSessionId: "ses_a",
    timelineLoading: false,
    timelineLoadError: null,
    projectId: "prj_a",
    workspace: readyWorkspace,
    ...overrides,
  };
}

describe("send target readiness", () => {
  it("accepts only a current, loaded session inside a trusted project", () => {
    expect(sendTargetIssue(context())).toBeNull();
    expect(sendTargetIssue(context({ projectId: null }))).toBeNull();
    expect(
      sendTargetIssue(context({ mock: true, workspace: { status: "error", projectIds: [] } })),
    ).toBeNull();
    expect(sendTargetIssue(context({ mock: true, sessionId: "" }))).toBe("当前没有可用会话。");
  });

  it("reports workspace loading or failure before other target checks", () => {
    expect(
      sendTargetIssue(context({ workspace: { status: "loading", projectIds: [] } })),
    ).toContain("正在加载工作区");
    expect(sendTargetIssue(context({ workspace: { status: "error", projectIds: [] } }))).toContain(
      "工作区加载失败",
    );
  });

  it("reports a missing selected project and prevents cross-project sends", () => {
    expect(
      sendTargetIssue(context({ workspace: { status: "ready", projectIds: ["prj_b"] } })),
    ).toContain("目标项目不可用");
    expect(
      sendTargetIssue(
        context({
          workspace: { status: "ready", projectIds: ["prj_b"] },
          projectId: "prj_b",
        }),
      ),
    ).toBeNull();
  });

  it("blocks before the current timeline finished loading or after a load failure", () => {
    expect(sendTargetIssue(context({ timelineSessionId: "ses_old" }))).toContain("会话正在加载");
    expect(sendTargetIssue(context({ timelineLoading: true }))).toContain("会话正在加载");
    expect(sendTargetIssue(context({ timelineLoadError: "服务暂时不可用" }))).toContain(
      "会话加载失败",
    );
  });

  it("keeps confirmed cached snapshot data trusted during a background refresh error", () => {
    expect(
      workspaceTrustFromSnapshot({ status: "ready", data: { projects: [{ id: "prj_a" }] } }),
    ).toEqual({ status: "ready", projectIds: ["prj_a"] });
    expect(
      workspaceTrustFromQueryState({
        status: "error",
        data: { projects: [{ id: "prj_a" }] },
      }),
    ).toEqual({ status: "ready", projectIds: ["prj_a"] });
    expect(workspaceTrustFromQueryState({ status: "error" })).toEqual({
      status: "error",
      projectIds: [],
    });
    expect(workspaceTrustFromQueryState({ status: "pending" })).toEqual({
      status: "loading",
      projectIds: [],
    });
    expect(workspaceTrustFromQueryState(undefined)).toEqual({
      status: "loading",
      projectIds: [],
    });
  });
});
