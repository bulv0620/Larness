import { describe, expect, it } from "vitest";
import {
  AUTOMATION_ROOT_URL,
  buildAutomationUrl,
  buildOpsUrl,
  buildSettingsUrl,
  isConnectionRef,
  isEntityId,
  OPS_ROOT_URL,
  parseAppRoute,
  routeParentFallback,
  routeParentLabel,
  SETTINGS_ROOT_URL,
  settingsParentFallback,
} from "./appRoute";

describe("parseAppRoute whitelist", () => {
  it("parses workspace and settings roots", () => {
    expect(parseAppRoute("")).toMatchObject({
      route: { view: "workspace" },
      canonicalUrl: "/",
      needsNormalize: false,
    });
    expect(parseAppRoute("?view=workspace")).toMatchObject({
      route: { view: "workspace" },
      canonicalUrl: "/",
      needsNormalize: true,
    });
    expect(parseAppRoute("?view=settings")).toMatchObject({
      route: {
        view: "settings",
        section: null,
        connection: null,
        scope: null,
        project: null,
        memory: null,
      },
      canonicalUrl: SETTINGS_ROOT_URL,
      needsNormalize: false,
    });
  });

  it("accepts all allowed settings sections and drops section extras", () => {
    for (const section of [
      "appearance",
      "models",
      "web-search",
      "memory",
      "login",
      "about",
    ] as const) {
      expect(parseAppRoute(`?view=settings&section=${section}`)).toMatchObject({
        route: { view: "settings", section },
        canonicalUrl: `/?view=settings&section=${section}`,
        needsNormalize: false,
      });
    }
    expect(
      parseAppRoute("?view=settings&section=web-search&connection=cred_1&memory=new&raw=1"),
    ).toMatchObject({
      route: {
        view: "settings",
        section: "web-search",
        connection: null,
        memory: null,
      },
      canonicalUrl: "/?view=settings&section=web-search",
      needsNormalize: true,
    });
  });

  it("parses model connection references and rejects unsafe values", () => {
    expect(parseAppRoute("?view=settings&section=models&connection=conn_A-1.2:3")).toMatchObject({
      route: { section: "models", connection: "conn_A-1.2:3" },
      canonicalUrl: "/?view=settings&section=models&connection=conn_A-1.2%3A3",
      needsNormalize: true,
    });
    expect(parseAppRoute("?view=settings&section=models&connection=new")).toMatchObject({
      route: { connection: "new" },
      canonicalUrl: "/?view=settings&section=models&connection=new",
      needsNormalize: false,
    });
    for (const bad of ["../secret", "a/b", "-x", "x y", "x".repeat(129), ""]) {
      const parsed = parseAppRoute(
        `?view=settings&section=models&connection=${encodeURIComponent(bad)}`,
      );
      expect(parsed.route).toMatchObject({ section: "models", connection: null });
      expect(parsed.canonicalUrl).toBe("/?view=settings&section=models");
      expect(parsed.needsNormalize).toBe(true);
    }
  });

  it("parses memory scope, project and entity bindings without content", () => {
    expect(
      parseAppRoute("?view=settings&section=memory&scope=project&project=prj_1&memory=mem_2"),
    ).toMatchObject({
      route: {
        section: "memory",
        scope: "project",
        project: "prj_1",
        memory: "mem_2",
      },
      canonicalUrl: "/?view=settings&section=memory&scope=project&project=prj_1&memory=mem_2",
      needsNormalize: false,
    });
    expect(
      parseAppRoute("?view=settings&section=memory&scope=project&project=../x&memory=new"),
    ).toMatchObject({
      route: { scope: "project", project: null, memory: "new" },
      canonicalUrl: "/?view=settings&section=memory&scope=project&memory=new",
      needsNormalize: true,
    });
    expect(
      parseAppRoute("?view=settings&section=memory&scope=global&project=prj_1&memory=bad/id"),
    ).toMatchObject({
      route: { scope: "global", project: null, memory: null },
      canonicalUrl: "/?view=settings&section=memory&scope=global",
      needsNormalize: true,
    });
    expect(parseAppRoute("?view=settings&section=memory&scope=other")).toMatchObject({
      route: { scope: null },
      canonicalUrl: "/?view=settings&section=memory",
      needsNormalize: true,
    });
  });

  it("normalizes unknown views/sections and orders canonical parameters", () => {
    expect(parseAppRoute("?view=unknown&section=models")).toMatchObject({
      route: { view: "workspace" },
      canonicalUrl: "/",
      needsNormalize: true,
    });
    expect(parseAppRoute("?view=settings&section=unknown")).toMatchObject({
      route: { view: "settings", section: null },
      canonicalUrl: SETTINGS_ROOT_URL,
      needsNormalize: true,
    });
    expect(
      parseAppRoute("?section=memory&memory=mem_1&project=prj_1&scope=project&view=settings"),
    ).toMatchObject({
      canonicalUrl: "/?view=settings&section=memory&scope=project&project=prj_1&memory=mem_1",
      needsNormalize: true,
    });
  });

  it("validates URL builders by target scope", () => {
    expect(buildSettingsUrl()).toBe(SETTINGS_ROOT_URL);
    expect(buildSettingsUrl({ connection: "x", scope: "project" })).toBe(SETTINGS_ROOT_URL);
    expect(buildSettingsUrl({ section: "models", connection: "new" })).toBe(
      "/?view=settings&section=models&connection=new",
    );
    expect(buildSettingsUrl({ section: "models", connection: "bad/id" })).toBe(
      "/?view=settings&section=models",
    );
    expect(buildSettingsUrl({ section: "login", connection: "x", memory: "new" })).toBe(
      "/?view=settings&section=login",
    );
    expect(
      buildSettingsUrl({ section: "memory", scope: "global", project: "prj_1", memory: "new" }),
    ).toBe("/?view=settings&section=memory&scope=global&memory=new");
    expect(buildSettingsUrl({ section: "memory", scope: "project", project: "prj_1" })).toBe(
      "/?view=settings&section=memory&scope=project&project=prj_1",
    );
  });

  it("computes parent fallbacks for direct access", () => {
    const root = parseAppRoute("?view=settings").route;
    const section = parseAppRoute("?view=settings&section=models").route;
    const detail = parseAppRoute("?view=settings&section=models&connection=cred_1").route;
    const memory = parseAppRoute(
      "?view=settings&section=memory&scope=project&project=prj_1&memory=mem_1",
    ).route;
    if (
      root.view !== "settings" ||
      section.view !== "settings" ||
      detail.view !== "settings" ||
      memory.view !== "settings"
    ) {
      throw new Error("expected settings routes");
    }
    expect(settingsParentFallback(root)).toBe("/");
    expect(settingsParentFallback(section)).toBe("/?view=settings");
    expect(settingsParentFallback(detail)).toBe("/?view=settings&section=models");
    expect(settingsParentFallback(memory)).toBe(
      "/?view=settings&section=memory&scope=project&project=prj_1",
    );
  });

  it("checks entity ids strictly", () => {
    expect(isEntityId("a")).toBe(true);
    expect(isEntityId("x".repeat(128))).toBe(true);
    expect(isEntityId("x".repeat(129))).toBe(false);
    expect(isEntityId("../x")).toBe(false);
    expect(isConnectionRef("new")).toBe(true);
    expect(isConnectionRef("")).toBe(false);
  });

  it("parses and normalizes automation routes without accepting unknown modes or cross-scope params", () => {
    expect(parseAppRoute("?view=automation")).toMatchObject({
      route: { view: "automation", task: null, run: null, mode: null },
      canonicalUrl: AUTOMATION_ROOT_URL,
      needsNormalize: false,
    });
    expect(parseAppRoute("?view=automation&task=job_1")).toMatchObject({
      route: { view: "automation", task: "job_1", run: null, mode: null },
      canonicalUrl: "/?view=automation&task=job_1",
      needsNormalize: false,
    });
    expect(parseAppRoute("?view=automation&task=job_1&run=run_1")).toMatchObject({
      route: { view: "automation", task: "job_1", run: "run_1", mode: null },
      canonicalUrl: "/?view=automation&task=job_1&run=run_1",
      needsNormalize: false,
    });
    expect(parseAppRoute("?view=automation&mode=create")).toMatchObject({
      route: { view: "automation", task: null, run: null, mode: "create" },
      canonicalUrl: "/?view=automation&mode=create",
      needsNormalize: false,
    });
    expect(parseAppRoute("?view=automation&task=job_1&mode=edit")).toMatchObject({
      route: { view: "automation", task: "job_1", run: null, mode: "edit" },
      canonicalUrl: "/?view=automation&task=job_1&mode=edit",
      needsNormalize: false,
    });
    // Edit without a task keeps the error-route shape instead of turning into a list.
    expect(parseAppRoute("?view=automation&mode=edit")).toMatchObject({
      route: { view: "automation", task: null, run: null, mode: "edit" },
      canonicalUrl: "/?view=automation&mode=edit",
      needsNormalize: false,
    });
    // create ignores task/run extras; run only belongs to a task detail; invalid modes drop.
    expect(
      parseAppRoute("?view=automation&mode=create&task=job_1&run=run_1&extra=1"),
    ).toMatchObject({
      route: { view: "automation", task: null, run: null, mode: "create" },
      canonicalUrl: "/?view=automation&mode=create",
      needsNormalize: true,
    });
    expect(parseAppRoute("?view=automation&run=run_1")).toMatchObject({
      route: { task: null, run: null, mode: null },
      canonicalUrl: AUTOMATION_ROOT_URL,
      needsNormalize: true,
    });
    expect(parseAppRoute("?view=automation&task=job_1&mode=edit&run=run_1")).toMatchObject({
      route: { task: "job_1", run: null, mode: "edit" },
      canonicalUrl: "/?view=automation&task=job_1&mode=edit",
      needsNormalize: true,
    });
    expect(parseAppRoute("?view=automation&task=job_1&mode=other")).toMatchObject({
      route: { task: "job_1", run: null, mode: null },
      canonicalUrl: "/?view=automation&task=job_1",
      needsNormalize: true,
    });
    expect(parseAppRoute("?view=automation&task=../bad&run=bad/id")).toMatchObject({
      route: { task: null, run: null, mode: null },
      canonicalUrl: AUTOMATION_ROOT_URL,
      needsNormalize: true,
    });
    expect(
      parseAppRoute("?view=automation&run=run_1&task=job_1&view=automation&raw=1"),
    ).toMatchObject({
      canonicalUrl: "/?view=automation&task=job_1&run=run_1",
      needsNormalize: true,
    });
  });

  it("parses and normalizes ops routes with logs only for a real app", () => {
    expect(parseAppRoute("?view=ops")).toMatchObject({
      route: { view: "ops", app: null, mode: null },
      canonicalUrl: OPS_ROOT_URL,
      needsNormalize: false,
    });
    expect(parseAppRoute("?view=ops&app=tgt_1")).toMatchObject({
      route: { view: "ops", app: "tgt_1", mode: null },
      canonicalUrl: "/?view=ops&app=tgt_1",
      needsNormalize: false,
    });
    expect(parseAppRoute("?view=ops&app=tgt_1&mode=logs")).toMatchObject({
      route: { view: "ops", app: "tgt_1", mode: "logs" },
      canonicalUrl: "/?view=ops&app=tgt_1&mode=logs",
      needsNormalize: false,
    });
    expect(parseAppRoute("?view=ops&mode=logs")).toMatchObject({
      route: { view: "ops", app: null, mode: null },
      canonicalUrl: OPS_ROOT_URL,
      needsNormalize: true,
    });
    expect(parseAppRoute("?view=ops&app=tgt_1&mode=other")).toMatchObject({
      route: { app: "tgt_1", mode: null },
      canonicalUrl: "/?view=ops&app=tgt_1",
      needsNormalize: true,
    });
    expect(parseAppRoute("?view=ops&app=../bad&mode=logs")).toMatchObject({
      route: { app: null, mode: null },
      canonicalUrl: OPS_ROOT_URL,
      needsNormalize: true,
    });
    expect(parseAppRoute("?view=ops&mode=logs&app=tgt_1&skip=1")).toMatchObject({
      canonicalUrl: "/?view=ops&app=tgt_1&mode=logs",
      needsNormalize: true,
    });
  });

  it("builds canonical automation and ops urls by target scope", () => {
    expect(buildAutomationUrl()).toBe(AUTOMATION_ROOT_URL);
    expect(buildAutomationUrl({ task: "job_1" })).toBe("/?view=automation&task=job_1");
    expect(buildAutomationUrl({ task: "job_1", run: "run_1" })).toBe(
      "/?view=automation&task=job_1&run=run_1",
    );
    expect(buildAutomationUrl({ task: "job_1", run: "run_1", mode: "edit" })).toBe(
      "/?view=automation&task=job_1&mode=edit",
    );
    expect(buildAutomationUrl({ mode: "create", task: "job_1", run: "run_1" })).toBe(
      "/?view=automation&mode=create",
    );
    expect(buildAutomationUrl({ task: "bad/id", run: "run_1" })).toBe(AUTOMATION_ROOT_URL);
    expect(buildAutomationUrl({ mode: "edit" })).toBe("/?view=automation&mode=edit");
    expect(buildAutomationUrl({ task: "job_1", run: "bad/id" })).toBe(
      "/?view=automation&task=job_1",
    );

    expect(buildOpsUrl()).toBe(OPS_ROOT_URL);
    expect(buildOpsUrl({ app: "tgt_1" })).toBe("/?view=ops&app=tgt_1");
    expect(buildOpsUrl({ app: "tgt_1", mode: "logs" })).toBe("/?view=ops&app=tgt_1&mode=logs");
    expect(buildOpsUrl({ mode: "logs" })).toBe(OPS_ROOT_URL);
    expect(buildOpsUrl({ app: "bad/id", mode: "logs" })).toBe(OPS_ROOT_URL);
  });

  it("computes automation and ops parent labels and fallbacks", () => {
    const autoList = parseAppRoute("?view=automation").route;
    const autoDetail = parseAppRoute("?view=automation&task=job_1&run=run_1").route;
    const autoCreate = parseAppRoute("?view=automation&mode=create").route;
    const autoEdit = parseAppRoute("?view=automation&task=job_1&mode=edit").route;
    const autoEditMissing = parseAppRoute("?view=automation&mode=edit").route;
    const opsList = parseAppRoute("?view=ops").route;
    const opsDetail = parseAppRoute("?view=ops&app=tgt_1").route;
    const opsLogs = parseAppRoute("?view=ops&app=tgt_1&mode=logs").route;

    expect(routeParentLabel(autoList)).toBe("自动化");
    expect(routeParentLabel(autoDetail)).toBe("任务详情");
    expect(routeParentLabel(autoEdit)).toBe("编辑任务");
    expect(routeParentLabel(autoCreate)).toBe("新建任务");
    expect(routeParentLabel(opsList)).toBe("运维");
    expect(routeParentLabel(opsDetail)).toBe("详情");
    expect(routeParentLabel(opsLogs)).toBe("日志");

    expect(routeParentFallback(autoList)).toBe("/");
    expect(routeParentFallback(autoDetail)).toBe(AUTOMATION_ROOT_URL);
    expect(routeParentFallback(autoCreate)).toBe(AUTOMATION_ROOT_URL);
    expect(routeParentFallback(autoEdit)).toBe("/?view=automation&task=job_1");
    expect(routeParentFallback(autoEditMissing)).toBe(AUTOMATION_ROOT_URL);
    expect(routeParentFallback(opsList)).toBe("/");
    expect(routeParentFallback(opsDetail)).toBe(OPS_ROOT_URL);
    expect(routeParentFallback(opsLogs)).toBe("/?view=ops&app=tgt_1");
  });
});
