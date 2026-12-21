import { describe, expect, it } from "vitest";
import {
  buildSettingsUrl,
  isConnectionRef,
  isEntityId,
  parseAppRoute,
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
});
