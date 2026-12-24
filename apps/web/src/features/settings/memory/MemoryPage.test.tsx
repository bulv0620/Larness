import type { MemoryBudget, MemoryDto } from "@larness/shared";
import { TooltipProvider } from "@larness/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BrowserRouter, MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ManagementPage } from "@/features/management/ManagementPage";
import type { MemoryListParams, MemoryListResponse } from "@/features/memory/api";
import { ApiError } from "@/lib/api";
import type { ApiProject } from "@/lib/workspaceApi";
import { resetLeaveGuardForTests } from "@/navigation/unsavedGuard";
import { useAppNavigation, useNormalizedAppRoute } from "@/navigation/useAppNavigation";
import { useNavigationStore } from "@/stores/navigationStore";

configure({ asyncUtilTimeout: 5_000 });

const api = vi.hoisted(() => ({
  listProjects: vi.fn(),
  getProject: vi.fn(),
  updateProject: vi.fn(),
  listProjectMemories: vi.fn(),
  listGlobalMemories: vi.fn(),
  createProjectMemory: vi.fn(),
  createGlobalMemory: vi.fn(),
  updateProjectMemory: vi.fn(),
  updateGlobalMemory: vi.fn(),
  forgetProjectMemory: vi.fn(),
  forgetGlobalMemory: vi.fn(),
  restoreProjectMemory: vi.fn(),
  restoreGlobalMemory: vi.fn(),
}));

vi.mock("@/lib/workspaceApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/workspaceApi")>()),
  listProjects: api.listProjects,
  getProject: api.getProject,
  updateProject: api.updateProject,
}));

vi.mock("@/features/memory/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/memory/api")>()),
  listProjectMemories: api.listProjectMemories,
  listGlobalMemories: api.listGlobalMemories,
  createProjectMemory: api.createProjectMemory,
  createGlobalMemory: api.createGlobalMemory,
  updateProjectMemory: api.updateProjectMemory,
  updateGlobalMemory: api.updateGlobalMemory,
  forgetProjectMemory: api.forgetProjectMemory,
  forgetGlobalMemory: api.forgetGlobalMemory,
  restoreProjectMemory: api.restoreProjectMemory,
  restoreGlobalMemory: api.restoreGlobalMemory,
}));

function makeProject(overrides: Partial<ApiProject> = {}): ApiProject {
  const id = overrides.id ?? "prj_1";
  const name = overrides.name ?? (id === "prj_2" ? "Beta" : "Alpha");
  return {
    kind: "project",
    id,
    name,
    rootPath: `/tmp/${id}`,
    realPath: `/tmp/${id}`,
    settings: {
      defaultModelProfileId: null,
      defaultApprovalPolicyId: "standard",
      instructions: "",
      ignore: [],
      memory: { enabled: true, globalEnabled: true },
    },
    gitDetected: false,
    sortOrder: id === "prj_2" ? 2 : 1,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

const defaultProject: ApiProject = {
  ...makeProject({ id: "prj_default", name: "默认工作区" }),
  kind: "default",
  sortOrder: 0,
};

function makeMemory(overrides: Partial<MemoryDto> = {}): MemoryDto {
  const scope = overrides.scope ?? "project";
  return {
    id: "mem_1",
    scope,
    projectId: scope === "global" ? null : "prj_1",
    kind: scope === "global" ? "preference" : "command",
    key: scope === "global" ? "pref.language" : "build.test.command",
    title: scope === "global" ? "偏好设置" : "项目命令",
    body: scope === "global" ? "使用中文回复" : "pnpm test",
    status: "active",
    confidence: 0.8,
    evidenceKind: "command_succeeded",
    sourceTurnId: "trn_1",
    sourceEventSeq: 3,
    createdBy: "agent",
    useCount: 2,
    lastUsedAt: 32768,
    lastConfirmedAt: 1_000,
    correctionCount: 0,
    pinned: false,
    bytes: 32_768,
    verifiedAt: 1_000,
    expiresAt: null,
    createdAt: 1_000,
    updatedAt: 2_000,
    stale: false,
    revisionCount: 1,
    ...overrides,
  };
}

let projectsState: ApiProject[];
let memoriesState: MemoryDto[];
let idSeq = 1;
let measuredWidth = 800;
let originalRect: typeof HTMLElement.prototype.getBoundingClientRect;

function budgetFor(
  scope: MemoryBudget["scope"],
  projectId: string | null,
  items: MemoryDto[],
): MemoryBudget {
  const active = items.filter((item) => item.status === "active");
  return {
    scope,
    projectId,
    activeBytes: active.reduce((sum, item) => sum + item.bytes, 0),
    totalBytes: items.reduce((sum, item) => sum + item.bytes, 0),
    activeCount: active.length,
    reviewCount: items.filter((item) => item.status === "review").length,
    evictedCount: items.filter((item) => item.status === "evicted").length,
    limits: { activeBytes: 65_536, totalBytes: 196_608, activeCount: 300 },
  };
}

function filterList(
  scope: "project" | "global",
  projectId: string | null,
  all: MemoryDto[],
  params: MemoryListParams = {},
): MemoryListResponse {
  const filtered =
    params.status === undefined ? all : all.filter((item) => item.status === params.status);
  return {
    items: filtered.map((item) => structuredClone(item)),
    total: filtered.length,
    budget: budgetFor(scope, projectId, all),
  };
}

function applyMemoryPatch(existing: MemoryDto, input: Record<string, unknown>): MemoryDto {
  if (input.expectedUpdatedAt !== existing.updatedAt) {
    throw new ApiError(409, "VERSION_CONFLICT", "conflict");
  }
  const updated: MemoryDto = {
    ...existing,
    ...(typeof input.title === "string" ? { title: input.title } : {}),
    ...(typeof input.body === "string" ? { body: input.body } : {}),
    ...(typeof input.pinned === "boolean" ? { pinned: input.pinned } : {}),
    ...(input.status === "active" || input.status === "rejected" ? { status: input.status } : {}),
    updatedAt: existing.updatedAt + 1_000,
    revisionCount: existing.revisionCount + 1,
  };
  return updated;
}

function installApi(): void {
  projectsState = [
    structuredClone(defaultProject),
    makeProject({ id: "prj_1", name: "Alpha" }),
    makeProject({ id: "prj_2", name: "Beta" }),
  ];
  memoriesState = [
    makeMemory(),
    makeMemory({
      id: "mem_2",
      key: "build.second",
      title: "第二条记忆",
      body: "body-two",
      updatedAt: 3_000,
    }),
    makeMemory({ id: "mem_g1", scope: "global" }),
  ];
  idSeq = 1;

  api.listProjects.mockImplementation(async () => structuredClone(projectsState));
  api.getProject.mockImplementation(async (id: string) => {
    const project = projectsState.find((item) => item.id === id);
    if (project === undefined) throw new ApiError(404, "NOT_FOUND", "project not found");
    return structuredClone(project);
  });
  api.updateProject.mockImplementation(
    async (
      id: string,
      input: { settings?: { memory?: { enabled?: boolean; globalEnabled?: boolean } } },
    ) => {
      projectsState = projectsState.map((project) => {
        if (project.id !== id) return project;
        const next = input.settings?.memory ?? {};
        return {
          ...project,
          settings: {
            ...project.settings,
            memory: {
              enabled: next.enabled ?? project.settings.memory.enabled,
              globalEnabled: next.globalEnabled ?? project.settings.memory.globalEnabled,
            },
          },
          updatedAt: project.updatedAt + 1,
        };
      });
    },
  );
  api.listProjectMemories.mockImplementation(
    async (projectId: string, params: MemoryListParams = {}) => {
      const project = projectsState.find((item) => item.id === projectId);
      if (project?.settings.memory.enabled === false) {
        throw new ApiError(409, "MEMORY_DISABLED", "project memory is disabled");
      }
      const all = memoriesState.filter(
        (item) => item.scope === "project" && item.projectId === projectId,
      );
      return filterList("project", projectId, all, params);
    },
  );
  api.listGlobalMemories.mockImplementation(async (params: MemoryListParams = {}) => {
    const all = memoriesState.filter((item) => item.scope === "global");
    return filterList("global", null, all, params);
  });
  api.createProjectMemory.mockImplementation(
    async (
      projectId: string,
      input: { kind: string; key: string; title: string; body: string },
    ) => {
      const created = makeMemory({
        id: `mem_new_${idSeq++}`,
        projectId,
        kind: input.kind as MemoryDto["kind"],
        key: input.key,
        title: input.title,
        body: input.body,
        sourceTurnId: null,
        sourceEventSeq: null,
        createdBy: "user",
        useCount: 0,
        pinned: false,
        revisionCount: 1,
        createdAt: 10_000,
        updatedAt: 10_000,
      });
      memoriesState = [...memoriesState, created];
      return structuredClone(created);
    },
  );
  api.createGlobalMemory.mockImplementation(
    async (input: { kind: string; key: string; title: string; body: string }) => {
      const created = makeMemory({
        id: `mem_new_${idSeq++}`,
        scope: "global",
        projectId: null,
        kind: "preference",
        key: input.key,
        title: input.title,
        body: input.body,
        sourceTurnId: null,
        sourceEventSeq: null,
        createdBy: "user",
        useCount: 0,
        revisionCount: 1,
        createdAt: 10_000,
        updatedAt: 10_000,
      });
      memoriesState = [...memoriesState, created];
      return structuredClone(created);
    },
  );
  api.updateProjectMemory.mockImplementation(
    async (projectId: string, id: string, input: Record<string, unknown>) => {
      const existing = memoriesState.find(
        (item) => item.id === id && item.scope === "project" && item.projectId === projectId,
      );
      if (existing === undefined) throw new ApiError(404, "MEMORY_NOT_FOUND", "missing");
      const updated = applyMemoryPatch(existing, input);
      memoriesState = memoriesState.map((item) => (item.id === id ? updated : item));
      return structuredClone(updated);
    },
  );
  api.updateGlobalMemory.mockImplementation(async (id: string, input: Record<string, unknown>) => {
    const existing = memoriesState.find((item) => item.id === id && item.scope === "global");
    if (existing === undefined) throw new ApiError(404, "MEMORY_NOT_FOUND", "missing");
    const updated = applyMemoryPatch(existing, input);
    memoriesState = memoriesState.map((item) => (item.id === id ? updated : item));
    return structuredClone(updated);
  });
  api.forgetProjectMemory.mockImplementation(
    async (projectId: string, id: string, expectedUpdatedAt: number) => {
      const existing = memoriesState.find(
        (item) => item.id === id && item.scope === "project" && item.projectId === projectId,
      );
      if (existing === undefined) throw new ApiError(404, "MEMORY_NOT_FOUND", "missing");
      if (existing.updatedAt !== expectedUpdatedAt) {
        throw new ApiError(409, "VERSION_CONFLICT", "conflict");
      }
      memoriesState = memoriesState.filter((item) => item.id !== id);
    },
  );
  api.forgetGlobalMemory.mockImplementation(async (id: string, expectedUpdatedAt: number) => {
    const existing = memoriesState.find((item) => item.id === id && item.scope === "global");
    if (existing === undefined) throw new ApiError(404, "MEMORY_NOT_FOUND", "missing");
    if (existing.updatedAt !== expectedUpdatedAt) {
      throw new ApiError(409, "VERSION_CONFLICT", "conflict");
    }
    memoriesState = memoriesState.filter((item) => item.id !== id);
  });
  api.restoreProjectMemory.mockImplementation(async (projectId: string, id: string) => {
    const existing = memoriesState.find(
      (item) => item.id === id && item.scope === "project" && item.projectId === projectId,
    );
    if (existing === undefined) throw new ApiError(404, "MEMORY_NOT_FOUND", "missing");
    const updated: MemoryDto = {
      ...existing,
      status: "active",
      updatedAt: existing.updatedAt + 1_000,
      revisionCount: existing.revisionCount + 1,
    };
    memoriesState = memoriesState.map((item) => (item.id === id ? updated : item));
    return structuredClone(updated);
  });
  api.restoreGlobalMemory.mockImplementation(async (id: string) => {
    const existing = memoriesState.find((item) => item.id === id && item.scope === "global");
    if (existing === undefined) throw new ApiError(404, "MEMORY_NOT_FOUND", "missing");
    const updated: MemoryDto = {
      ...existing,
      status: "active",
      updatedAt: existing.updatedAt + 1_000,
      revisionCount: existing.revisionCount + 1,
    };
    memoriesState = memoriesState.map((item) => (item.id === id ? updated : item));
    return structuredClone(updated);
  });
}

function Harness() {
  const route = useNormalizedAppRoute();
  const location = useLocation();
  return (
    <div>
      <output data-testid="url">{`${location.pathname}${location.search}`}</output>
      {route.view === "settings" ? <ManagementPage route={route} /> : null}
    </div>
  );
}

function renderPage(entry = "/?view=settings&section=memory&scope=global") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={0}>
        <MemoryRouter initialEntries={[entry]}>
          <Harness />
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

function BrowserHarness() {
  const route = useNormalizedAppRoute();
  const location = useLocation();
  const nav = useAppNavigation();
  return (
    <div>
      <output data-testid="url">{`${location.pathname}${location.search}`}</output>
      <button
        type="button"
        onClick={() =>
          nav.navigateSettings({
            section: "memory",
            scope: "project",
            project: "prj_1",
            memory: "mem_2",
          })
        }
      >
        push-second-memory
      </button>
      {route.view === "settings" ? <ManagementPage route={route} /> : null}
    </div>
  );
}

function renderBrowserPage(entry: string) {
  window.history.replaceState({ idx: 0, key: "browser-test-start", usr: null }, "", entry);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={0}>
        <BrowserRouter>
          <BrowserHarness />
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

const PROJECT_MEMORY_LIST = "/?view=settings&section=memory&scope=project&project=prj_1";
const PROJECT_MEMORY_DETAIL = `${PROJECT_MEMORY_LIST}&memory=mem_1`;

async function openMemoryDetailFromBrowserList() {
  const user = userEvent.setup();
  measuredWidth = 800;
  renderBrowserPage(PROJECT_MEMORY_LIST);
  await screen.findByText("项目命令");
  await user.click(screen.getByRole("button", { name: /项目命令/ }));
  await waitFor(() =>
    expect(screen.getByTestId("url")).toHaveTextContent(
      "/?view=settings&section=memory&scope=project&project=prj_1&memory=mem_1",
    ),
  );
  const detail = await screen.findByTestId("memory-detail");
  return { user, detail };
}

beforeEach(() => {
  vi.clearAllMocks();
  resetLeaveGuardForTests();
  installApi();
  useNavigationStore.setState({ projectId: null });
  measuredWidth = 800;
  localStorage.clear();
  originalRect = HTMLElement.prototype.getBoundingClientRect;
  HTMLElement.prototype.getBoundingClientRect = function patchedRect() {
    if (this.getAttribute("data-testid") === "manage-main") {
      return {
        width: measuredWidth,
        height: 800,
        top: 0,
        left: 0,
        right: measuredWidth,
        bottom: 800,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    }
    return originalRect.call(this);
  };
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes("min-width: 900px") ? measuredWidth >= 900 : false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList;
});

afterEach(() => {
  HTMLElement.prototype.getBoundingClientRect = originalRect;
  resetLeaveGuardForTests();
  vi.restoreAllMocks();
});

describe("MemoryPage scopes and list states", () => {
  it("switches between global preferences and project memory with real project binding and budget", async () => {
    const user = userEvent.setup();
    renderPage();
    const page = await screen.findByTestId("memory-page");
    expect(await within(page).findByText("偏好设置")).toBeVisible();
    expect(api.listGlobalMemories).toHaveBeenCalledWith({ status: "active", limit: 200 });
    expect(within(page).getByText("1 / 300 条生效中")).toBeVisible();
    const progress = within(page).getByRole("progressbar", { name: "记忆预算" });
    expect(progress).toHaveAttribute("aria-valuenow", "50");

    await user.click(within(page).getByRole("button", { name: "项目记忆" }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=memory&scope=project&project=prj_1",
      ),
    );
    await waitFor(() =>
      expect(api.listProjectMemories).toHaveBeenCalledWith("prj_1", {
        status: "active",
        limit: 200,
      }),
    );
    expect(await within(page).findByText("项目命令")).toBeVisible();
    expect(within(page).queryByText("偏好设置")).toBeNull();
    expect(within(page).getByRole("switch", { name: "启用项目记忆" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(within(page).getByRole("switch", { name: "允许跨项目偏好" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    await user.click(within(page).getByRole("switch", { name: "启用项目记忆" }));
    await waitFor(() =>
      expect(api.updateProject).toHaveBeenCalledWith("prj_1", {
        settings: { memory: { enabled: false, globalEnabled: true } },
      }),
    );
    await waitFor(() =>
      expect(within(page).getByRole("switch", { name: "启用项目记忆" })).toHaveAttribute(
        "aria-checked",
        "false",
      ),
    );
    expect(await screen.findByText("项目记忆设置已更新")).toBeVisible();

    api.updateProject.mockRejectedValueOnce(new Error("down"));
    await user.click(within(page).getByRole("switch", { name: "允许跨项目偏好" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("更新项目记忆设置失败");
    expect(within(page).getByRole("switch", { name: "允许跨项目偏好" })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    await user.click(within(page).getByRole("button", { name: "项目" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Beta" }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=memory&scope=project&project=prj_2",
      ),
    );
    await waitFor(() =>
      expect(api.listProjectMemories).toHaveBeenCalledWith("prj_2", {
        status: "active",
        limit: 200,
      }),
    );
    const emptyTitle = await within(page).findByText("还没有记忆");
    expect(emptyTitle).toBeVisible();
    expect(emptyTitle.closest("[data-empty-state]")).not.toBeNull();
    expect(within(page).getAllByRole("button", { name: "新建记忆" })).toHaveLength(1);

    await user.click(within(page).getByRole("button", { name: "跨项目偏好" }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=memory&scope=global",
      ),
    );
    expect(await within(page).findByText("偏好设置")).toBeVisible();
  });

  it("defaults to the current project and falls back safely for invalid project routes", async () => {
    useNavigationStore.setState({ projectId: "prj_2" });
    const first = renderPage("/?view=settings&section=memory");
    expect(await screen.findByText("还没有记忆")).toBeVisible();
    expect(api.listProjectMemories).toHaveBeenCalledWith("prj_2", {
      status: "active",
      limit: 200,
    });
    expect(screen.getByTestId("url")).toHaveTextContent("/?view=settings&section=memory");
    expect(screen.getByRole("button", { name: "项目记忆" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    first.unmount();

    api.listProjectMemories.mockClear();
    api.listGlobalMemories.mockClear();
    useNavigationStore.setState({ projectId: null });
    renderPage("/?view=settings&section=memory&scope=project&project=prj_missing");
    expect(await screen.findByText("未选择有效项目，当前显示跨项目偏好。")).toBeVisible();
    expect(await screen.findByText("偏好设置")).toBeVisible();
    expect(api.listProjectMemories).not.toHaveBeenCalled();
    expect(api.listGlobalMemories).toHaveBeenCalledWith({ status: "active", limit: 200 });
    expect(screen.getByTestId("url")).toHaveTextContent(
      "/?view=settings&section=memory&scope=project&project=prj_missing",
    );
  });

  it("shows a disabled project-memory state and recovers when re-enabled", async () => {
    const alpha = projectsState[1];
    if (alpha === undefined) throw new Error("missing project fixture");
    projectsState[1] = {
      ...alpha,
      settings: {
        ...alpha.settings,
        memory: { enabled: false, globalEnabled: true },
      },
    };
    const user = userEvent.setup();
    renderPage("/?view=settings&section=memory&scope=project&project=prj_1");
    const page = await screen.findByTestId("memory-page");
    expect(await within(page).findByText("项目记忆已停用")).toBeVisible();
    expect(within(page).getByRole("button", { name: "新建记忆" })).toBeDisabled();
    const toggle = within(page).getByRole("switch", { name: "启用项目记忆" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await user.click(toggle);
    await waitFor(() =>
      expect(api.updateProject).toHaveBeenCalledWith("prj_1", {
        settings: { memory: { enabled: true, globalEnabled: true } },
      }),
    );
    expect(await within(page).findByText("项目命令")).toBeVisible();
    expect(within(page).getByRole("button", { name: "新建记忆" })).toBeEnabled();
  });

  it("shows loading, retry on failure, status filters and pinned/stale row metadata", async () => {
    memoriesState = [
      makeMemory({ title: "固定记忆", pinned: true, stale: true }),
      makeMemory({ id: "mem_review", status: "review", title: "待审核记忆" }),
      makeMemory({ id: "mem_evicted", status: "evicted", title: "已遗忘记忆" }),
      makeMemory({ id: "mem_g1", scope: "global" }),
    ];
    api.listProjectMemories.mockImplementationOnce(() => new Promise(() => undefined));
    const first = renderPage("/?view=settings&section=memory&scope=project&project=prj_1");
    expect(await screen.findByText("正在读取记忆…")).toBeVisible();
    first.unmount();

    api.listProjectMemories.mockRejectedValueOnce(new Error("down"));
    const user = userEvent.setup();
    renderPage("/?view=settings&section=memory&scope=project&project=prj_1");
    expect(await screen.findByText("记忆读取失败")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "重试" }));
    expect(await screen.findByText("固定记忆")).toBeVisible();
    expect(screen.getByRole("img", { name: "已固定" })).toBeVisible();
    expect(screen.getByText("待复核")).toBeVisible();
    expect(screen.getAllByText("生效中").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("build.test.command")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "状态" }));
    await user.click(screen.getByRole("menuitemradio", { name: "待审核" }));
    await waitFor(() =>
      expect(api.listProjectMemories).toHaveBeenLastCalledWith("prj_1", {
        status: "review",
        limit: 200,
      }),
    );
    expect(await screen.findByText("待审核记忆")).toBeVisible();
    expect(screen.queryByText("固定记忆")).toBeNull();

    await user.click(screen.getByRole("button", { name: "状态" }));
    await user.click(screen.getByRole("menuitemradio", { name: "已遗忘" }));
    expect(await screen.findByText("已遗忘记忆")).toBeVisible();
  });

  it("shows a safe not-found state for a missing memory id and returns to the list", async () => {
    const user = userEvent.setup();
    const view = renderPage(
      "/?view=settings&section=memory&scope=project&project=prj_1&memory=mem_missing",
    );
    expect(await screen.findByText("找不到该记忆")).toBeVisible();
    expect(screen.getByText("找不到该记忆").closest("[data-empty-state]")).not.toBeNull();
    expect(api.listProjectMemories).toHaveBeenCalledWith("prj_1", { limit: 200 });
    await user.click(screen.getByRole("button", { name: "返回记忆与偏好" }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=memory&scope=project&project=prj_1",
      ),
    );
    expect(await screen.findByText("项目命令")).toBeVisible();
    view.unmount();
  });
});

describe("MemoryPage create flow", () => {
  it("validates, keeps drafts after failure and replaces new with the created detail", async () => {
    const user = userEvent.setup();
    renderPage("/?view=settings&section=memory&scope=project&project=prj_1");
    await screen.findByText("项目命令");
    await user.click(screen.getByRole("button", { name: "新建记忆" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent("memory=new"));
    const create = await screen.findByTestId("memory-create");
    expect(within(create).getByRole("heading", { level: 1, name: "新建记忆" })).toBeVisible();
    await user.click(within(create).getByRole("button", { name: "保存" }));
    expect(within(create).getByText("请输入 key")).toBeVisible();
    expect(within(create).getByLabelText("key")).toHaveFocus();
    expect(api.createProjectMemory).not.toHaveBeenCalled();

    await user.type(within(create).getByLabelText("key"), "Bad Key");
    await user.type(within(create).getByLabelText("标题"), "构建验证");
    await user.type(within(create).getByLabelText("内容"), "pnpm build");
    await user.click(within(create).getByRole("button", { name: "保存" }));
    expect(within(create).getByText("key 需为 3–80 位小写字母、数字或 ._-")).toBeVisible();
    expect(api.createProjectMemory).not.toHaveBeenCalled();

    await user.clear(within(create).getByLabelText("key"));
    await user.type(within(create).getByLabelText("key"), "build.verify");
    await user.click(within(create).getByRole("button", { name: "类型" }));
    await user.click(screen.getByRole("menuitemradio", { name: "command" }));
    api.createProjectMemory.mockRejectedValueOnce(new Error("down"));
    await user.click(within(create).getByRole("button", { name: "保存" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("保存记忆失败");
    expect(within(create).getByLabelText("标题")).toHaveValue("构建验证");
    expect(within(create).getByLabelText("内容")).toHaveValue("pnpm build");
    expect(screen.getByTestId("url")).toHaveTextContent("memory=new");

    await waitFor(() => expect(within(create).getByRole("button", { name: "保存" })).toBeEnabled());
    await user.click(within(create).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(api.createProjectMemory).toHaveBeenCalledWith("prj_1", {
        kind: "command",
        key: "build.verify",
        title: "构建验证",
        body: "pnpm build",
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=memory&scope=project&project=prj_1&memory=mem_new_1",
      ),
    );
    const detail = await screen.findByTestId("memory-detail");
    expect(within(detail).getByLabelText("标题")).toHaveValue("构建验证");
    expect(within(detail).getByLabelText("内容")).toHaveValue("pnpm build");
    expect(await screen.findByText("记忆已创建")).toBeVisible();
    expect(screen.getByTestId("url").textContent).not.toContain("构建");
    expect(screen.getByTestId("url").textContent).not.toContain("pnpm");
  });

  it("creates global preferences with the fixed preference kind and cancels without a dirty prompt", async () => {
    const user = userEvent.setup();
    renderPage("/?view=settings&section=memory&scope=global");
    await screen.findByText("偏好设置");

    await user.click(screen.getByRole("button", { name: "新建记忆" }));
    let create = await screen.findByTestId("memory-create");
    expect(within(create).queryByRole("button", { name: "类型" })).toBeNull();
    await user.type(within(create).getByLabelText("key"), "pref.tone");
    await user.type(within(create).getByLabelText("标题"), "回复风格");
    await user.type(within(create).getByLabelText("内容"), "简洁");
    await user.click(within(create).getByRole("button", { name: "取消" }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=memory&scope=global",
      ),
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.queryByTestId("memory-create")).toBeNull();
    expect(api.createGlobalMemory).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "新建记忆" }));
    create = await screen.findByTestId("memory-create");
    await user.type(within(create).getByLabelText("key"), "pref.tone");
    await user.type(within(create).getByLabelText("标题"), "回复风格");
    await user.type(within(create).getByLabelText("内容"), "简洁");
    await user.click(within(create).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(api.createGlobalMemory).toHaveBeenCalledWith({
        kind: "preference",
        key: "pref.tone",
        title: "回复风格",
        body: "简洁",
      }),
    );
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_new_1"));
    expect(await screen.findByTestId("memory-detail")).toBeVisible();
    expect(await screen.findByText("记忆已创建")).toBeVisible();
  });
});

describe("MemoryPage detail editing and unsaved protection", () => {
  it("saves edits with optimistic concurrency, validates fields and preserves drafts on conflict", async () => {
    const user = userEvent.setup();
    measuredWidth = 1000;
    renderPage("/?view=settings&section=memory&scope=project&project=prj_1&memory=mem_1");
    const detail = await screen.findByTestId("memory-detail");
    const title = within(detail).getByLabelText("标题");
    const body = within(detail).getByLabelText("内容");
    expect(title).toHaveValue("项目命令");
    expect(body).toHaveValue("pnpm test");

    await user.clear(title);
    await user.click(within(detail).getByRole("button", { name: "保存" }));
    expect(await within(detail).findByText("请输入标题")).toBeVisible();
    expect(title).toHaveFocus();
    expect(api.updateProjectMemory).not.toHaveBeenCalled();

    await user.type(title, "项目命令 更新");
    await user.clear(body);
    await user.type(body, "pnpm test --run");
    await user.click(within(detail).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(api.updateProjectMemory).toHaveBeenCalledWith("prj_1", "mem_1", {
        title: "项目命令 更新",
        body: "pnpm test --run",
        expectedUpdatedAt: 2_000,
      }),
    );
    expect(await screen.findByText("记忆已保存")).toBeVisible();
    await waitFor(() => expect(within(detail).getByLabelText("标题")).toHaveValue("项目命令 更新"));
    const afterSave = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(afterSave);
    expect(afterSave.defaultPrevented).toBe(false);

    await user.clear(title);
    await user.type(title, "冲突草稿");
    api.updateProjectMemory.mockRejectedValueOnce(
      new ApiError(409, "VERSION_CONFLICT", "conflict"),
    );
    await user.click(within(detail).getByRole("button", { name: "保存" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "记忆已被其他客户端修改，请刷新后重试。",
    );
    expect(within(detail).getByLabelText("标题")).toHaveValue("冲突草稿");
    expect(within(detail).getByLabelText("内容")).toHaveValue("pnpm test --run");

    await waitFor(() => expect(within(detail).getByRole("button", { name: "取消" })).toBeEnabled());
    await user.click(within(detail).getByRole("button", { name: "取消" }));
    expect(within(detail).getByLabelText("标题")).toHaveValue("项目命令 更新");
    expect(within(detail).getByLabelText("内容")).toHaveValue("pnpm test --run");
    expect(within(detail).getByRole("button", { name: "取消" })).toBeDisabled();
  });

  it("guards unsaved edits across entity and scope navigation with beforeunload protection", async () => {
    const user = userEvent.setup();
    measuredWidth = 1000;
    renderPage("/?view=settings&section=memory&scope=project&project=prj_1&memory=mem_1");
    const detail = await screen.findByTestId("memory-detail");
    const title = within(detail).getByLabelText("标题");
    await user.clear(title);
    await user.type(title, "修改一");

    const beforeUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(beforeUnload);
    expect(beforeUnload.defaultPrevented).toBe(true);

    await user.click(screen.getByRole("button", { name: /第二条记忆/ }));
    const leave = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
    expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_1");
    await user.click(within(leave).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_1");
    expect(within(detail).getByLabelText("标题")).toHaveValue("修改一");

    await user.click(screen.getByRole("button", { name: /第二条记忆/ }));
    const leaveAgain = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
    await user.click(within(leaveAgain).getByRole("button", { name: "放弃更改" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_2"));
    const second = await screen.findByTestId("memory-detail");
    expect(within(second).getByLabelText("标题")).toHaveValue("第二条记忆");
    const cleanUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(cleanUnload);
    expect(cleanUnload.defaultPrevented).toBe(false);

    const secondTitle = within(second).getByLabelText("标题");
    await user.clear(secondTitle);
    await user.type(secondTitle, "修改二");
    await user.click(screen.getByRole("button", { name: "项目" }));
    await user.click(screen.getByRole("menuitemradio", { name: "Beta" }));
    const projectLeave = await screen.findByRole("alertdialog", {
      name: "放弃未保存的更改？",
    });
    expect(screen.getByTestId("url")).toHaveTextContent("project=prj_1");
    await user.click(within(projectLeave).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_2");
    const scopeButton = screen.getByRole("button", { name: "跨项目偏好" });
    await user.click(scopeButton);
    const scopeLeave = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
    expect(screen.getByTestId("url")).toHaveTextContent("scope=project");
    await user.click(within(scopeLeave).getByRole("button", { name: "放弃更改" }));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=memory&scope=global",
      ),
    );
    expect(await screen.findByText("偏好设置")).toBeVisible();
    expect(screen.queryByTestId("memory-detail")).toBeNull();
  });

  it("protects unsaved detail edits against BrowserRouter back and restores history on cancel", async () => {
    const { user, detail } = await openMemoryDetailFromBrowserList();
    const title = within(detail).getByLabelText("标题");
    await user.clear(title);
    await user.type(title, "浏览器后退草稿");
    const detailIdx = (window.history.state as { idx: number }).idx;

    await act(async () => {
      window.history.back();
    });

    const leave = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
    expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_1");
    expect(within(detail).getByLabelText("标题")).toHaveValue("浏览器后退草稿");
    expect((window.history.state as { idx: number }).idx).toBe(detailIdx);
    await user.click(within(leave).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_1");
    expect(within(detail).getByLabelText("标题")).toHaveValue("浏览器后退草稿");
    expect((window.history.state as { idx: number }).idx).toBe(detailIdx);
  });

  it("executes a confirmed browser back exactly once and keeps history entries intact", async () => {
    const { user, detail } = await openMemoryDetailFromBrowserList();
    const title = within(detail).getByLabelText("标题");
    await user.clear(title);
    await user.type(title, "确认放弃草稿");
    const detailIdx = (window.history.state as { idx: number }).idx;

    await act(async () => {
      window.history.back();
    });
    const leave = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
    await user.click(within(leave).getByRole("button", { name: "放弃更改" }));

    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent(PROJECT_MEMORY_LIST));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect((window.history.state as { idx: number }).idx).toBe(detailIdx - 1);

    // The original back traversal leaves the detail entry available forward, without duplicates.
    await act(async () => {
      window.history.forward();
    });
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent(PROJECT_MEMORY_DETAIL));
    const reopened = await screen.findByTestId("memory-detail");
    expect(within(reopened).getByLabelText("标题")).toHaveValue("项目命令");
    expect((window.history.state as { idx: number }).idx).toBe(detailIdx);
  });

  it("protects browser forward navigation with cancel and confirm", async () => {
    const { user } = await openMemoryDetailFromBrowserList();
    await user.click(screen.getByRole("button", { name: "push-second-memory" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_2"));
    await screen.findByDisplayValue("第二条记忆");
    await act(async () => {
      window.history.back();
    });
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent(PROJECT_MEMORY_DETAIL));
    const firstDetail = await screen.findByTestId("memory-detail");
    const firstIdx = (window.history.state as { idx: number }).idx;
    const title = within(firstDetail).getByLabelText("标题");
    await user.clear(title);
    await user.type(title, "前进保护草稿");

    await act(async () => {
      window.history.forward();
    });
    const leave = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
    expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_1");
    expect(within(firstDetail).getByLabelText("标题")).toHaveValue("前进保护草稿");
    expect((window.history.state as { idx: number }).idx).toBe(firstIdx);
    await user.click(within(leave).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_1");
    expect(within(firstDetail).getByLabelText("标题")).toHaveValue("前进保护草稿");
    expect((window.history.state as { idx: number }).idx).toBe(firstIdx);

    await act(async () => {
      window.history.forward();
    });
    const leaveAgain = await screen.findByRole("alertdialog", {
      name: "放弃未保存的更改？",
    });
    await user.click(within(leaveAgain).getByRole("button", { name: "放弃更改" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_2"));
    const secondDetail = await screen.findByTestId("memory-detail");
    expect(within(secondDetail).getByLabelText("标题")).toHaveValue("第二条记忆");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("deduplicates repeated browser back and only leaves once after confirmation", async () => {
    const { user, detail } = await openMemoryDetailFromBrowserList();
    const title = within(detail).getByLabelText("标题");
    await user.clear(title);
    await user.type(title, "连续返回草稿");
    const detailIdx = (window.history.state as { idx: number }).idx;

    await act(async () => {
      window.history.back();
    });
    await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
    await act(async () => {
      window.history.back();
    });
    expect(screen.getAllByRole("alertdialog", { name: "放弃未保存的更改？" })).toHaveLength(1);
    expect(screen.getByTestId("url")).toHaveTextContent(PROJECT_MEMORY_DETAIL);
    expect(within(detail).getByLabelText("标题")).toHaveValue("连续返回草稿");
    expect((window.history.state as { idx: number }).idx).toBe(detailIdx);

    const cancel = screen.getByRole("button", { name: "取消" });
    await user.click(cancel);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByTestId("url")).toHaveTextContent(PROJECT_MEMORY_DETAIL);
    expect(within(detail).getByLabelText("标题")).toHaveValue("连续返回草稿");

    await act(async () => {
      window.history.back();
    });
    const leaveAgain = await screen.findByRole("alertdialog", {
      name: "放弃未保存的更改？",
    });
    await user.click(within(leaveAgain).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByTestId("url")).toHaveTextContent(PROJECT_MEMORY_DETAIL);
    expect(within(detail).getByLabelText("标题")).toHaveValue("连续返回草稿");

    await act(async () => {
      window.history.back();
    });
    const leaveLast = await screen.findByRole("alertdialog", {
      name: "放弃未保存的更改？",
    });
    await user.click(within(leaveLast).getByRole("button", { name: "放弃更改" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent(PROJECT_MEMORY_LIST));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect((window.history.state as { idx: number }).idx).toBe(detailIdx - 1);
  });

  it("leaves normally with browser back after saving edits", async () => {
    const { user, detail } = await openMemoryDetailFromBrowserList();
    const title = within(detail).getByLabelText("标题");
    await user.clear(title);
    await user.type(title, "保存后离开");
    await user.click(within(detail).getByRole("button", { name: "保存" }));
    expect(await screen.findByText("记忆已保存")).toBeVisible();
    await waitFor(() => expect(within(detail).getByLabelText("标题")).toHaveValue("保存后离开"));
    const detailIdx = (window.history.state as { idx: number }).idx;

    await act(async () => {
      window.history.back();
    });
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent(PROJECT_MEMORY_LIST));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect((window.history.state as { idx: number }).idx).toBe(detailIdx - 1);
  });

  it("guards in-app detail back without a second prompt after confirmation", async () => {
    const { user, detail } = await openMemoryDetailFromBrowserList();
    const title = within(detail).getByLabelText("标题");
    await user.clear(title);
    await user.type(title, "应用内返回草稿");
    const backButton = () => {
      const button = screen
        .getAllByRole("button", { name: "记忆与偏好" })
        .find((candidate) => candidate.getAttribute("aria-label") === "记忆与偏好");
      if (button === undefined) throw new Error("missing detail back button");
      return button;
    };

    await user.click(backButton());
    const leave = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
    expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_1");
    expect(within(detail).getByLabelText("标题")).toHaveValue("应用内返回草稿");
    await user.click(within(leave).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_1");
    expect(within(detail).getByLabelText("标题")).toHaveValue("应用内返回草稿");

    await user.click(backButton());
    const leaveAgain = await screen.findByRole("alertdialog", {
      name: "放弃未保存的更改？",
    });
    await user.click(within(leaveAgain).getByRole("button", { name: "放弃更改" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent(PROJECT_MEMORY_LIST));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("guards new memory edits on browser back while keeping the form on cancel", async () => {
    const user = userEvent.setup();
    measuredWidth = 800;
    renderBrowserPage(PROJECT_MEMORY_LIST);
    await screen.findByText("项目命令");
    await user.click(screen.getByRole("button", { name: "新建记忆" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent("memory=new"));
    const create = await screen.findByTestId("memory-create");
    await user.type(within(create).getByLabelText("key"), "browser.back.draft");
    await user.type(within(create).getByLabelText("标题"), "新建草稿");
    const createIdx = (window.history.state as { idx: number }).idx;

    await act(async () => {
      window.history.back();
    });
    const leave = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
    expect(screen.getByTestId("url")).toHaveTextContent("memory=new");
    expect(within(create).getByLabelText("key")).toHaveValue("browser.back.draft");
    expect(within(create).getByLabelText("标题")).toHaveValue("新建草稿");
    expect((window.history.state as { idx: number }).idx).toBe(createIdx);
    await user.click(within(leave).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByTestId("url")).toHaveTextContent("memory=new");
    expect(within(create).getByLabelText("标题")).toHaveValue("新建草稿");

    await act(async () => {
      window.history.back();
    });
    const leaveAgain = await screen.findByRole("alertdialog", {
      name: "放弃未保存的更改？",
    });
    await user.click(within(leaveAgain).getByRole("button", { name: "放弃更改" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent(PROJECT_MEMORY_LIST));
    expect(screen.queryByTestId("memory-create")).toBeNull();
  });

  it("closes the forget overlay before showing unsaved leave protection", async () => {
    const { user, detail } = await openMemoryDetailFromBrowserList();
    const title = within(detail).getByLabelText("标题");
    await user.clear(title);
    await user.type(title, "弹层下草稿");
    const detailIdx = (window.history.state as { idx: number }).idx;

    await user.click(within(detail).getByRole("button", { name: "忘记" }));
    const forget = await screen.findByRole("alertdialog", { name: "忘记这条记忆？" });
    expect(forget).toBeVisible();
    expect((window.history.state as { idx: number }).idx).toBe(detailIdx + 1);

    await act(async () => {
      window.history.back();
    });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByTestId("url")).toHaveTextContent(PROJECT_MEMORY_DETAIL);
    expect(within(detail).getByLabelText("标题")).toHaveValue("弹层下草稿");
    expect((window.history.state as { idx: number }).idx).toBe(detailIdx);

    await act(async () => {
      window.history.back();
    });
    const leave = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
    await user.click(within(leave).getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByTestId("url")).toHaveTextContent(PROJECT_MEMORY_DETAIL);
    expect(within(detail).getByLabelText("标题")).toHaveValue("弹层下草稿");
  });

  it("keeps the open detail draft when resizing across the split breakpoint", async () => {
    const user = userEvent.setup();
    measuredWidth = 1000;
    renderPage("/?view=settings&section=memory&scope=project&project=prj_1&memory=mem_1");
    const detail = await screen.findByTestId("memory-detail");
    expect(screen.getByRole("button", { name: /项目命令/ })).toBeVisible();
    const title = within(detail).getByLabelText("标题");
    await user.clear(title);
    await user.type(title, "跨断点草稿");

    measuredWidth = 800;
    fireEvent(window, new Event("resize"));
    await waitFor(() => expect(screen.queryByRole("button", { name: /项目命令/ })).toBeNull());
    expect(screen.getByLabelText("标题")).toHaveValue("跨断点草稿");
    expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_1");

    measuredWidth = 1000;
    fireEvent(window, new Event("resize"));
    await waitFor(() => expect(screen.getByRole("button", { name: /项目命令/ })).toBeVisible());
    expect(screen.getByLabelText("标题")).toHaveValue("跨断点草稿");
  });

  it("ignores late mutation responses after switching to another memory", async () => {
    const user = userEvent.setup();
    measuredWidth = 1000;
    let resolvePin: (value: MemoryDto) => void = () => undefined;
    api.updateProjectMemory.mockImplementationOnce(
      () =>
        new Promise<MemoryDto>((resolve) => {
          resolvePin = resolve;
        }),
    );
    renderPage("/?view=settings&section=memory&scope=project&project=prj_1&memory=mem_1");
    const first = await screen.findByTestId("memory-detail");
    await user.click(within(first).getByRole("button", { name: "固定" }));
    await user.click(screen.getByRole("button", { name: /第二条记忆/ }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_2"));
    const second = await screen.findByTestId("memory-detail");
    expect(within(second).getByLabelText("标题")).toHaveValue("第二条记忆");
    const pinListCalls = api.listProjectMemories.mock.calls.length;
    await act(async () => {
      resolvePin({ ...makeMemory({ updatedAt: 3_000 }), pinned: true });
    });
    await waitFor(() =>
      expect(api.listProjectMemories.mock.calls.length).toBeGreaterThan(pinListCalls),
    );
    expect(
      within(screen.getByTestId("memory-detail")).getByRole("button", { name: "固定" }),
    ).toBeVisible();
    expect(screen.queryByText("已固定")).toBeNull();
    expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_2");

    let resolveSave: (value: MemoryDto) => void = () => undefined;
    api.updateProjectMemory.mockImplementationOnce(
      () =>
        new Promise<MemoryDto>((resolve) => {
          resolveSave = resolve;
        }),
    );
    const secondTitle = within(second).getByLabelText("标题");
    await user.clear(secondTitle);
    await user.type(secondTitle, "乙草稿");
    await user.click(within(second).getByRole("button", { name: "保存" }));
    await user.click(screen.getByRole("button", { name: /项目命令/ }));
    const leave = await screen.findByRole("alertdialog", { name: "放弃未保存的更改？" });
    await user.click(within(leave).getByRole("button", { name: "放弃更改" }));
    await waitFor(() => expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_1"));
    const backToFirst = await screen.findByTestId("memory-detail");
    expect(within(backToFirst).getByLabelText("标题")).toHaveValue("项目命令");
    const saveListCalls = api.listProjectMemories.mock.calls.length;
    await act(async () => {
      resolveSave({ ...makeMemory(), title: "乙已保存", updatedAt: 5_000 });
    });
    await waitFor(() =>
      expect(api.listProjectMemories.mock.calls.length).toBeGreaterThan(saveListCalls),
    );
    expect(within(screen.getByTestId("memory-detail")).getByLabelText("标题")).toHaveValue(
      "项目命令",
    );
    expect(screen.queryByText("记忆已保存")).toBeNull();
    expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_1");
  });

  it("supports review, pin, forget confirmation/failure and restore for project memories", async () => {
    memoriesState = [
      makeMemory({ id: "mem_review", status: "review", title: "审核项", updatedAt: 5_000 }),
      makeMemory({ id: "mem_evicted", status: "evicted", title: "遗忘项", updatedAt: 6_000 }),
      makeMemory({ id: "mem_1", title: "正常项" }),
      makeMemory({ id: "mem_g1", scope: "global" }),
    ];
    const user = userEvent.setup();
    const view = renderPage(
      "/?view=settings&section=memory&scope=project&project=prj_1&memory=mem_review",
    );
    const detail = await screen.findByTestId("memory-detail");
    expect(within(detail).getByRole("button", { name: "接受" })).toBeVisible();
    await user.click(within(detail).getByRole("button", { name: "拒绝" }));
    await waitFor(() =>
      expect(api.updateProjectMemory).toHaveBeenCalledWith("prj_1", "mem_review", {
        status: "rejected",
        expectedUpdatedAt: 5_000,
      }),
    );
    expect(await screen.findByText("已拒绝记忆")).toBeVisible();
    await waitFor(() => expect(within(detail).queryByRole("button", { name: "接受" })).toBeNull());
    await waitFor(() => expect(within(detail).getByRole("button", { name: "固定" })).toBeEnabled());

    await user.click(within(detail).getByRole("button", { name: "固定" }));
    await waitFor(() =>
      expect(api.updateProjectMemory).toHaveBeenLastCalledWith("prj_1", "mem_review", {
        pinned: true,
        expectedUpdatedAt: 6_000,
      }),
    );
    expect(await within(detail).findByRole("button", { name: "取消固定" })).toBeVisible();
    await waitFor(() => expect(within(detail).getByRole("button", { name: "忘记" })).toBeEnabled());

    api.forgetProjectMemory.mockRejectedValueOnce(new Error("down"));
    await user.click(within(detail).getByRole("button", { name: "忘记" }));
    let confirm = await screen.findByRole("alertdialog", { name: "忘记这条记忆？" });
    expect(confirm).toHaveTextContent("90 天内不会被重新学习");
    await user.click(within(confirm).getByRole("button", { name: "忘记" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("忘记记忆失败");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByTestId("url")).toHaveTextContent("memory=mem_review");
    await waitFor(() => expect(within(detail).getByRole("button", { name: "忘记" })).toBeEnabled());

    await user.click(within(detail).getByRole("button", { name: "忘记" }));
    confirm = await screen.findByRole("alertdialog", { name: "忘记这条记忆？" });
    await user.click(within(confirm).getByRole("button", { name: "忘记" }));
    await waitFor(() =>
      expect(api.forgetProjectMemory).toHaveBeenCalledWith("prj_1", "mem_review", 7_000),
    );
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=memory&scope=project&project=prj_1",
      ),
    );
    expect(await screen.findByText("记忆已忘记")).toBeVisible();
    expect(screen.queryByTestId("memory-detail")).toBeNull();
    expect(screen.getByText("正常项")).toBeVisible();
    view.unmount();

    renderPage("/?view=settings&section=memory&scope=project&project=prj_1&memory=mem_evicted");
    const evicted = await screen.findByTestId("memory-detail");
    expect(within(evicted).getByRole("button", { name: "恢复" })).toBeVisible();
    await user.click(within(evicted).getByRole("button", { name: "恢复" }));
    await waitFor(() =>
      expect(api.restoreProjectMemory).toHaveBeenCalledWith("prj_1", "mem_evicted"),
    );
    expect(await screen.findByText("记忆已恢复")).toBeVisible();
  });

  it("binds global memory edits, pins and forget to global APIs", async () => {
    memoriesState = [
      makeMemory({ id: "mem_g1", scope: "global", title: "全局偏好", body: "中文" }),
    ];
    const user = userEvent.setup();
    renderPage("/?view=settings&section=memory&scope=global&memory=mem_g1");
    const detail = await screen.findByTestId("memory-detail");
    const body = within(detail).getByLabelText("内容");
    await user.clear(body);
    await user.type(body, "中文回复");
    await user.click(within(detail).getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(api.updateGlobalMemory).toHaveBeenCalledWith("mem_g1", {
        title: "全局偏好",
        body: "中文回复",
        expectedUpdatedAt: 2_000,
      }),
    );
    expect(await screen.findByText("记忆已保存")).toBeVisible();
    await waitFor(() => expect(within(detail).getByRole("button", { name: "固定" })).toBeEnabled());

    await user.click(within(detail).getByRole("button", { name: "固定" }));
    await waitFor(() =>
      expect(api.updateGlobalMemory).toHaveBeenLastCalledWith("mem_g1", {
        pinned: true,
        expectedUpdatedAt: 3_000,
      }),
    );
    expect(await within(detail).findByRole("button", { name: "取消固定" })).toBeVisible();
    await waitFor(() => expect(within(detail).getByRole("button", { name: "忘记" })).toBeEnabled());

    await user.click(within(detail).getByRole("button", { name: "忘记" }));
    const confirm = await screen.findByRole("alertdialog", { name: "忘记这条记忆？" });
    await user.click(within(confirm).getByRole("button", { name: "忘记" }));
    await waitFor(() => expect(api.forgetGlobalMemory).toHaveBeenCalledWith("mem_g1", 4_000));
    await waitFor(() =>
      expect(screen.getByTestId("url")).toHaveTextContent(
        "/?view=settings&section=memory&scope=global",
      ),
    );
    expect(await screen.findByText("还没有记忆")).toBeVisible();
    expect(await screen.findByText("记忆已忘记")).toBeVisible();
  });
});
