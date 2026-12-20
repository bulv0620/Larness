// Larness UI V3 interactive prototype — single C+ direction.
// Partial updates only: overlays, popovers, sheets, thread updates and typed input never rebuild the whole screen.
(function () {
  const I = window.V3Brand;
  const D = window.V3Data;
  const ic = (name, cls = "") => I.get(name, cls);
  const logo = (cls = "") => I.logo(I.final, cls);
  const esc = D.esc;

  const SCREENS = [
    "login",
    "home-mobile",
    "chat",
    "home-desktop",
    "collab",
    "workspace",
    "settings",
    "automation",
    "ops",
  ];
  const ALIASES = {
    "mobile-home": "home-mobile",
    "desktop-home": "home-desktop",
    collaboration: "collab",
    "mobile-workspace": "workspace",
    manage: "settings",
  };
  const CHAT_PHASES = [
    "running",
    "question",
    "deferred",
    "approval",
    "failed",
    "stopped",
    "completed",
    "reconnecting",
    "recovered",
  ];
  const CHAT_STATE_MAP = {
    "stopped-question": ["stopped", "question"],
    "stopped-approval": ["stopped", "approval"],
    "stopped-failed": ["stopped", "failed"],
    "stopped-running": ["stopped", "running"],
    stopped: ["stopped", "approval"],
    recovered: ["completed", "approval"],
  };
  const WORKSPACE_TABS = ["files", "git", "terminal", "preview", "services"];
  const WORKSPACE_STATES = [
    "",
    "search",
    "transfers",
    "file",
    "edit",
    "diff",
    "history",
    "terminal-fullscreen",
    "terminal-landscape",
    "terminal-keyboard",
    "terminal-disconnected",
    "terminal-exited",
    "preview-page",
    "preview-unavailable",
    "service-detail",
    "service-logs",
    "services",
  ];
  const SETTINGS_PAGES = [
    "root",
    "models",
    "connection",
    "add-model",
    "replace-key",
    "web",
    "memory",
    "session",
    "about",
    "logout",
    "models-empty",
    "appearance",
  ];

  const q = new URLSearchParams(location.search);
  function pickParam(value, allowed, fallback) {
    return allowed.includes(value) ? value : fallback;
  }
  const rawScreen = q.get("screen") || "chat";
  const initialScreen = pickParam(ALIASES[rawScreen] || rawScreen, SCREENS, "chat");
  const initialState = q.get("state") || "";
  const initialFrom = q.get("from") || "";
  const initialTab = q.get("tab") || "";
  const initialTheme = q.get("theme") === "dark" ? "dark" : "light";
  const embed = q.get("embed") === "1";
  const simSafe = q.get("safe") === "1" || q.get("safe") === "true";

  const app = document.getElementById("app");
  const protoBar = document.getElementById("proto-bar");
  const html = document.documentElement;

  function initialChatState() {
    if (CHAT_STATE_MAP[initialState]) {
      return {
        phase: CHAT_STATE_MAP[initialState][0],
        stoppedFrom: CHAT_STATE_MAP[initialState][1],
      };
    }
    if (CHAT_PHASES.includes(initialState)) {
      return {
        phase: initialState === "recovered" ? "completed" : initialState,
        stoppedFrom: initialFrom || "approval",
      };
    }
    return { phase: "running", stoppedFrom: "approval" };
  }
  const chatInit = initialChatState();

  const S = {
    screen: initialScreen,
    theme: initialTheme,
    themePref: "system",
    embed,
    safe: simSafe,
    modal: "pointer",
    manageFrom: initialFrom || "workspace",
    manageScroll: { settings: 0, automation: 0, ops: 0 },
    manageScrollPos: {},
    routeScroll: {},
    composer: {
      model: "deepseek",
      thinking: "medium",
      web: true,
      policy: "standard",
      project: "larness",
      attachments: [],
    },
    drafts: {
      homeMobile: initialState === "keyboard" ? "把登录页的间距统一一下，先看移动端效果。" : "",
      chat:
        initialState === "keyboard" ? "另外，把「忘记密码」入口也居中对齐，并保留现有埋点。" : "",
      homeDesktop: "",
      collab: "",
    },
    login: {
      help: initialState === "help",
    },
    homeMobile: {
      composing: initialState === "composing" || initialState === "keyboard",
      keyboard: initialState === "keyboard",
      scrolled: false,
    },
    chat: {
      phase: chatInit.phase,
      keyboard: initialState === "keyboard",
      scrolled: initialState === "scrolled",
      scrollMode: initialState === "scrolled" ? "scrolled" : initialState === "top" ? "top" : "",
      selection: null,
      deferredSelection: null,
      answered: !["question", "deferred"].includes(chatInit.phase),
      answerId: ["question", "deferred"].includes(chatInit.phase) ? null : "keep",
      answerLabel: D.question.options[0].label,
      stopping: false,
      stopTimer: null,
      stopToken: 0,
      actionBusy: false,
      actionTimer: null,
      stoppedFrom: chatInit.stoppedFrom,
      openSteps: new Set(),
      openResolved: false,
      openFailure: false,
      openChecks: false,
      openOutcomeFiles: false,
      extraCount: 0,
    },
    homeDesktop: {
      userCollapsed: initialState === "collapsed",
      activeSession: null,
      expanded: { larness: true, site: false, widget: false },
    },
    collab: {
      panel: "files",
      focus: false,
      wsExpanded: false,
      userCollapsed: initialState === "nav-collapsed",
      activeFile: "src/features/auth/LoginPage.tsx",
      tabs: ["src/features/auth/LoginPage.tsx", "src/features/auth/LoginForm.tsx"],
      activeDiff: "src/features/auth/LoginPage.tsx",
      treeOpen: {
        src: true,
        "src/features": true,
        "src/features/auth": true,
        "src/features/session": false,
        "src/components": true,
        "src/styles": true,
        "src/theme": true,
      },
      convWidth: null,
      layout: "split",
      navPref: initialState === "nav-collapsed" ? "collapsed" : null,
      treePref: null,
      treeFloating: initialState === "tree" || q.get("tree") === "1",
      viewMode: initialState === "view-workspace" ? "workspace" : "conversation",
      userSplitRequested: false,
      editing: false,
      editDrafts: {},
      editDraftPath: null,
      savedOverrides: {},
      dirty: {},
      savedDraft: "",
      editorScroll: {},
      chatScroll: 0,
    },
    workspace: {
      tab: "files",
      sub: "",
      dirPath: "src/features/auth",
      activeFile: "src/features/auth/LoginPage.tsx",
      openFiles: ["src/features/auth/LoginPage.tsx", "src/features/auth/LoginForm.tsx"],
      dirty: {},
      savedOverrides: {},
      editDraft: null,
      editDraftPath: null,
      search: "",
      searchOpen: false,
      transferPaused: false,
      transfers: null,
      transferTimer: null,
      gitSub: "changes",
      gitDiff: null,
      gitStaged: null,
      gitChanges: null,
      terminalId: "t1",
      terminalFullscreen: false,
      terminalLandscape: false,
      terminalKeyboard: false,
      terminalDisconnected: false,
      terminalExited: false,
      terminalInput: "pnpm lint",
      terminalBusy: false,
      terminalLogs: {},
      terminalHistoryIdx: -1,
      serviceId: "svc-auth",
      previewServiceId: "svc-auth",
      previewFullscreen: false,
      previewUnavailable: false,
      previewLoading: false,
      logFollow: true,
      openSheet: null,
      confirm: null,
      scroll: {},
      activeTabFocus: null,
    },
    settings: {
      view: "root",
      scroll: 0,
      openSheet: null,
      webSwitch: true,
      returnRow: null,
      connectionId: null,
      returnConn: null,
      secretDraft: "",
      testState: {},
      connections: null,
      addDraft: { provider: "DeepSeek", alias: "", secret: "" },
      newModelName: "",
      busy: false,
    },
    automation: {
      view: "list",
      activeId: null,
      runId: null,
      busy: false,
      draft: null,
      returnScroll: 0,
      lastCreated: null,
    },
    ops: {
      view: "list",
      activeId: null,
      follow: true,
      busy: false,
      confirm: null,
      scroll: 0,
      lastAction: null,
    },
  };
  S.settings.connections = JSON.parse(JSON.stringify(D.management.connections));

  // URL params for collab
  if (initialScreen === "collab") {
    const paramPanel =
      q.get("panel") ||
      (["files", "git", "terminal", "preview"].includes(initialState) ? initialState : "files");
    S.collab.panel = pickParam(paramPanel, ["files", "git", "terminal", "preview"], "files");
    if (q.get("focus") === "1" || initialState === "focus") S.collab.focus = true;
    if (q.get("mode") === "expand" || initialState === "expand") S.collab.wsExpanded = true;
    if (q.get("tree") === "1") S.collab.treeFloating = true;
    if (q.get("view") === "workspace" || initialState === "view-workspace")
      S.collab.viewMode = "workspace";
    if (initialState === "tree") S.collab.treeFloating = true;
    if (q.get("activeFile")) {
      const af = q.get("activeFile");
      if (D.files[af] || D.changedFiles.some((f) => f.path === af)) {
        S.collab.activeFile = af;
        if (!S.collab.tabs.includes(af)) S.collab.tabs.unshift(af);
      }
    }
    if (q.get("diffFile")) {
      const df = q.get("diffFile");
      if (D.changedFiles.some((f) => f.path === df)) S.collab.activeDiff = df;
    }
  }
  if (initialScreen === "workspace") {
    S.workspace.tab = pickParam(initialTab || initialState, WORKSPACE_TABS, "files");
    S.workspace.sub = WORKSPACE_STATES.includes(initialState) ? initialState : "";
    if (initialState === "file" || initialState === "edit") {
      S.workspace.tab = "files";
      S.workspace.sub = initialState;
    }
    if (initialState === "diff") {
      S.workspace.tab = "git";
      S.workspace.gitDiff = "src/features/auth/LoginPage.tsx";
      S.workspace.gitSub = "changes";
    }
    if (initialState === "history") {
      S.workspace.tab = "git";
      S.workspace.gitSub = "history";
    }
    if (
      [
        "terminal-fullscreen",
        "terminal-landscape",
        "terminal-keyboard",
        "terminal-disconnected",
        "terminal-exited",
      ].includes(initialState)
    ) {
      S.workspace.tab = "terminal";
      if (initialState === "terminal-fullscreen") S.workspace.terminalFullscreen = true;
      if (initialState === "terminal-landscape") S.workspace.terminalLandscape = true;
      if (initialState === "terminal-keyboard") S.workspace.terminalKeyboard = true;
      if (initialState === "terminal-disconnected") S.workspace.terminalDisconnected = true;
      if (initialState === "terminal-exited") {
        S.workspace.terminalExited = true;
        S.workspace.terminalId = "t3";
      }
      S.workspace.sub = initialState;
    }
    if (initialState === "preview-page" || initialState === "preview-unavailable") {
      S.workspace.tab = "preview";
      S.workspace.previewServiceId =
        initialState === "preview-unavailable" ? "svc-story" : "svc-auth";
      S.workspace.previewUnavailable = initialState === "preview-unavailable";
      S.workspace.sub = initialState;
    }
    if (
      initialState === "service-detail" ||
      initialState === "service-logs" ||
      initialState === "services"
    ) {
      S.workspace.tab = "services";
      S.workspace.serviceId = q.get("service") || "svc-auth";
      S.workspace.sub =
        initialState === "service-detail"
          ? "detail"
          : initialState === "service-logs"
            ? "logs"
            : "";
    }
    if (initialState === "diff" && q.get("tab") === "staged") {
      S.workspace.gitSub = "staged";
    }
    if (q.get("tab") === "staged" || q.get("tab") === "history") {
      S.workspace.tab = "git";
      S.workspace.gitSub = q.get("tab");
    }
  }
  if (initialScreen === "settings") {
    S.settings.view = pickParam(initialState, SETTINGS_PAGES, "root");
    if (initialState === "appearance") {
      // 桌面端外观是左侧导航直接进入的一级页面；移动端保留 Bottom Sheet。
      if (window.innerWidth >= 900) {
        S.settings.view = "appearance";
      } else {
        S.settings.view = "root";
        S.settings.openSheet = "appearance";
      }
    } else if (initialState === "logout") {
      S.settings.view = "root";
      S.settings.openSheet = "logout";
    }
    if (S.settings.view === "models-empty") {
      S.settings.connections = [];
      S.settings.view = "models";
    }
    if (q.get("connection")) {
      S.settings.connectionId = q.get("connection");
      if (S.settings.view === "root") S.settings.view = "connection";
    }
    if (initialState === "connection") {
      S.settings.view = "connection";
      S.settings.connectionId = q.get("connection") || "deepseek-team";
    }
    if (initialState === "edit-connection") {
      S.settings.view = "connection";
      S.settings.connectionId = q.get("connection") || "deepseek-personal";
      S.settings.openSheet = "edit-connection";
    }
    if (initialState === "replace-key") {
      S.settings.view = "connection";
      S.settings.connectionId = q.get("connection") || "deepseek-team";
      S.settings.openSheet = "replace-key";
    }
    if (initialState === "delete-connection") {
      S.settings.view = "connection";
      S.settings.connectionId = q.get("connection") || "openai-backup";
    }
    if (initialState === "add-model") {
      S.settings.view = "add-model";
    }
  }
  if (initialScreen === "automation") {
    const initialTask = q.get("task") || null;
    if (initialState === "edit") {
      // Editing requires an explicit task id; never fall back to another task.
      S.automation.activeId = initialTask;
    } else if (initialState === "create") {
      S.automation.activeId = initialTask || "nightly-test";
    } else {
      S.automation.activeId =
        initialTask ||
        (initialState && initialState !== "detail" && initialState !== "list"
          ? initialState
          : "nightly-test");
    }
    S.automation.runId = q.get("run") || null;
    if (["detail", "edit", "create"].includes(initialState)) {
      S.automation.view = initialState;
      if (initialState === "create") S.automation.draft = newAutomationCreateDraft(false);
    } else if (initialState === "failed") {
      S.automation.view = "detail";
      S.automation.activeId = "nightly-test";
      S.automation.runId = "r3";
    } else if (initialState === "list") {
      S.automation.view = "list";
    } else if (initialState) {
      S.automation.view = "detail";
    } else {
      S.automation.view = "list";
    }
  }
  if (initialScreen === "ops") {
    S.ops.activeId =
      q.get("app") ||
      (initialState && !["detail", "logs", "confirm"].includes(initialState)
        ? initialState
        : "larness-web");
    if (initialState === "logs") S.ops.view = "logs";
    else if (initialState === "detail" || initialState === "confirm") S.ops.view = "detail";
    else if (initialState && D.management.opsApps.some((a) => a.id === initialState))
      S.ops.view = "detail";
    else S.ops.view = "list";
  }
  if (initialScreen === "home-mobile" && initialState === "keyboard") {
    S.homeMobile.keyboard = true;
  }
  const initialAnswer = q.get("answer");
  if (initialAnswer && D.question.options.some((o) => o.id === initialAnswer)) {
    const opt = D.question.options.find((o) => o.id === initialAnswer);
    S.chat.answerId = opt.id;
    S.chat.answerLabel = opt.label;
    const idx = D.question.options.findIndex((o) => o.id === opt.id);
    if (["question", "deferred"].includes(S.chat.phase)) S.chat.selection = idx;
  }

  // Restore in-tab navigation state (drafts, tabs, layout prefs, unsaved edits) without persisting secrets.
  function saveNavState() {
    try {
      const data = {
        sessionId: D.scenario.id,
        drafts: S.drafts,
        composer: {
          ...S.composer,
          attachments: (S.composer.attachments || []).map((a) => ({
            id: a.id,
            name: a.name,
            meta: a.meta,
          })),
        },
        routeScroll: { ...S.routeScroll },
        chat: {
          phase: S.chat.phase,
          stoppedFrom: S.chat.stoppedFrom,
          answerId: S.chat.answerId,
          answerLabel: S.chat.answerLabel,
          scrollTop: (() => {
            const sc = qs("#chat-scroll");
            return sc && S.screen === "chat" ? sc.scrollTop : S.chat.scrollTop || 0;
          })(),
        },
        collab: {
          panel: S.collab.panel,
          activeFile: S.collab.activeFile,
          tabs: S.collab.tabs,
          activeDiff: S.collab.activeDiff,
          convWidth: S.collab.convWidth,
          userCollapsed: S.collab.userCollapsed,
          dirty: S.collab.dirty,
        },
        workspace: {
          tab: S.workspace.tab,
          sub: S.workspace.sub,
          dirPath: S.workspace.dirPath,
          activeFile: S.workspace.activeFile,
          openFiles: S.workspace.openFiles,
          dirty: S.workspace.dirty,
          savedDrafts: S.workspace.savedDrafts,
          editDraft: S.workspace.editDraft,
          editDraftPath: S.workspace.editDraftPath,
          savedOverrides: S.workspace.savedOverrides,
          search: S.workspace.search,
          gitSub: S.workspace.gitSub,
          gitDiff: S.workspace.gitDiff,
          terminalId: S.workspace.terminalId,
          serviceId: S.workspace.serviceId,
          previewServiceId: S.workspace.previewServiceId,
          scroll: S.workspace.scroll,
        },
      };
      sessionStorage.setItem("larness-v31-nav", JSON.stringify(data));
    } catch {}
  }
  if (q.get("resume") === "1") {
    try {
      const raw = sessionStorage.getItem("larness-v31-nav");
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.drafts) Object.assign(S.drafts, saved.drafts);
        if (saved.composer)
          Object.assign(S.composer, saved.composer, { attachments: S.composer.attachments });
        if (saved.routeScroll) Object.assign(S.routeScroll, saved.routeScroll);
        if (saved.collab && initialScreen === "collab") Object.assign(S.collab, saved.collab);
        if (saved.workspace && initialScreen === "workspace") {
          Object.assign(S.workspace, saved.workspace);
          if (initialTab) S.workspace.tab = pickParam(initialTab, WORKSPACE_TABS, S.workspace.tab);
        }
        if (saved.chat && initialScreen === "chat") {
          if (!q.get("state")) {
            S.chat.phase = saved.chat.phase || S.chat.phase;
            S.chat.stoppedFrom = saved.chat.stoppedFrom || S.chat.stoppedFrom;
          }
          if (saved.chat.answerId) {
            S.chat.answerId = saved.chat.answerId;
            S.chat.answerLabel = saved.chat.answerLabel || S.chat.answerLabel;
          }
          S.chat.resumeScrollTop = saved.chat.scrollTop || 0;
          S.chat.resumeScrollPending = true;
        }
      }
    } catch {}
  }

  /* ---------------- Small helpers ---------------- */

  function focusEl(el) {
    if (!el || typeof el.focus !== "function") return;
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
  }
  function qs(sel, root = app) {
    return root ? root.querySelector(sel) : null;
  }
  function qsa(sel, root = app) {
    return root ? Array.from(root.querySelectorAll(sel)) : [];
  }
  function escapeSelector(v) {
    if (window.CSS && CSS.escape) return CSS.escape(v);
    return String(v).replace(/["\\]/g, "\\$&");
  }
  /* ---------------- Unified navigation, history and context restore ---------------- */

  let navStack = [];
  let currentRoute = null;

  function workspaceSubFromState(state, tab) {
    if (!state) return "";
    if (state === "services") return "";
    if (state === "service-detail" || state === "detail") return tab === "services" ? "detail" : "";
    if (state === "service-logs" || state === "logs") return tab === "services" ? "logs" : "";
    if (state === "search" || state === "diff" || state === "history") return "";
    if (/^terminal-/.test(state)) return "";
    return WORKSPACE_STATES.includes(state) ? state : "";
  }

  function routeFromLegacy(screen, opts = {}) {
    const state = opts.state || "";
    if (screen === "settings") {
      let view = pickParam(state, SETTINGS_PAGES, "root");
      if (["replace-key", "edit-connection", "delete-connection"].includes(state))
        view = "connection";
      if (state === "models-empty" || state === "logout") view = "root";
      if (state === "appearance" && window.innerWidth < 900) view = "root";
      const connection =
        opts.connection ||
        (state === "replace-key" || state === "edit-connection"
          ? "deepseek-team"
          : state === "delete-connection"
            ? "openai-backup"
            : undefined);
      return {
        screen: "settings",
        view,
        connection: connection || undefined,
        from: opts.from || undefined,
      };
    }
    if (screen === "automation") {
      let view =
        opts.state === "failed"
          ? "detail"
          : pickParam(opts.state, ["list", "detail", "edit", "create"], "list");
      let task = opts.task;
      let run = opts.run;
      if (!task && opts.state === "failed") task = "nightly-test";
      if (
        !task &&
        opts.state &&
        !["list", "detail", "edit", "create", "failed"].includes(opts.state)
      )
        task = opts.state;
      if (!task && view !== "list") task = S.automation.activeId || "nightly-test";
      if (opts.state === "failed") run = run || "r3";
      return {
        screen: "automation",
        view,
        task: task || undefined,
        run: run || undefined,
        from: opts.from || undefined,
      };
    }
    if (screen === "ops") {
      let view =
        opts.state === "logs"
          ? "logs"
          : opts.state === "detail" || opts.state === "confirm"
            ? "detail"
            : "list";
      let app = opts.app;
      if (!app && opts.state && !["list", "detail", "logs", "confirm"].includes(opts.state))
        app = opts.state;
      if (app && !D.management.opsApps.some((a) => a.id === app)) app = undefined;
      if (!app && view !== "list") app = S.ops.activeId || "larness-web";
      return { screen: "ops", view, app: app || undefined, from: opts.from || undefined };
    }
    if (screen === "chat")
      return { screen: "chat", state: opts.state || S.chat.phase, from: opts.from || undefined };
    if (screen === "workspace") {
      const tab = pickParam(
        opts.tab || (state && WORKSPACE_TABS.includes(state) ? state : ""),
        WORKSPACE_TABS,
        S.workspace.tab || "files",
      );
      const sub =
        opts.state && !WORKSPACE_TABS.includes(opts.state)
          ? workspaceSubFromState(opts.state, tab)
          : "";
      return { screen: "workspace", tab, sub, from: opts.from || undefined };
    }
    if (screen === "home-mobile")
      return {
        screen: "home-mobile",
        state: opts.state || undefined,
        from: opts.from || undefined,
      };
    if (screen === "login")
      return { screen: "login", state: opts.state || undefined, from: opts.from || undefined };
    if (screen === "collab")
      return { screen: "collab", panel: opts.panel || undefined, from: opts.from || undefined };
    return { screen, from: opts.from || undefined };
  }

  function routeToUrl(route, opts = {}) {
    const base = location.href.split("?")[0].split("#")[0];
    const params = new URLSearchParams();
    const screen = route.screen || "chat";
    params.set("screen", screen);
    const theme = opts.theme || S.theme;
    if (theme === "dark") params.set("theme", "dark");
    if (embed) params.set("embed", "1");
    if (simSafe) params.set("safe", "1");
    if (screen === "settings") {
      const view = route.view || "root";
      if (view !== "root") params.set("state", view);
      if (route.connection) params.set("connection", route.connection);
    } else if (screen === "automation") {
      const view = route.view || "list";
      if (view !== "list") params.set("state", view);
      if (route.task) params.set("task", route.task);
      if (route.run) params.set("run", route.run);
    } else if (screen === "ops") {
      const view = route.view || "list";
      if (view !== "list") params.set("state", view);
      if (route.app) params.set("app", route.app);
    } else if (screen === "chat") {
      const st = route.state || chatStateParam();
      if (st && st !== "running") params.set("state", st);
      if (route.keyboard) params.set("state", "keyboard");
    } else if (screen === "home-mobile" || screen === "login") {
      if (route.state) params.set("state", route.state);
    } else if (screen === "workspace") {
      if (route.tab) params.set("tab", route.tab);
      if (route.sub) params.set("state", route.sub);
    } else if (screen === "collab") {
      if (route.panel) params.set("panel", route.panel);
    }
    if (route.from) params.set("from", route.from);
    if (opts.resume !== false && !embed) params.set("resume", "1");
    return `${base}?${params.toString()}`;
  }

  function protoUrl(screen, opts = {}) {
    const route = routeFromLegacy(screen, opts);
    if (opts.theme) route.theme = opts.theme;
    return routeToUrl(route, { theme: opts.theme || S.theme, resume: opts.resume });
  }

  function snapshotRoute() {
    if (S.screen === "settings") {
      const view =
        SETTINGS_PAGES.includes(S.settings.view) &&
        !["logout", "models-empty"].includes(S.settings.view)
          ? S.settings.view
          : "root";
      const route = { screen: "settings", view };
      if ((view === "connection" || view === "add-model") && S.settings.connectionId)
        route.connection = S.settings.connectionId;
      return route;
    }
    if (S.screen === "automation") {
      const route = { screen: "automation", view: S.automation.view || "list" };
      if (S.automation.activeId) route.task = S.automation.activeId;
      if (route.view === "detail" && S.automation.runId) route.run = S.automation.runId;
      return route;
    }
    if (S.screen === "ops") {
      const route = {
        screen: "ops",
        view: S.ops.view === "logs" ? "logs" : S.ops.view === "detail" ? "detail" : "list",
      };
      if (S.ops.activeId) route.app = S.ops.activeId;
      return route;
    }
    if (S.screen === "workspace")
      return { screen: "workspace", tab: S.workspace.tab, sub: S.workspace.sub || "" };
    if (S.screen === "chat") return { screen: "chat", state: chatStateParam() };
    if (S.screen === "home-mobile")
      return {
        screen: "home-mobile",
        state: S.homeMobile.keyboard ? "keyboard" : S.homeMobile.composing ? "composing" : "",
      };
    if (S.screen === "collab") return { screen: "collab", panel: S.collab.panel };
    return { screen: S.screen };
  }

  function routeKey(route) {
    if (!route) return "";
    if (route.screen === "settings")
      return `settings:${route.view || "root"}${route.connection ? ":" + route.connection : ""}`;
    if (route.screen === "automation")
      return `automation:${route.view || "list"}:${route.task || ""}:${route.run || ""}`;
    if (route.screen === "ops") return `ops:${route.view || "list"}:${route.app || ""}`;
    if (route.screen === "workspace") return `workspace:${route.tab || ""}:${route.sub || ""}`;
    if (route.screen === "home-mobile") return "home-mobile";
    if (route.screen === "chat") return "chat";
    if (route.screen === "collab") return "collab";
    return route.screen || "";
  }

  function wsScrollKey() {
    const w = S.workspace;
    return `${w.tab}:${w.sub}:${w.tab === "files" ? w.dirPath : ""}:${w.tab === "files" ? wsActiveFilePath() : ""}:${w.tab === "git" ? w.gitSub : ""}`;
  }

  function captureRouteState() {
    if (!S.screen) return;
    const ta = qs(".composer-input");
    if (ta) S.drafts[currentDraftKey()] = ta.value;
    const key = routeKey(snapshotRoute());
    if (S.screen === "chat") {
      const sc = qs("#chat-scroll");
      if (sc) {
        S.chat.scrollTop = sc.scrollTop;
        S.routeScroll.chat = sc.scrollTop;
      }
      S.routeScroll[key] = S.chat.scrollTop || 0;
      return;
    }
    if (S.screen === "workspace") {
      const body = qs("#mws-body");
      if (body) S.workspace.scroll[wsScrollKey()] = body.scrollTop;
      return;
    }
    if (S.screen === "home-desktop") {
      const panel = qs(".d-home-panel");
      if (panel) S.routeScroll[key] = panel.scrollTop;
      return;
    }
    if (S.screen === "collab") {
      const sc = qs("#collab-chat-scroll");
      if (sc) S.routeScroll[key] = sc.scrollTop;
      return;
    }
    const sc = qs("#manage-scroll");
    if (sc) {
      S.routeScroll[key] = sc.scrollTop;
      if (S.screen === "automation" && S.automation.view === "list")
        S.manageScrollPos.autoList = sc.scrollTop;
      if (S.screen === "ops" && S.ops.view === "list") S.manageScrollPos.opsList = sc.scrollTop;
    }
  }

  function setChatStateFromParam(state) {
    if (!state) return;
    cancelStop();
    removeReconnectBanner();
    S.chat.openSteps.clear();
    S.chat.openResolved = false;
    S.chat.openFailure = false;
    S.chat.openChecks = false;
    S.chat.openOutcomeFiles = false;
    S.chat.stopping = false;
    S.chat.actionBusy = false;
    if (CHAT_STATE_MAP[state]) {
      S.chat.phase = CHAT_STATE_MAP[state][0];
      S.chat.stoppedFrom = CHAT_STATE_MAP[state][1];
    } else {
      S.chat.phase = pickParam(state === "recovered" ? "completed" : state, CHAT_PHASES, "running");
      S.chat.stoppedFrom = "approval";
    }
    if (S.chat.phase === "question" || S.chat.phase === "deferred") {
      S.chat.selection = null;
      S.chat.deferredSelection = null;
      S.chat.answered = false;
      S.chat.answerId = null;
    } else {
      S.chat.answered = true;
      S.chat.answerId = S.chat.answerId || "keep";
    }
  }

  function applyRoute(route, opts = {}) {
    const targetKey = routeKey(route);
    captureRouteState();
    if (activeOverlay) closeActiveOverlay(false);
    const prevScreen = S.screen;
    if (route.screen === "settings") {
      S.screen = "settings";
      const nextView = route.view || "root";
      if (nextView === "appearance" && window.innerWidth < 900) {
        S.settings.view = "root";
        S.settings.openSheet = "appearance";
      } else {
        S.settings.view =
          SETTINGS_PAGES.includes(nextView) && !["logout", "models-empty"].includes(nextView)
            ? nextView
            : "root";
        S.settings.openSheet = null;
      }
      if (route.connection) S.settings.connectionId = route.connection;
      if (S.settings.view !== "root") S.settings.returnRow = S.settings.view;
      S.settings.activeNav = null;
    } else if (route.screen === "automation") {
      S.screen = "automation";
      const view = ["list", "detail", "edit", "create"].includes(route.view) ? route.view : "list";
      S.automation.view = view;
      if (route.task) S.automation.activeId = route.task;
      else if (view === "edit") S.automation.activeId = null;
      if (view !== "edit" && !S.automation.activeId) S.automation.activeId = "nightly-test";
      S.automation.runId = route.run || null;
      ensureAutomationRouteContext(route);
    } else if (route.screen === "ops") {
      S.screen = "ops";
      const view = route.view === "logs" ? "logs" : route.view === "detail" ? "detail" : "list";
      S.ops.view = view;
      if (route.app) S.ops.activeId = route.app;
      if (!S.ops.activeId) S.ops.activeId = "larness-web";
      S.ops.confirm = null;
    } else if (route.screen === "chat") {
      S.screen = "chat";
      if (opts.resetChatState && route.chatState) setChatStateFromParam(route.chatState);
    } else if (route.screen === "workspace") {
      S.screen = "workspace";
      if (route.tab)
        S.workspace.tab = pickParam(route.tab, WORKSPACE_TABS, S.workspace.tab || "files");
      if (route.sub !== undefined) S.workspace.sub = route.sub || "";
      S.workspace.activeTabFocus = null;
    } else if (route.screen === "home-mobile") {
      S.screen = "home-mobile";
      if (opts.resetHomeState && route.homeState) S.homeMobile[route.homeState] = true;
    } else {
      S.screen = route.screen;
    }
    if (S.screen === "chat" && !opts.initial && prevScreen !== "chat") {
      const saved = S.routeScroll.chat != null ? S.routeScroll.chat : 0;
      S.chat.resumeScrollTop = saved;
      S.chat.resumeScrollPending = true;
      S.chat.scrollMode = "";
    }
    currentRoute = route;
    applyRootAttrs();
    mountScreen();
    if (["settings", "automation", "ops"].includes(S.screen)) {
      const sc = qs("#manage-scroll");
      if (sc) sc.scrollTop = S.routeScroll[targetKey] || 0;
    }
    syncToolbar();
  }

  function navigateToRoute(route, opts = {}) {
    if (!route) return;
    const cur = snapshotRoute();
    if (!opts.replace && !opts.force && routeKey(cur) === routeKey(route)) {
      if (activeOverlay) closeActiveOverlay(false);
      return;
    }
    captureRouteState();
    saveNavState();
    if (opts.replace) {
      navStack = navStack.length ? [...navStack.slice(0, -1), route] : [route];
      history.replaceState({ __larness: true, route, stack: navStack }, "", routeToUrl(route));
    } else {
      const latest = snapshotRoute();
      if (navStack.length) navStack[navStack.length - 1] = latest;
      else navStack = [latest];
      history.replaceState(
        { __larness: true, route: latest, stack: navStack },
        "",
        routeToUrl(latest),
      );
      navStack = [...navStack, route];
      history.pushState({ __larness: true, route, stack: navStack }, "", routeToUrl(route));
    }
    applyRoute(route);
  }

  function syncCurrentHistoryRoute() {
    const route = snapshotRoute();
    currentRoute = route;
    if (!navStack.length) navStack = [route];
    else navStack[navStack.length - 1] = route;
    try {
      history.replaceState({ __larness: true, route, stack: navStack }, "", routeToUrl(route));
    } catch {}
  }

  function defaultBackRoute() {
    if (S.screen === "settings") {
      const v = S.settings.view;
      if (v === "connection" || v === "add-model") return { screen: "settings", view: "models" };
      if (["appearance", "models", "web", "memory", "session", "about"].includes(v))
        return { screen: "settings", view: "root" };
      return manageBackInfo().route || { screen: "settings", view: "root" };
    }
    if (S.screen === "automation") {
      const a = S.automation;
      if (a.view === "detail")
        return { screen: "automation", view: "list", task: a.activeId || undefined };
      if (a.view === "edit")
        return { screen: "automation", view: "detail", task: a.activeId || undefined };
      if (a.view === "create")
        return { screen: "automation", view: "list", task: a.activeId || undefined };
      return manageBackInfo().route;
    }
    if (S.screen === "ops") {
      const o = S.ops;
      if (o.view === "logs") return { screen: "ops", view: "detail", app: o.activeId || undefined };
      if (o.view === "detail") return { screen: "ops", view: "list", app: o.activeId || undefined };
      return manageBackInfo().route;
    }
    return manageBackInfo().route;
  }

  function goBackTo(fallbackRoute) {
    if (navStack.length > 1) {
      history.back();
      return;
    }
    if (fallbackRoute) navigateToRoute(fallbackRoute, { replace: true, force: true });
  }

  function goScreen(screen, opts = {}) {
    const route = routeFromLegacy(screen, opts);
    if (route.screen === "chat" && opts.chatResetState) {
      setChatStateFromParam(opts.state || "");
      navigateToRoute(route, { replace: !!opts.replace, force: true });
      return;
    }
    navigateToRoute(route, { replace: !!opts.replace });
  }
  function chatStateParam() {
    const p = S.chat.phase;
    if (p === "stopped") return `stopped-${S.chat.stoppedFrom || "approval"}`;
    return [
      "question",
      "deferred",
      "approval",
      "failed",
      "completed",
      "reconnecting",
      "running",
    ].includes(p)
      ? p
      : "running";
  }
  function isMobileInput() {
    return (
      S.screen !== "home-desktop" &&
      S.screen !== "collab" &&
      S.screen !== "automation" &&
      S.screen !== "ops" &&
      S.screen !== "settings"
    );
  }
  function currentProject() {
    return D.projects.find((p) => p.id === S.composer.project) || D.projects[0];
  }
  function currentModel() {
    return D.models.find((m) => m.id === S.composer.model) || D.models[0];
  }
  function currentThinking() {
    return D.thinkingLevels.find((t) => t.id === S.composer.thinking) || D.thinkingLevels[1];
  }
  function currentPolicy() {
    return D.policies.find((p) => p.id === S.composer.policy) || D.policies[2];
  }
  function modelShort(model) {
    return model.id === "deepseek" ? "DeepSeek" : "V4.1 Flash";
  }
  function policyShort(policy) {
    return policy.id === "standard"
      ? "标准"
      : policy.id === "strict"
        ? "严格"
        : policy.id === "readonly"
          ? "只读"
          : "完全自主";
  }

  /* ---------------- Automation schedule model (single source of truth) ---------------- */

  // Prototype virtual clock: 周三 10:00. All fixture next-run labels are derived from schedules, never task IDs.
  const AUTO_NOW = { day: 3, minutes: 10 * 60 };
  const AUTO_WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const AUTO_RECALCULATE = "待重新计算";
  const AUTO_SCHEDULE_HINT = "请输入有效的运行计划，例如每天 09:00。";
  const AUTO_SCHEDULE_INVALID_TIME = "时间无效，请输入 00:00 至 23:59 之间的时间。";

  // Strictly validate a trailing HH:MM fragment (used by complex expressions too).
  function autoScheduleClockIssue(hourText, minuteText) {
    const h = Number(hourText);
    const m = Number(minuteText);
    if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59)
      return true;
    return false;
  }

  function validateCronField(field, min, max) {
    if (!field) return false;
    const items = field.split(",");
    if (items.some((item) => !item)) return false;
    for (const item of items) {
      const m = item.match(/^(\*|(\d+)(?:-(\d+))?)(?:\/(\d+))?$/);
      if (!m) return false;
      const base = m[1];
      if (base !== "*") {
        const start = Number(m[2]);
        if (!Number.isInteger(start) || start < min || start > max) return false;
        if (m[3] !== undefined) {
          const end = Number(m[3]);
          if (!Number.isInteger(end) || end < min || end > max || end < start) return false;
        }
      }
      if (m[4] !== undefined) {
        const step = Number(m[4]);
        if (!Number.isInteger(step) || step <= 0) return false;
      }
    }
    return true;
  }

  function validateCronExpression(raw) {
    const parts = raw.split(" ");
    if (parts.length !== 5) return false;
    if (!parts.every((p) => /^[\d*,\/-]+$/.test(p))) return false;
    const ranges = [
      [0, 59],
      [0, 23],
      [1, 31],
      [1, 12],
      [0, 7],
    ];
    return parts.every((p, i) => validateCronField(p, ranges[i][0], ranges[i][1]));
  }

  // Inspect legal but unsupported complex expressions (monthly, multiple weekdays,
  // weekday ranges, positive intervals, standard 5-field numeric cron).
  // Returns { status: "valid" | "invalid" | "invalid-time" | "none" }.
  function inspectComplexSchedule(raw) {
    let m = raw.match(/^每月\s*(\d{1,2})\s*[日号]?\s*(\d{1,2}):(\d{2})$/);
    if (m) {
      const day = Number(m[1]);
      if (day < 1 || day > 31) return { status: "invalid" };
      if (autoScheduleClockIssue(m[2], m[3])) return { status: "invalid-time" };
      return { status: "valid" };
    }
    if (
      /^每周[一二三四五六日天](?:(?:\s*[、,，和及]\s*|\s+)(?:周)?[一二三四五六日天])+\s*\d{1,2}:\d{2}$/.test(
        raw,
      )
    ) {
      const t = raw.match(/(\d{1,2}):(\d{2})$/);
      if (t && autoScheduleClockIssue(t[1], t[2])) return { status: "invalid-time" };
      return { status: "valid" };
    }
    if (
      /^每周[一二三四五六日天]\s*[至到~\-]\s*(?:周)?[一二三四五六日天]\s*\d{1,2}:\d{2}$/.test(raw)
    ) {
      const t = raw.match(/(\d{1,2}):(\d{2})$/);
      if (t && autoScheduleClockIssue(t[1], t[2])) return { status: "invalid-time" };
      return { status: "valid" };
    }
    m = raw.match(
      /^每\s*(?:(\d+(?:\.\d+)?)|(半))\s*(?:分钟|小时|天|周|个月|月)(?:\s*(\d{1,2}):(\d{2}))?$/,
    );
    if (m) {
      if (!m[2]) {
        const value = Number(m[1]);
        if (!Number.isFinite(value) || value <= 0) return { status: "invalid" };
      }
      if (m[3] !== undefined && autoScheduleClockIssue(m[3], m[4]))
        return { status: "invalid-time" };
      return { status: "valid" };
    }
    if (/^每小时$/.test(raw)) return { status: "valid" };
    if (raw.split(" ").length === 5 && validateCronExpression(raw)) return { status: "valid" };
    return { status: "none" };
  }

  function isSupportedComplexSchedule(raw) {
    return inspectComplexSchedule(raw).status === "valid";
  }

  // Four explicit outcomes: valid supported schedule / invalid time / malformed format /
  // unsupported complex expression that is still legal to store and shows 待重新计算.
  function classifyAutomationSchedule(schedule) {
    const raw = String(schedule == null ? "" : schedule)
      .trim()
      .replace(/\s+/g, " ");
    if (!raw) return { status: "empty", message: AUTO_SCHEDULE_HINT };
    const supported = [
      ["daily", /^每天\s*(\d{1,2}):(\d{2})$/],
      ["weekday", /^工作日\s*(\d{1,2}):(\d{2})$/],
      ["weekly", /^每周([一二三四五六日天])\s*(\d{1,2}):(\d{2})$/],
    ];
    for (const [kind, re] of supported) {
      const m = raw.match(re);
      if (!m) continue;
      if (kind === "weekly") {
        if (autoScheduleClockIssue(m[2], m[3]))
          return { status: "invalid-time", message: AUTO_SCHEDULE_INVALID_TIME };
        const map = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0 };
        return {
          status: "valid",
          kind: "weekly",
          day: map[m[1]],
          minutes: Number(m[2]) * 60 + Number(m[3]),
        };
      }
      if (autoScheduleClockIssue(m[1], m[2]))
        return { status: "invalid-time", message: AUTO_SCHEDULE_INVALID_TIME };
      return { status: "valid", kind, minutes: Number(m[1]) * 60 + Number(m[2]) };
    }
    const complex = inspectComplexSchedule(raw);
    if (complex.status === "valid") return { status: "unsupported", message: "" };
    if (complex.status === "invalid-time")
      return { status: "invalid-time", message: AUTO_SCHEDULE_INVALID_TIME };
    // A near-miss of a supported form, an illegal complex expression (zero interval,
    // out-of-range cron field, zero step, empty list item) or unknown text is rejected.
    return { status: "format-error", message: AUTO_SCHEDULE_HINT };
  }

  function parseAutomationSchedule(schedule) {
    const parsed = classifyAutomationSchedule(schedule);
    if (parsed.status !== "valid") return null;
    return { kind: parsed.kind, day: parsed.day, minutes: parsed.minutes };
  }

  function formatScheduleClock(minutes) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  function computeNextRun(schedule) {
    const parsed = parseAutomationSchedule(schedule);
    if (!parsed) return AUTO_RECALCULATE;
    if (!Number.isFinite(parsed.minutes) || parsed.minutes < 0 || parsed.minutes >= 24 * 60)
      return AUTO_RECALCULATE;
    const clock = formatScheduleClock(parsed.minutes);
    if (parsed.kind === "daily") {
      const label = parsed.minutes > AUTO_NOW.minutes ? "今天" : "明天";
      return `${label} ${clock}`;
    }
    if (parsed.kind === "weekday") {
      for (let offset = 0; offset <= 7; offset++) {
        const day = (AUTO_NOW.day + offset) % 7;
        if (day === 0 || day === 6) continue;
        if (offset === 0 && parsed.minutes <= AUTO_NOW.minutes) continue;
        const label = offset === 0 ? "今天" : offset === 1 ? "明天" : AUTO_WEEKDAYS[day];
        return `${label} ${clock}`;
      }
      return AUTO_RECALCULATE;
    }
    if (parsed.kind === "weekly") {
      let offset = (parsed.day - AUTO_NOW.day + 7) % 7;
      if (offset === 0 && parsed.minutes <= AUTO_NOW.minutes) offset = 7;
      const label = offset === 0 ? "今天" : AUTO_WEEKDAYS[parsed.day];
      return `${label} ${clock}`;
    }
    return AUTO_RECALCULATE;
  }

  function automationNextRunLabel(task) {
    if (!task.enabled) return "暂停期间不执行";
    return computeNextRun(task.schedule);
  }

  function syncAutomationTask(task) {
    if (!task) return task;
    task.nextRun = task.enabled ? computeNextRun(task.schedule) : null;
    return task;
  }

  D.management.automations.forEach(syncAutomationTask);
  syncAutomationTask(D.management.newAutomation);

  /* ---------------- Toast ---------------- */

  let toastTimer = null;
  function injectToast() {
    const screen = qs(".screen");
    if (screen && !qs(".toast", screen)) {
      screen.insertAdjacentHTML(
        "beforeend",
        '<div class="toast" id="toast" role="status" aria-live="polite"></div>',
      );
    }
  }
  function showToast(msg) {
    const t = qs(".toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("is-on");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("is-on"), 2600);
  }

  /* ---------------- Overlay manager (focus trap, Esc, restore focus) ---------------- */

  let activeOverlay = null;

  function focusableIn(dialog) {
    if (!dialog) return [];
    return Array.from(
      dialog.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((el) => {
      if (el.hidden) return false;
      if (el.closest("[inert]")) return false;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
  }

  function openOverlay(opts) {
    const root = qs("#overlay-root");
    if (!root) return null;
    if (activeOverlay) closeActiveOverlay(false);
    const layer = document.createElement("div");
    layer.className = `overlay-layer ${opts.kind === "popover" ? "is-popover" : ""}`;
    layer.innerHTML = opts.html;
    root.appendChild(layer);
    const dialog = layer.querySelector(
      '[role="dialog"], [role="alertdialog"], .popover, .m-drawer, .bottom-sheet, .alert-card',
    );
    activeOverlay = {
      kind: opts.kind || "sheet",
      layer,
      dialog,
      returnFocus: opts.returnFocus || document.activeElement,
      onClose: opts.onClose || null,
    };
    let target = null;
    if (opts.initialFocus) target = dialog.querySelector(opts.initialFocus);
    if (!target) {
      target = dialog.querySelector("[data-autofocus]");
    }
    if (!target) {
      const items = focusableIn(dialog);
      target = items[0] || dialog;
    }
    if (target && !target.hasAttribute("tabindex") && target.tagName === "DIV")
      target.setAttribute("tabindex", "-1");
    focusEl(target);
    return activeOverlay;
  }

  function closeActiveOverlay(restoreFocus = true) {
    if (!activeOverlay) return;
    const { layer, returnFocus, onClose } = activeOverlay;
    activeOverlay = null;
    layer.remove();
    if (onClose) {
      try {
        onClose();
      } catch {}
    }
    if (restoreFocus && returnFocus && returnFocus.isConnected !== false) {
      focusEl(returnFocus);
    }
  }

  function trapTab(e) {
    if (!activeOverlay || !activeOverlay.dialog) return;
    const items = focusableIn(activeOverlay.dialog);
    if (!items.length) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (!activeOverlay.dialog.contains(active)) {
      e.preventDefault();
      focusEl(e.shiftKey ? last : first);
      return;
    }
    if (e.shiftKey && active === first) {
      e.preventDefault();
      focusEl(last);
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      focusEl(first);
    }
  }

  function scrimHTML() {
    return '<div class="scrim" data-action="scrim-close" aria-hidden="true"></div>';
  }

  function sheetHTML({ title, sub = "", body, cls = "", autofocusClose = true }) {
    return `${scrimHTML()}
      <div class="sheet-wrap">
        <div class="bottom-sheet ${cls}" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabindex="-1">
          <span class="sheet-grabber" aria-hidden="true"></span>
          <div class="sheet-head">
            <h2 id="sheet-title">${title}</h2>
            <button type="button" class="icon-btn sheet-close" data-action="close-overlay" aria-label="关闭" ${autofocusClose ? "data-autofocus" : ""}>${ic("x")}</button>
          </div>
          ${sub ? `<p class="sheet-sub">${sub}</p>` : ""}
          ${body}
        </div>
      </div>`;
  }

  function alertHTML({
    title,
    desc,
    confirmLabel,
    cancelLabel = "取消",
    confirmAction,
    danger = false,
  }) {
    return `${scrimHTML()}
      <div class="alert-wrap">
        <div class="alert-card" role="alertdialog" aria-modal="true" aria-labelledby="alert-title" aria-describedby="alert-desc" tabindex="-1">
          <h2 id="alert-title">${title}</h2>
          <p id="alert-desc">${desc}</p>
          <div class="alert-actions">
            <button type="button" class="btn ${danger ? "btn-danger" : "btn-graphite"}" data-action="${confirmAction}">${confirmLabel}</button>
            <button type="button" class="btn btn-quiet" data-action="close-overlay" data-autofocus>${cancelLabel}</button>
          </div>
        </div>
      </div>`;
  }

  function openPopover(trigger, html, opts = {}) {
    const screen = qs(".screen");
    if (!screen || !trigger) return;
    const overlay = openOverlay({
      kind: "popover",
      html: `<div class="popover" role="${opts.role || "menu"}" aria-label="${esc(opts.label || "菜单")}" tabindex="-1">${html}</div>`,
      returnFocus: trigger,
      initialFocus: opts.initialFocus || ".menu-item.is-selected, .menu-item",
    });
    if (!overlay) return;
    const pop = overlay.dialog;
    const sr = screen.getBoundingClientRect();
    const tr = trigger.getBoundingClientRect();
    const pr = pop.getBoundingClientRect();
    const margin = 8;
    let left;
    if (opts.align === "left") left = tr.left - sr.left;
    else left = tr.left - sr.left + tr.width / 2 - pr.width / 2;
    left = Math.max(margin, Math.min(left, sr.width - pr.width - margin));
    let top = tr.top - sr.top - pr.height - 8;
    if (top < margin) top = Math.min(sr.height - pr.height - margin, tr.bottom - sr.top + 8);
    if (opts.prefer === "below") {
      const below = tr.bottom - sr.top + 8;
      top = below + pr.height <= sr.height - margin ? below : tr.top - sr.top - pr.height - 8;
    }
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  // Outside click for popovers; sheets close through scrim / Esc / buttons.
  document.addEventListener(
    "pointerdown",
    (e) => {
      html.dataset.modality = "pointer";
      if (activeOverlay && activeOverlay.kind === "popover") {
        if (
          !e.target.closest ||
          (!e.target.closest(".popover") && !e.target.closest("[data-overlay-trigger]"))
        ) {
          closeActiveOverlay(false);
        }
      }
    },
    true,
  );

  document.addEventListener("keydown", (e) => {
    if (e.key === "Tab") {
      html.dataset.modality = "keyboard";
      if (activeOverlay) trapTab(e);
      return;
    }
    if (e.key === "Escape" && activeOverlay) {
      e.preventDefault();
      closeActiveOverlay(true);
      return;
    }
    if (
      activeOverlay &&
      activeOverlay.kind === "popover" &&
      (e.key === "ArrowDown" || e.key === "ArrowUp")
    ) {
      const items = focusableIn(activeOverlay.dialog).filter(
        (el) => el.classList.contains("menu-item") || el.classList.contains("opt-row"),
      );
      if (!items.length) return;
      e.preventDefault();
      const idx = items.indexOf(document.activeElement);
      const next =
        e.key === "ArrowDown"
          ? (idx + 1 + items.length) % items.length
          : (idx - 1 + items.length) % items.length;
      focusEl(items[next]);
    }
  });

  /* ---------------- Composer component ---------------- */

  function modelButtonInner() {
    const m = currentModel();
    const web = S.composer.web;
    return `<span class="model-name"><span class="model-full">${esc(m.label)}</span><span class="model-short">${esc(modelShort(m))}</span></span>
      ${web ? `<span class="web-ind" title="联网搜索已开启" aria-label="联网搜索已开启">${ic("globe")}</span>` : ""}
      ${ic("chevronDown", "chev")}`;
  }
  function modelButtonAria() {
    const m = currentModel();
    const t = currentThinking();
    return `模型与选项：${m.label}，思考档位${t.label}，联网搜索${S.composer.web ? "已开启" : "已关闭"}`;
  }
  function policyButtonInner() {
    const p = currentPolicy();
    const icon =
      p.id === "autonomous"
        ? "shieldAlert"
        : p.id === "standard"
          ? "shieldCheck"
          : p.id === "strict"
            ? "shieldAlert"
            : "shield";
    return `${ic(icon)}<span class="policy-label">${esc(policyShort(p))}</span>`;
  }
  function policyAria() {
    const p = currentPolicy();
    return `审批策略：${p.label}（${p.detail}）`;
  }
  function projectLabelInner() {
    return `${ic("folder")}<span class="proj-label">${esc(currentProject().name)}</span>${ic("chevronDown", "chev")}`;
  }

  function attachmentTrayHTML() {
    const list = S.composer.attachments || [];
    if (!list.length) return "";
    return list
      .map(
        (a) => `<span class="att-chip" data-att="${esc(a.id)}">
          <span class="att-chip-ic">${ic(a.kind === "image" ? "eye" : "fileText")}</span>
          <span class="att-chip-name">${esc(a.name)}</span>
          <span class="att-chip-meta">${esc(a.meta)}</span>
          <button type="button" class="att-chip-x" data-action="remove-attachment" data-att="${esc(a.id)}" aria-label="移除附件 ${esc(a.name)}">${ic("x")}</button>
        </span>`,
      )
      .join("");
  }

  function composerMarkup({
    id = "composer",
    includeProject = false,
    desktop = false,
    value = "",
  } = {}) {
    const cfg = composerConfig();
    const atts = attachmentTrayHTML();
    return `<div class="composer${desktop ? " is-desktop" : ""}" id="${id}" data-composer data-mode="${cfg.mode}">
      <div class="composer-atts" id="${id}-atts" ${atts ? "" : "hidden"}>${atts}</div>
      <textarea class="composer-input" data-input="composer" rows="1" placeholder="${esc(cfg.placeholder)}" aria-label="${esc(cfg.placeholder.replace("…", "").replace(/（.*?）/g, ""))}" ${cfg.locked ? "disabled" : ""}>${esc(value)}</textarea>
      <div class="composer-hint" id="${id}-hint" ${cfg.hint && value.trim() ? "" : "hidden"}>${ic("clock")}<span>补充要求已保留，本轮结束后可发送</span></div>
      <div class="composer-tools">
        <button type="button" class="comp-btn comp-plus" data-action="attach" aria-label="添加附件" aria-haspopup="dialog" data-overlay-trigger>${ic("plus")}</button>
        ${includeProject ? `<button type="button" class="comp-btn comp-project" data-action="open-project" aria-haspopup="dialog" aria-label="目标项目：${esc(currentProject().name)}" data-overlay-trigger>${projectLabelInner()}</button>` : ""}
        <button type="button" class="comp-btn comp-model" data-action="open-model" aria-haspopup="dialog" aria-label="${esc(modelButtonAria())}" data-overlay-trigger>${modelButtonInner()}</button>
        <span class="comp-spacer"></span>
        <button type="button" class="comp-btn comp-policy ${S.composer.policy === "autonomous" ? "is-autonomous" : ""}" data-action="open-policy" aria-haspopup="dialog" aria-label="${esc(policyAria())}" data-overlay-trigger>${policyButtonInner()}</button>
        <span class="comp-action-slot" id="${id}-action">${actionSlotHTML(cfg, value)}</span>
      </div>
    </div>`;
  }

  function composerConfig() {
    if (S.screen === "home-mobile") {
      return { mode: "send", placeholder: "描述任务，或添加文件…", locked: false, hint: false };
    }
    if (S.screen === "home-desktop") {
      return { mode: "send", placeholder: "描述任务，或添加文件…", locked: false, hint: false };
    }
    if (S.screen === "collab") {
      return { mode: "send", placeholder: "继续对话，或提出新的任务…", locked: false, hint: false };
    }
    const phase = S.chat.phase;
    if (["running", "question", "deferred", "approval", "failed"].includes(phase)) {
      return {
        mode: "stop",
        placeholder: "补充要求…（本轮结束后可发送）",
        locked: false,
        hint: true,
      };
    }
    if (phase === "reconnecting") {
      return {
        mode: "stop",
        placeholder: "连接恢复后可继续输入",
        locked: true,
        hint: false,
        stopDisabled: true,
      };
    }
    return { mode: "send", placeholder: "补充要求…", locked: false, hint: false };
  }

  function actionSlotHTML(cfg, value) {
    if (cfg.mode === "stop") {
      const stopping = S.screen === "chat" && S.chat.stopping;
      const busy = S.screen === "chat" && S.chat.actionBusy;
      const disabled = cfg.stopDisabled || stopping || busy;
      const label = cfg.stopDisabled
        ? "连接恢复后可停止"
        : stopping
          ? "正在停止，请稍候"
          : busy
            ? "正在提交操作，请稍候"
            : "停止执行";
      return `<button type="button" class="comp-btn comp-stop" data-action="stop-run" aria-label="${label}" aria-busy="${stopping}" ${disabled ? "disabled" : ""}>${stopping ? '<span class="stop-busy" aria-hidden="true"></span>' : ic("stop")}</button>`;
    }
    const empty = !String(value || "").trim();
    return `<button type="button" class="comp-btn comp-send" data-action="composer-send" aria-label="发送" ${empty || cfg.locked ? "disabled" : ""}>${ic("arrowUp")}</button>`;
  }

  function refreshComposerControls() {
    const comp = qs("[data-composer]");
    if (!comp) return;
    const m = comp.querySelector(".comp-model");
    if (m) {
      m.innerHTML = modelButtonInner();
      m.setAttribute("aria-label", modelButtonAria());
    }
    const p = comp.querySelector(".comp-policy");
    if (p) {
      p.innerHTML = policyButtonInner();
      p.classList.toggle("is-autonomous", S.composer.policy === "autonomous");
      p.setAttribute("aria-label", policyAria());
    }
    const proj = comp.querySelector(".comp-project");
    if (proj) {
      proj.innerHTML = projectLabelInner();
      proj.setAttribute("aria-label", `目标项目：${currentProject().name}`);
    }
    const mchip = qs(".m-project-chip");
    if (mchip) {
      const nameEl = mchip.querySelector(".m-project-name");
      if (nameEl) nameEl.textContent = currentProject().name;
      mchip.setAttribute("aria-label", `目标项目：${currentProject().name}`);
    }
  }

  function refreshComposer(focusAfter) {
    const comp = qs("[data-composer]");
    if (!comp) return;
    const cfg = composerConfig();
    const ta = comp.querySelector(".composer-input");
    const draft =
      S.drafts[
        S.screen === "home-desktop"
          ? "homeDesktop"
          : S.screen === "home-mobile"
            ? "homeMobile"
            : S.screen === "collab"
              ? "collab"
              : "chat"
      ];
    if (ta) {
      ta.placeholder = cfg.placeholder;
      ta.setAttribute("aria-label", cfg.placeholder.replace("…", "").replace(/（.*?）/g, ""));
      if (cfg.locked) ta.setAttribute("disabled", "");
      else ta.removeAttribute("disabled");
      if (ta.value !== draft) ta.value = draft;
    }
    comp.dataset.mode = cfg.mode;
    const atts = comp.querySelector(".composer-atts");
    if (atts) {
      atts.innerHTML = attachmentTrayHTML();
      atts.hidden = !(S.composer.attachments && S.composer.attachments.length);
    }
    const hint = comp.querySelector(".composer-hint");
    if (hint) hint.hidden = !(cfg.hint && draft.trim().length > 0);
    const slot = comp.querySelector(".comp-action-slot");
    if (slot) slot.innerHTML = actionSlotHTML(cfg, draft);
    refreshComposerControls();
    if (ta) autoGrow(ta);
    if (focusAfter) {
      const target = comp.querySelector(focusAfter);
      if (target && !target.disabled) focusEl(target);
    }
  }

  function autoGrow(ta) {
    if (!ta) return;
    ta.style.height = "auto";
    const max = parseFloat(getComputedStyle(ta).maxHeight) || 128;
    const h = Math.min(ta.scrollHeight, max);
    ta.style.height = `${Math.max(h, 26)}px`;
    ta.style.overflowY = ta.scrollHeight > max ? "auto" : "hidden";
  }

  function currentDraftKey() {
    return S.screen === "home-desktop"
      ? "homeDesktop"
      : S.screen === "home-mobile"
        ? "homeMobile"
        : S.screen === "collab"
          ? "collab"
          : "chat";
  }

  function onComposerInput(ta) {
    const key = currentDraftKey();
    S.drafts[key] = ta.value;
    autoGrow(ta);
    const comp = ta.closest("[data-composer]");
    if (!comp) return;
    const cfg = composerConfig();
    const hint = comp.querySelector(".composer-hint");
    if (hint) hint.hidden = !(cfg.hint && ta.value.trim().length > 0);
    const send = comp.querySelector(".comp-send");
    if (send) send.disabled = !ta.value.trim();
    // home-mobile: once typing, keep docked above keyboard / bottom
    if (S.screen === "home-mobile" && ta.value.trim()) {
      enterHomeComposing();
    }
  }

  /* ---------------- Shared overlay builders ---------------- */

  function modelSheetBody() {
    const models = D.models
      .map(
        (
          m,
        ) => `<button type="button" class="sheet-opt ${S.composer.model === m.id ? "is-selected" : ""}" data-action="select-model" data-model="${m.id}" ${S.composer.model === m.id ? "data-autofocus" : ""}>
          <span class="sheet-opt-ic">${ic("box")}</span>
          <span class="sheet-opt-main"><span class="sheet-opt-title">${esc(m.label)}</span><span class="sheet-opt-desc">${esc(m.meta)} · 通过 DeepSeek · 个人</span></span>
          ${S.composer.model === m.id ? ic("check", "sheet-check") : ""}
        </button>`,
      )
      .join("");
    const levels = D.thinkingLevels
      .map(
        (
          t,
        ) => `<button type="button" class="sheet-opt ${S.composer.thinking === t.id ? "is-selected" : ""}" data-action="select-thinking" data-thinking="${t.id}">
          <span class="sheet-opt-ic">${ic("sliders")}</span>
          <span class="sheet-opt-main"><span class="sheet-opt-title">${esc(t.label)}</span><span class="sheet-opt-desc">${esc(t.desc)}</span></span>
          ${S.composer.thinking === t.id ? ic("check", "sheet-check") : ""}
        </button>`,
      )
      .join("");
    const m = currentModel();
    const t = currentThinking();
    return `<p class="section-label">模型</p><div class="sheet-opts">${models}</div>
      <p class="section-label">思考档位</p><div class="sheet-opts">${levels}</div>
      <p class="section-label">联网搜索</p><div class="sheet-opts">
        <button type="button" class="sheet-switch-row" data-action="toggle-web" role="switch" aria-checked="${S.composer.web}" aria-label="联网搜索">
          <span class="sst"><strong>联网搜索</strong><small>${S.composer.web ? "本次会话已开启 · 仅对下一轮生效" : "本次会话已关闭 · 仅对下一轮生效"}</small></span>
          <span class="switch" aria-hidden="true" aria-checked="${S.composer.web}"></span>
        </button>
      </div>
      <div class="model-cap-note">${ic("info")}<span><strong>${esc(m.label)}</strong> · ${esc(m.meta)} · 思考档位：${esc(t.label)}${S.composer.web ? " · 已开启联网搜索" : ""}。切换仅对下一轮生效，当前轮次保持原配置。</span></div>`;
  }

  function openModelMenu(trigger) {
    if (S.screen === "home-desktop" || S.screen === "collab") {
      openPopover(trigger, `<p class="popover-title">模型与选项</p>${modelPopoverItems()}`, {
        label: "模型与选项",
        role: "dialog",
        align: "left",
        prefer: "below",
        initialFocus: ".opt-row.is-selected, .opt-row",
      });
    } else {
      openOverlay({
        kind: "sheet",
        html: sheetHTML({ title: "模型与选项", body: modelSheetBody(), autofocusClose: false }),
        returnFocus: trigger,
        initialFocus: ".sheet-opt.is-selected, .sheet-close",
      });
    }
  }
  function modelPopoverItems() {
    const models = D.models
      .map(
        (
          m,
        ) => `<button type="button" class="opt-row ${S.composer.model === m.id ? "is-selected" : ""}" data-action="select-model" data-model="${m.id}">
          <span class="opt-row-ic">${ic("box")}</span>
          <span class="opt-row-main"><span class="opt-row-title">${esc(m.label)}</span><span class="opt-row-desc">${esc(m.meta)} · DeepSeek · 个人</span></span>
          ${S.composer.model === m.id ? ic("check", "opt-check") : ""}
        </button>`,
      )
      .join("");
    const levels = D.thinkingLevels
      .map(
        (
          t,
        ) => `<button type="button" class="opt-row ${S.composer.thinking === t.id ? "is-selected" : ""}" data-action="select-thinking" data-thinking="${t.id}">
          <span class="opt-row-ic">${ic("sliders")}</span>
          <span class="opt-row-main"><span class="opt-row-title">思考档位 · ${esc(t.label)}</span><span class="opt-row-desc">${esc(t.desc)}</span></span>
          ${S.composer.thinking === t.id ? ic("check", "opt-check") : ""}
        </button>`,
      )
      .join("");
    const m = currentModel();
    const t = currentThinking();
    return `<div class="opt-group">${models}</div><div class="menu-sep"></div><div class="opt-group">${levels}</div>
      <div class="menu-sep"></div>
      <button type="button" class="opt-row" data-action="toggle-web" role="switch" aria-checked="${S.composer.web}">
        <span class="opt-row-ic">${ic("globe")}</span>
        <span class="opt-row-main"><span class="opt-row-title">联网搜索</span><span class="opt-row-desc">${S.composer.web ? "已开启 · 下一轮生效" : "已关闭 · 下一轮生效"}</span></span>
        <span class="switch" aria-hidden="true" aria-checked="${S.composer.web}"></span>
      </button>
      <p class="model-cap-note is-pop">${esc(m.label)} · ${esc(m.meta)} · 思考：${esc(t.label)}。仅对下一轮生效。</p>`;
  }

  function policySheetBody() {
    const rows = D.policies
      .map(
        (
          p,
        ) => `<button type="button" class="sheet-opt ${S.composer.policy === p.id ? "is-selected" : ""}" data-action="select-policy" data-policy="${p.id}">
          <span class="sheet-opt-ic">${ic(p.icon)}</span>
          <span class="sheet-opt-main"><span class="sheet-opt-title">${esc(p.label)}</span><span class="sheet-opt-desc">${esc(p.detail)}</span></span>
          ${S.composer.policy === p.id ? ic("check", "sheet-check") : ""}
        </button>`,
      )
      .join("");
    return `<div class="sheet-opts">${rows}</div><p class="sheet-desc" style="padding-top:8px">策略仅对下一轮生效；完全自主会跳过逐次工具审批。</p>`;
  }
  function openPolicyMenu(trigger) {
    if (S.screen === "home-desktop" || S.screen === "collab") {
      const rows = D.policies
        .map(
          (
            p,
          ) => `<button type="button" class="opt-row ${S.composer.policy === p.id ? "is-selected" : ""}" data-action="select-policy" data-policy="${p.id}">
            <span class="opt-row-ic">${ic(p.icon)}</span>
            <span class="opt-row-main"><span class="opt-row-title">${esc(p.label)}</span><span class="opt-row-desc">${esc(p.detail)}</span></span>
            ${S.composer.policy === p.id ? ic("check", "opt-check") : ""}
          </button>`,
        )
        .join("");
      openPopover(
        trigger,
        `<p class="popover-title">审批策略</p><div class="opt-group">${rows}</div>`,
        {
          label: "审批策略",
          role: "dialog",
          align: "left",
          prefer: "below",
          initialFocus: ".opt-row.is-selected, .opt-row",
        },
      );
    } else {
      openOverlay({
        kind: "sheet",
        html: sheetHTML({ title: "审批策略", body: policySheetBody() }),
        returnFocus: trigger,
        initialFocus: ".sheet-opt.is-selected, .sheet-close",
      });
    }
  }

  function projectSheetBody() {
    const rows = D.projects
      .map(
        (
          p,
        ) => `<button type="button" class="sheet-opt ${S.composer.project === p.id ? "is-selected" : ""}" data-action="select-project" data-project="${p.id}">
          <span class="sheet-opt-ic">${ic("folder")}</span>
          <span class="sheet-opt-main"><span class="sheet-opt-title">${esc(p.name)}</span><span class="sheet-opt-desc">${p.sessions.length} 个会话</span></span>
          ${S.composer.project === p.id ? ic("check", "sheet-check") : ""}
        </button>`,
      )
      .join("");
    return `<div class="sheet-opts">${rows}</div>`;
  }
  function openProjectMenu(trigger) {
    if (S.screen === "home-desktop") {
      const rows = D.projects
        .map(
          (
            p,
          ) => `<button type="button" class="opt-row ${S.composer.project === p.id ? "is-selected" : ""}" data-action="select-project" data-project="${p.id}">
            <span class="opt-row-ic">${ic("folder")}</span>
            <span class="opt-row-main"><span class="opt-row-title">${esc(p.name)}</span><span class="opt-row-desc">${p.sessions.length} 个会话</span></span>
            ${S.composer.project === p.id ? ic("check", "opt-check") : ""}
          </button>`,
        )
        .join("");
      openPopover(
        trigger,
        `<p class="popover-title">目标项目</p><div class="opt-group">${rows}</div>`,
        {
          label: "目标项目",
          role: "dialog",
          align: "left",
          prefer: "above",
          initialFocus: ".opt-row.is-selected, .opt-row",
        },
      );
    } else {
      openOverlay({
        kind: "sheet",
        html: sheetHTML({ title: "目标项目", body: projectSheetBody() }),
        returnFocus: trigger,
        initialFocus: ".sheet-opt.is-selected, .sheet-close",
      });
    }
  }

  function openAutonomousAlert(trigger) {
    openOverlay({
      kind: "alert",
      html: alertHTML({
        title: "启用完全自主？",
        desc: "Agent 将不再逐次请求工具审批，可自行修改或删除文件、执行命令、进行 Git 推送等操作。程序以本机账户权限运行，可访问项目外文件和网络。请仅在信任当前任务时启用；该设置从下一轮起在当前会话持续生效，随时可以切回标准审批。",
        confirmLabel: "确认启用",
        confirmAction: "confirm-autonomous",
        danger: true,
      }),
      returnFocus: trigger,
    });
  }

  const ATTACH_SAMPLES = [
    { id: "att-md", kind: "file", name: "login-refactor.md", meta: "Markdown · 2.4 KB" },
    { id: "att-png", kind: "image", name: "login-mobile.png", meta: "PNG · 420 KB" },
  ];
  function openAttachSheet(trigger) {
    const items = ATTACH_SAMPLES.map((a) => {
      const added = S.composer.attachments.some((x) => x.id === a.id);
      return `<button type="button" class="sheet-item" data-action="pick-attachment" data-att-id="${a.id}" ${added ? "disabled" : ""}>
        <span class="sheet-item-ic">${ic(a.kind === "image" ? "eye" : "fileText")}</span>
        <span class="sheet-item-label">${esc(a.name)}<small>${esc(a.meta)}</small></span>
        <span class="sheet-item-meta">${added ? "已添加" : "添加"}</span>
      </button>`;
    }).join("");
    openOverlay({
      kind: "sheet",
      html: sheetHTML({
        title: "添加附件",
        sub: "原型演示 · 不读取本机文件",
        body: `<div class="sheet-list">${items}</div>`,
      }),
      returnFocus: trigger,
      initialFocus: ".sheet-close",
    });
  }
  function openRecordSheet(trigger) {
    const rows = D.plan.steps
      .map((step) => {
        const calls = step.rounds.reduce(
          (n, k) => n + (D.rounds[k] ? D.rounds[k].records.length : 0),
          0,
        );
        return `<div class="record-step"><div class="record-step-head"><strong>${esc(step.title)}</strong><span>${calls} 次调用</span></div><p>${esc(step.detail)}</p></div>`;
      })
      .join("");
    openOverlay({
      kind: "sheet",
      html: sheetHTML({
        title: "执行记录",
        sub: `重构登录模块 · ${D.stats.duration} · ${D.stats.toolCalls} 次工具调用`,
        body: `<div class="record-steps">${rows}</div>
          <p class="sheet-desc" style="padding-top:12px">首次测试出现 2 项失败，修复后 42 项测试与其他检查全部通过。所有记录为原型模拟数据。</p>`,
      }),
      returnFocus: trigger,
      initialFocus: ".sheet-close",
    });
  }
  function openPreviewSheet(trigger) {
    const opt =
      D.question.options.find((o) => o.id === (S.chat.answerId || "keep")) || D.question.options[0];
    openOverlay({
      kind: "sheet",
      html: sheetHTML({
        title: "预览",
        sub: `${D.preview.title} · 仅展示已登记的开发服务地址`,
        body: `<div class="preview-mini">
            <div class="preview-chrome">${ic("lock")}<div class="preview-url">${esc(D.preview.url)}</div>${ic("refresh")}</div>
            <div class="preview-stage">${miniLoginHTML(opt.previewDomain !== false)}</div>
          </div>
          <p class="preview-foot">${ic("monitor")}已登记服务 · 隔离预览 · 原型模拟地址</p>`,
      }),
      returnFocus: trigger,
      initialFocus: ".sheet-close",
    });
  }

  function openChangesSheet(trigger) {
    const rows = D.changedFiles
      .map((f) => {
        const parts = f.path.split("/");
        const name = parts.pop();
        const dir = parts.join("/");
        return `<div class="change-row">
          <span class="change-status ${f.status === "A" ? "is-new" : ""}" aria-label="${f.status === "A" ? "新增" : "修改"}">${f.status}</span>
          <span class="change-path">${esc(dir)}/<strong>${esc(name)}</strong></span>
          <span class="change-stat"><span class="stat-add">+${f.add}</span> <span class="stat-del">−${f.del}</span></span>
        </div>`;
      })
      .join("");
    openOverlay({
      kind: "sheet",
      html: sheetHTML({
        title: "代码变更",
        body: `<div class="sheet-total"><span class="branch-pill">${ic("gitBranch")}${esc(D.scenario.branch)}</span><span>${D.stats.filesChanged} 个文件</span><span class="stat-add">+${D.stats.added}</span><span class="stat-del">−${D.stats.deleted}</span></div>
          <div class="changes-list">${rows}</div>`,
      }),
      returnFocus: trigger,
      initialFocus: ".sheet-close",
    });
  }

  function miniLoginHTML(showDomain = true) {
    return `<div class="mini-login">
      <div class="ml-logo">${logo()}</div>
      <h3>欢迎使用 Larness</h3>
      ${showDomain ? "<p>larness.local</p>" : ""}
      <div class="ml-primary">使用通行密钥登录</div>
      <div class="ml-secondary">注册通行密钥</div>
    </div>`;
  }

  /* ---------------- Thread builders (V3.1 de-carded execution timeline) ---------------- */

  function isActionLocked() {
    return Boolean(S.chat.stopping || S.chat.actionBusy);
  }

  function planStatuses(phase, stoppedFrom) {
    if (phase === "question" || phase === "deferred")
      return ["done", "waiting", "pending", "pending", "pending"];
    if (phase === "stopped") {
      // A stopped run must never leave a waiting/active step behind: stop replaces the
      // pending interaction with a neutral stopped marker while keeping finished results.
      if (stoppedFrom === "question") return ["done", "stopped", "pending", "pending", "pending"];
      if (stoppedFrom === "approval") return ["done", "done", "done", "stopped", "pending"];
      if (stoppedFrom === "failed") return ["done", "done", "done", "stopped", "pending"];
      if (stoppedFrom === "running") return ["done", "done", "done", "done", "stopped"];
      return ["done", "done", "done", "stopped", "pending"];
    }
    if (phase === "approval") return ["done", "done", "done", "waiting", "pending"];
    if (phase === "failed") return ["done", "done", "done", "failed", "pending"];
    if (phase === "completed" || phase === "recovered")
      return ["done", "done", "done", "done", "done"];
    return ["done", "done", "done", "done", "running"];
  }

  function stepMarkHTML(status) {
    if (status === "done") return `<span class="tl-tick" aria-hidden="true">${ic("check")}</span>`;
    if (status === "failed")
      return `<span class="tl-mark-fail" aria-hidden="true">${ic("alert")}</span>`;
    if (status === "running") return `<span class="activity-orb" aria-hidden="true"></span>`;
    if (status === "waiting") return `<span class="tl-wait" aria-hidden="true"></span>`;
    if (status === "stopped")
      return `<span class="tl-stopmark" aria-hidden="true">${ic("stop")}</span>`;
    return `<span class="tl-pending" aria-hidden="true"></span>`;
  }

  function recordHTML(r) {
    let main;
    if (r.type === "run") {
      main = `<span class="rec-cmd">${esc(r.target)}</span>`;
    } else if (r.type === "ask") {
      main = `<span class="rec-ask">${esc(r.target)}</span>`;
    } else if (r.tool === "search_code") {
      main = `<span class="rec-cmd">“${esc(r.target)}”</span>`;
    } else {
      const idx = r.target.lastIndexOf("/");
      const dir = idx >= 0 ? r.target.slice(0, idx + 1) : "";
      const name = idx >= 0 ? r.target.slice(idx + 1) : r.target;
      main = `<span class="rec-file"><span class="rec-dir">${esc(dir)}</span><span class="rec-name">${esc(name)}</span></span>`;
    }
    let meta;
    let toneCls = "";
    if (r.type === "edit") {
      meta = `<span class="rec-add">+${r.add}</span><span class="rec-del">−${r.del}</span>`;
    } else if (r.type === "run") {
      if (r.status === "failed") {
        meta = `<span class="rec-fail-label">未通过</span><span>${esc(r.meta)}</span>`;
        toneCls = " is-failed";
      } else if (r.status === "running") {
        meta = `<span class="status-dot is-live" aria-hidden="true"></span><span>运行中</span>`;
        toneCls = " is-running";
      } else {
        meta = `<span>${esc(r.meta)}</span>`;
      }
    } else {
      meta = `<span>${esc(r.meta)}</span>`;
    }
    return `<div class="activity-rec rec-${r.type}${toneCls}">
      <span class="rec-ic">${ic(r.icon)}</span>
      <span class="rec-main">${main}</span>
      <span class="rec-meta">${meta}</span>
    </div>`;
  }

  function recordsForStep(roundKeys, stepStatus) {
    const keys = roundKeys.slice();
    // Pending, waiting and stopped steps must never surface future execution results.
    if (
      keys.includes("f") &&
      (stepStatus === "pending" || stepStatus === "waiting" || stepStatus === "stopped")
    )
      return "";
    return keys
      .map((k) => {
        const round = D.rounds[k];
        if (!round) return "";
        return `<div class="tl-round-label"><span>${esc(round.title)}</span><span>${esc(round.summary)}</span></div>${round.records.map(recordHTML).join("")}`;
      })
      .join("");
  }

  function resolvedFailureHTML() {
    const f = D.failureDetail;
    const open = Boolean(S.chat.openResolved);
    return `<div class="tl-resolved ${open ? "is-open" : ""}">
      <button type="button" class="tl-resolved-btn" data-action="toggle-resolved" aria-expanded="${open}" aria-controls="resolved-detail">
        <span class="tl-resolved-ic" aria-hidden="true">${ic("check")}</span>
        <span>已修复 2 项测试失败</span>
        <span class="tl-resolved-link" data-toggle-label>${open ? "收起记录" : "查看记录"}</span>
        ${ic("chevronDown", "chev")}
      </button>
      <div class="expander" id="resolved-detail" data-open="${open}">
        <div class="expander-inner" ${open ? "" : 'inert aria-hidden="true"'}>
          <div class="tl-resolved-panel">
            <p class="tl-resolved-note">首次运行 <code>${esc(f.command)}</code> 出现 2 个失败；调整 <code>LoginRoute.tsx</code> 与 <code>InlineError</code> 后重新验证通过，共 42 项通过。</p>
            <div class="tl-log" role="log" aria-label="历史失败输出">${f.lines.map((l) => `<div class="fl-${l.tone}">${esc(l.text)}</div>`).join("")}</div>
          </div>
        </div>
      </div>
    </div>`;
  }

  function currentFailureHTML(phase, stoppedFrom) {
    const f = D.failureDetail;
    const isStopped = phase === "stopped";
    const open = Boolean(S.chat.openFailure);
    const locked = isActionLocked();
    return `<div class="tl-error ${isStopped ? "is-historical" : ""}" id="current-error" role="group" aria-label="当前失败">
      <div class="tl-error-head">
        <span class="tl-error-mark" aria-hidden="true">${ic("alert")}</span>
        <div class="tl-error-copy">
          <strong>${isStopped ? "已停止：测试仍有 2 项失败" : "补充测试并首次验证 · 未通过"}</strong>
          <span><code>${esc(f.command)}</code> · ${esc(f.summary)} · 工作目录 <code>~/Projects/Larness</code></span>
        </div>
      </div>
      <div class="tl-error-actions">
        <button type="button" class="tl-text-toggle" data-action="toggle-failure" aria-expanded="${open}" aria-controls="failure-output"><span data-toggle-label>${open ? "收起失败输出" : "查看失败输出"}</span> ${ic("chevronDown", "chev")}</button>
        ${
          isStopped
            ? ""
            : `<span class="tl-error-btns">
          <button type="button" class="btn btn-graphite btn-sm" data-action="retry-failed" ${locked ? "disabled" : ""}>${S.chat.actionBusy ? "正在重新运行…" : "重新运行测试"}</button>
          <button type="button" class="btn btn-text btn-sm" data-action="stop-run" ${locked ? "disabled" : ""}>停止任务</button>
        </span>`
        }
      </div>
      <div class="expander" id="failure-output" data-open="${open}">
        <div class="expander-inner" ${open ? "" : 'inert aria-hidden="true"'}>
          <div class="tl-log" role="log" aria-label="失败输出">${f.lines.map((l) => `<div class="fl-${l.tone}">${esc(l.text)}</div>`).join("")}</div>
        </div>
      </div>
    </div>`;
  }

  function planHTML(phase, opts = {}) {
    const stoppedFrom = opts.stoppedFrom || "approval";
    const statuses = planStatuses(phase, stoppedFrom);
    const openSet = S.chat.openSteps;
    const completed = phase === "completed" || phase === "recovered";
    const isRunningPhase =
      !["question", "deferred", "approval", "failed", "completed", "recovered"].includes(phase) ||
      (phase === "stopped" && stoppedFrom === "running");
    const doneCount = statuses.filter((s) => s === "done").length;
    const steps = D.plan.steps
      .map((step, i) => {
        let st = statuses[i];
        let title = step.title;
        // Pending steps only show their plan name — never future files/tests/build results.
        let meta = st === "pending" ? "" : step.detail;
        if (st === "running" && i === D.plan.steps.length - 1) {
          title = opts.reconnecting
            ? "正在运行构建与最终检查…（最后已知状态）"
            : "正在运行构建与最终检查…";
          meta = "49 次工具调用 · 15 个文件";
        } else if (st === "waiting") {
          meta = phase === "approval" ? "等待你批准" : "等待你回答";
        } else if (st === "failed") {
          meta = "2 个失败 · 40 个通过";
        } else if (st === "stopped") {
          if (phase === "stopped" && stoppedFrom === "running") {
            title = "构建与最终检查已停止";
            meta = "已停止 · 保留已完成修改";
          } else {
            title = step.id === "confirm" ? "梳理测试并确认实例名称" : step.title;
            meta = "已停止 · 未执行";
          }
        }
        const open = openSet.has(step.id);
        const showResolved =
          i === 3 &&
          (completed ||
            phase === "running" ||
            phase === "reconnecting" ||
            phase === "keyboard" ||
            phase === "scrolled" ||
            phase === "top" ||
            (phase === "stopped" && stoppedFrom === "running"));
        let body = "";
        if (st !== "pending" && st !== "waiting") {
          if (
            st === "failed" &&
            (phase === "failed" || (phase === "stopped" && stoppedFrom === "failed"))
          ) {
            body = "";
          } else if (st === "stopped") {
            // Only finished rounds of the final build step are kept after a stop;
            // a stopped interaction step has no execution records yet.
            body = step.id === "build" ? recordsForStep(step.rounds, st) : "";
          } else {
            body = recordsForStep(step.rounds, st);
          }
        }
        const expandable = Boolean(body);
        const rowCls = `tl-step is-${st}${st === "running" ? " is-live" : ""}${st === "done" ? " is-done" : ""}${st === "pending" ? " is-pending" : ""}${step.id === "test" && showResolved ? " has-resolved" : ""}`;
        return `<li class="${rowCls}" data-step="${step.id}">
          <div class="tl-step-row">
            <span class="tl-step-mark">${stepMarkHTML(st)}</span>
            ${
              expandable
                ? `<button type="button" class="tl-step-main" data-action="toggle-step" data-step-id="${step.id}" aria-expanded="${open}" aria-controls="step-${step.id}">
                    <span class="tl-step-title ${st === "running" ? "is-streaming" : ""}">${esc(title)}</span>
                    ${meta ? `<span class="tl-step-meta">${esc(meta)}</span>` : ""}
                    ${ic("chevronDown", "chev tl-step-chev")}
                  </button>`
                : `<div class="tl-step-main is-static">
                    <span class="tl-step-title ${st === "running" ? "is-streaming" : ""}">${esc(title)}</span>
                    ${meta ? `<span class="tl-step-meta">${esc(meta)}</span>` : ""}
                  </div>`
            }
          </div>
          ${showResolved ? resolvedFailureHTML() : ""}
          ${
            expandable
              ? `<div class="expander tl-step-detail" id="step-${step.id}" data-open="${open}">
                  <div class="expander-inner" ${open ? "" : 'inert aria-hidden="true"'}>
                    <div class="tl-records">
                      ${body}
                      ${step.id === "build" && st === "running" ? `<div class="tl-live-line"><span class="activity-orb" aria-hidden="true"></span><span class="is-streaming">正在运行 pnpm build …</span></div>` : ""}
                      ${step.id === "build" && st === "stopped" ? `<div class="tl-live-line is-stopped">${ic("stop")}<span>构建与最终检查在停止请求后未完成，未产生新的产出。</span></div>` : ""}
                    </div>
                  </div>
                </div>`
              : ""
          }
        </li>`;
      })
      .join("");
    let foot = "";
    if (phase === "completed" || phase === "recovered") {
      foot = `<div class="tl-foot"><span>${esc(D.stats.filesChanged)} 个文件修改 · ${esc(D.stats.toolCalls)} 次工具调用 · 用时 ${esc(D.stats.duration)}</span><button type="button" class="tl-foot-link" data-action="open-record-sheet">查看执行记录</button></div>`;
    }
    return `<section class="tl-timeline" aria-label="执行计划" data-open-count="${doneCount}">
      <div class="tl-head"><span class="tl-kicker">执行计划</span><span class="tl-count">${doneCount} / ${D.plan.steps.length} 步</span></div>
      <ol class="tl-steps">${steps}</ol>
      ${foot}
    </section>`;
  }

  function questionBlockHTML() {
    const qd = D.question;
    const sel = S.chat.selection;
    const locked = isActionLocked();
    const opts = qd.options
      .map(
        (
          o,
          i,
        ) => `<button type="button" class="q-opt ${sel === i ? "is-selected" : ""}" role="radio" aria-checked="${sel === i}" data-action="select-option" data-opt="${i}" ${locked ? "disabled" : ""}>
          <span class="q-radio" aria-hidden="true"></span>
          <span class="q-opt-main"><span class="q-opt-label">${esc(o.label)}</span><span class="q-opt-hint">${esc(o.hint)}</span></span>
        </button>`,
      )
      .join("");
    return `<div class="question-block tl-interactive" id="question-block" role="group" aria-labelledby="q-title">
      <p class="q-kicker">${ic("question")}<span>${esc(qd.kicker)}</span></p>
      <h3 class="q-title" id="q-title">${esc(qd.title)}</h3>
      <p class="q-reason">${esc(qd.reason)}</p>
      <div class="q-options" role="radiogroup" aria-labelledby="q-title">${opts}</div>
      <div class="q-actions">
        <button type="button" class="btn btn-graphite q-continue" data-action="submit-answer" ${sel == null || locked ? "disabled" : ""}>继续</button>
        <button type="button" class="btn btn-text q-defer" data-action="defer-question" ${locked ? "disabled" : ""}>稍后决定</button>
        <span class="q-wait-note">${S.chat.stopping ? "正在停止，请稍候…" : ""}</span>
      </div>
    </div>`;
  }

  function approvalBlockHTML() {
    const a = D.approval;
    const locked = isActionLocked();
    const busyText = S.chat.stopping ? "正在停止，请稍候…" : S.chat.actionBusy ? "正在提交…" : "";
    return `<div class="question-block approval-block tl-interactive" id="approval-block" role="group" aria-labelledby="approval-title">
      <p class="q-kicker is-warning">${ic("shieldAlert")}<span>${esc(a.kicker)}</span></p>
      <h3 class="q-title" id="approval-title">${esc(a.title)}</h3>
      <div class="approval-command"><span class="approval-prompt" aria-hidden="true">$</span><code>${esc(a.command)}</code></div>
      <dl class="approval-facts">
        <div><dt>工作目录</dt><dd><code>${esc(a.cwd)}</code></dd></div>
        <div><dt>预计耗时</dt><dd>${esc(a.duration)}</dd></div>
        <div><dt>可能影响</dt><dd>${esc(a.detail)}</dd></div>
      </dl>
      <p class="approval-meta">${esc(a.scope)}</p>
      <div class="q-actions">
        <button type="button" class="btn btn-graphite" data-action="approve-command" ${locked ? "disabled" : ""}>允许运行</button>
        <button type="button" class="btn btn-text" data-action="reject-command" ${locked ? "disabled" : ""}>暂不运行</button>
        <span class="q-wait-note" role="status">${busyText}</span>
      </div>
    </div>`;
  }

  function stoppedNoteHTML(text) {
    return `<div class="tl-stopped-note" role="status">${ic("stop")}<div><strong>已停止当前执行</strong><span>${esc(text)}</span></div></div>`;
  }

  function outcomeHTML(answerId) {
    const verification = D.verification;
    const changed = D.changedFiles;
    const filesExist = changed && changed.length > 0;
    const preview = D.preview;
    const topFiles = changed.slice(0, 3);
    const checksOpen = Boolean(S.chat.openChecks);
    const filesOpen = Boolean(S.chat.openOutcomeFiles);
    const showAllFiles = filesOpen || true;
    const fileRows = (filesOpen ? changed : topFiles)
      .map((f) => {
        const parts = f.path.split("/");
        const name = parts.pop();
        const dir = parts.join("/");
        return `<li class="out-file"><span class="out-file-name">${esc(name)}</span><span class="out-file-dir">${esc(dir)}</span><span class="out-file-stat"><span class="stat-add">+${f.add}</span><span class="stat-del">−${f.del}</span></span></li>`;
      })
      .join("");
    return `<section class="tl-outcome" aria-label="最终成果">
      <div class="out-section">
        <div class="out-row">
          <span class="out-label">验证结果</span>
          <span class="out-value out-ok">${ic("checkCircle")}${esc(verification.summary)}</span>
          <button type="button" class="out-toggle" data-action="toggle-checks" aria-expanded="${checksOpen}" aria-controls="out-checks"><span data-toggle-label>${checksOpen ? "收起" : "详细结果"}</span> ${ic("chevronDown", "chev")}</button>
        </div>
        <div class="expander" id="out-checks" data-open="${checksOpen}">
          <div class="expander-inner" ${checksOpen ? "" : 'inert aria-hidden="true"'}>
            <div class="md-table-wrap out-table-wrap"><table class="md-table result-table">
              <thead><tr><th scope="col">检查项</th><th scope="col">结果</th><th scope="col">耗时</th></tr></thead>
              <tbody>${verification.rows
                .map(
                  (r) =>
                    `<tr><td>${esc(r.name)}<span class="out-row-detail">${esc(r.detail)}</span></td><td><span class="res-ok">${esc(r.result)}</span></td><td>${esc(r.time)}</td></tr>`,
                )
                .join("")}</tbody>
            </table></div>
          </div>
        </div>
      </div>
      ${
        filesExist
          ? `<div class="out-section">
              <div class="out-row">
                <span class="out-label">代码变更</span>
                <span class="out-value"><strong>${changed.length} 个文件</strong> <span class="stat-add">+${D.stats.added}</span> <span class="stat-del">−${D.stats.deleted}</span></span>
                <button type="button" class="out-link" data-action="open-changes-sheet">查看全部变更 ${ic("arrowRight")}</button>
              </div>
              <ul class="out-files">${fileRows}</ul>
              ${changed.length > 3 && !filesOpen ? `<button type="button" class="out-more" data-action="toggle-outcome-files">展开全部 ${changed.length} 个文件 ${ic("chevronDown", "chev")}</button>` : ""}
            </div>`
          : ""
      }
      ${
        preview
          ? `<div class="out-section out-preview-row">
              <div class="out-preview-info">
                <span class="out-preview-title">${esc(preview.title)}</span>
                <span class="out-preview-meta"><span class="status-dot is-success" aria-hidden="true"></span>已登记服务 · 运行中 · ${esc(preview.url)}</span>
              </div>
              <div class="out-actions">
                <button type="button" class="btn btn-graphite btn-sm" data-action="open-preview-sheet">打开预览</button>
                <button type="button" class="btn btn-quiet btn-sm" data-action="open-record-sheet">查看执行记录</button>
              </div>
            </div>`
          : ""
      }
    </section>`;
  }

  function userMessageHTML(text, opt = {}) {
    const cls = opt.answer ? "msg-bubble is-answer" : "msg-bubble";
    const att = opt.attachment
      ? `<div class="msg-attachment">
          <span class="att-ic">${ic("fileText")}</span>
          <span class="att-text"><span class="att-name">${esc(D.scenario.attachment.name)}</span><span class="att-meta">${esc(D.scenario.attachment.meta)}</span></span>
        </div>`
      : "";
    return `<div class="msg-user ${opt.extra ? "is-extra" : ""}">
      <div class="${cls}" ${opt.answer ? "" : 'data-user-message="primary"'}>${esc(text)}</div>
      ${att}
    </div>`;
  }

  function threadHTML(phase, opts = {}) {
    const stoppedFrom = opts.stoppedFrom || "approval";
    const answerId = opts.answerId || "keep";
    const answerOpt = D.question.options.find((o) => o.id === answerId) || D.question.options[0];
    const answerLabel = opts.answerLabel || answerOpt.label;
    const parts = [];

    parts.push(userMessageHTML(D.scenario.userRequest, { attachment: true }));
    parts.push(
      `<div class="msg-ai"><div class="md"><p>${esc(D.plan.title)}：先梳理现有登录流程与测试覆盖，再拆分组件。整个过程分为五步：</p></div></div>`,
    );
    parts.push(`<div class="msg-ai"><div class="md">${D.findingsAI}</div></div>`);

    if (phase === "question") {
      parts.push(planHTML(phase, { stoppedFrom, reconnecting: opts.reconnecting }));
      parts.push(questionBlockHTML());
      return parts.join("");
    }
    if (phase === "deferred") {
      parts.push(planHTML(phase, { stoppedFrom, reconnecting: opts.reconnecting }));
      parts.push(
        `<div class="tl-paused-line">${ic("pause")}<span>等待你回答问题后继续执行</span></div>`,
      );
      return parts.join("");
    }

    if (
      opts.answered !== false &&
      answerId &&
      !(phase === "stopped" && stoppedFrom === "question")
    ) {
      parts.push(`<div class="tl-answer-flow">${userMessageHTML(answerLabel, { answer: true })}
        <div class="msg-ai brief"><div class="md"><p>${esc(answerOpt.ack)}</p></div></div></div>`);
    }

    if (phase === "stopped" && stoppedFrom === "question") {
      parts.push(planHTML(phase, { stoppedFrom, reconnecting: opts.reconnecting }));
      parts.push(stoppedNoteHTML("尚未开始修改文件，未执行测试与构建。"));
      return parts.join("");
    }

    parts.push(planHTML(phase, { stoppedFrom, reconnecting: opts.reconnecting }));

    if (phase === "approval") {
      parts.push(approvalBlockHTML());
      return parts.join("");
    }
    if (phase === "stopped" && stoppedFrom === "approval") {
      parts.push(stoppedNoteHTML("已完成 9 个文件修改，测试与构建尚未运行，修改内容已保留。"));
      return parts.join("");
    }

    if (phase === "stopped" && stoppedFrom === "failed") {
      parts.push(`<div class="msg-ai"><div class="md">${D.fixAI}</div></div>`);
      parts.push(currentFailureHTML(phase, stoppedFrom));
      parts.push(
        stoppedNoteHTML(
          "测试仍有 2 个失败，后续修复与构建未执行；已修改的 14 个文件与失败记录已保留。",
        ),
      );
      return parts.join("");
    }

    if (phase === "failed") {
      parts.push(currentFailureHTML(phase, stoppedFrom));
      parts.push(`<div class="msg-ai"><div class="md">${D.fixAI}</div></div>`);
      return parts.join("");
    }

    if (phase === "stopped" && stoppedFrom === "running") {
      parts.push(stoppedNoteHTML("构建与最终检查已取消；15 个文件修改与 42 项测试结果已保留。"));
      return parts.join("");
    }

    if (phase === "completed" || phase === "recovered") {
      parts.push(
        `<div class="msg-ai tl-final"><div class="md">${D.finalAI(answerId)}</div>${outcomeHTML(answerId)}</div>`,
      );
      return parts.join("");
    }

    return parts.join("");
  }

  function statusInfo(phase) {
    if (S.chat.stopping) return { text: "Larness · 正在停止…", cls: "is-warn" };
    switch (phase) {
      case "question":
      case "deferred":
        return { text: "Larness · 等待回答", cls: "" };
      case "approval":
        return { text: "Larness · 等待批准", cls: "is-warn" };
      case "failed":
        return { text: "Larness · 执行失败", cls: "is-danger" };
      case "stopped":
        return { text: "Larness · 已停止", cls: "is-idle" };
      case "completed":
        return { text: "Larness · 已完成", cls: "is-success" };
      case "reconnecting":
        return { text: "Larness · 正在同步", cls: "is-warn" };
      default:
        return { text: "Larness · 运行中", cls: "is-live" };
    }
  }

  /* ---------------- Shared mobile header / drawer ---------------- */

  function mobileTopbarHTML({ title = "", statusHTML = "", menuCount = "2" } = {}) {
    return `<header class="m-topbar ${statusHTML ? "chat-topbar" : ""}" id="chat-topbar">
      <div class="m-topbar-inner">
        <div class="topbar-left">
          <button type="button" class="m-menu-btn" data-action="open-drawer" aria-label="打开导航，待处理 ${esc(menuCount)} 项" aria-haspopup="dialog" data-overlay-trigger>
            ${ic("menu")}<span class="menu-badge" aria-hidden="true">${menuCount}</span>
          </button>
        </div>
        <div class="topbar-title">
          <h1 class="topbar-title-main">${esc(title)}</h1>
          ${statusHTML ? `<p class="topbar-status">${statusHTML}</p>` : ""}
        </div>
        <div class="topbar-right">
          <div class="m-capsule">
            <button type="button" class="icon-btn" data-action="open-workspace-sheet" aria-label="工作空间" aria-haspopup="dialog" data-overlay-trigger>${ic("panel")}</button>
            <button type="button" class="icon-btn" data-action="open-more-sheet" aria-label="更多操作" aria-haspopup="dialog" data-overlay-trigger>${ic("more")}</button>
          </div>
        </div>
      </div>
    </header>`;
  }

  function statusMarkup() {
    const info = statusInfo(S.chat.phase);
    return `<span class="status-dot ${info.cls}" aria-hidden="true"></span><span>${esc(info.text)}</span>`;
  }

  function drawerHTML(active) {
    const projects = D.projects
      .map((p) => {
        const expanded = p.id === S.composer.project;
        const sessions = expanded
          ? `<div class="drawer-sessions">${p.sessions
              .map(
                (s) =>
                  `<button type="button" class="drawer-session ${active === s.id ? "is-active" : ""}" data-action="drawer-session" data-session="${s.id}">${esc(s.title)}</button>`,
              )
              .join("")}</div>`
          : "";
        return `<div class="drawer-project">
          <button type="button" class="drawer-project-row" data-action="drawer-project" data-project="${p.id}" aria-expanded="${expanded}">
            ${ic(expanded ? "folderOpen" : "folder")}<span>${esc(p.name)}</span>
          </button>
          ${sessions}
        </div>`;
      })
      .join("");
    return `<div class="drawer-scrim" data-action="close-overlay" aria-hidden="true"></div>
      <aside class="m-drawer" role="dialog" aria-modal="true" aria-label="导航" tabindex="-1">
        <div class="drawer-head">
          <span class="brand-lockup">${logo()}<span>Larness</span></span>
          <button type="button" class="icon-btn" data-action="close-overlay" aria-label="关闭导航" data-autofocus>${ic("x")}</button>
        </div>
        <div class="drawer-nav">
          <button type="button" class="drawer-row drawer-new" data-action="drawer-new">${ic("plus")}<span>新建对话</span></button>
          <button type="button" class="drawer-row" data-action="drawer-search">${ic("search")}<span>搜索项目或会话</span></button>
          <button type="button" class="drawer-row" data-action="drawer-pending">${ic("inbox")}<span>待处理</span><span class="drawer-meta">2</span></button>
          <button type="button" class="drawer-row" data-action="drawer-automation">${ic("workflow")}<span>自动化</span><span class="drawer-meta is-error">1 项失败</span></button>
          <button type="button" class="drawer-row" data-action="drawer-ops">${ic("server")}<span>运维</span></button>
        </div>
        <div class="drawer-label">项目</div>
        <div class="drawer-projects">${projects}</div>
        <div class="drawer-foot">
          <a class="drawer-row" href="${protoUrl("settings", { theme: S.theme })}" data-action="drawer-settings">${ic("gear")}<span>设置</span></a>
        </div>
      </aside>`;
  }

  function openDrawer(active) {
    const trigger = document.activeElement;
    openOverlay({
      kind: "drawer",
      html: drawerHTML(active),
      returnFocus: trigger,
      initialFocus: ".drawer-head .icon-btn",
    });
  }

  function openWorkspaceSheet(trigger) {
    const items = [
      ["files", "文件", "file", "浏览、编辑与传输"],
      ["git", "Git", "gitBranch", "更改、暂存区与历史"],
      ["terminal", "终端", "terminal", "多终端与快捷键"],
      ["preview", "预览", "monitor", "已登记服务预览"],
      ["services", "服务", "server", "临时开发服务"],
    ]
      .map(
        ([
          tab,
          label,
          icon,
          meta,
        ]) => `<button type="button" class="sheet-item" data-action="workspace-sheet-item" data-tab="${tab}">
          <span class="sheet-item-ic">${ic(icon)}</span>
          <span class="sheet-item-label">${label}</span>
          <span class="sheet-item-meta">${meta}</span>
        </button>`,
      )
      .join("");
    openOverlay({
      kind: "sheet",
      html: sheetHTML({
        title: "工作空间",
        sub: "Larness · 重构登录模块 · 全屏资源页面",
        body: `<div class="sheet-list">${items}</div><p class="sheet-desc" style="padding-top:10px">打开独立资源页面不会停止任务、终端或服务；返回对话保留阅读位置与草稿。</p>`,
      }),
      returnFocus: trigger,
      initialFocus: ".sheet-close",
    });
  }

  function openMoreSheet(trigger) {
    const items = ["重命名会话", "会话详情", "导出会话", "归档会话"]
      .map(
        (
          label,
          i,
        ) => `<button type="button" class="sheet-item" data-action="more-sheet-item" data-index="${i}">
          <span class="sheet-item-label">${label}</span><span class="sheet-item-meta">原型演示</span>${ic("chevronRight", "chev chev-static")}
        </button>`,
      )
      .join("");
    openOverlay({
      kind: "sheet",
      html: sheetHTML({ title: "会话操作", body: `<div class="sheet-list">${items}</div>` }),
      returnFocus: trigger,
      initialFocus: ".sheet-close",
    });
  }

  /* ---------------- Screen: Login ---------------- */

  function mountLogin() {
    app.innerHTML = `<div class="screen login-screen">
      <div class="login-scroll">
        <div class="login-inner">
          <div class="login-block">
            <div class="login-hero">
              <div class="login-logo">${logo()}</div>
              <h1 class="login-title">欢迎使用 Larness</h1>
              <p class="login-domain">larness.local</p>
            </div>
            <div class="login-actions">
              <button type="button" class="login-primary" data-action="mock-login">使用通行密钥登录</button>
              <button type="button" class="login-secondary" data-action="mock-register">注册通行密钥</button>
            </div>
            <div class="login-help">
              <button type="button" class="help-toggle" data-action="toggle-help" aria-expanded="${S.login.help}" aria-controls="login-help">
                <span>无法登录？</span>${ic("chevronDown", "chev")}
              </button>
              <div class="expander" id="login-help" data-open="${S.login.help}">
                <div class="expander-inner" ${S.login.help ? "" : 'inert aria-hidden="true"'}>
                  <div class="login-help-panel">
                    <p>换一台设备：在新设备打开同一地址并注册通行密钥，再在运行 Larness 的主机上批准申请。系统密码管理器会让你在已同步的设备上使用已保存的通行密钥。</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <p class="demo-note">原型演示 · 不连接真实认证</p>
      </div>
      <div class="overlay-root" id="overlay-root"></div>
    </div>`;
    injectToast();
  }

  /* ---------------- Screen: Home (mobile) ---------------- */

  function mountHomeMobile() {
    const activeThemeStatus = "";
    app.innerHTML = `<div class="screen home-mobile ${S.homeMobile.composing ? "is-composing" : ""}" id="screen-home-mobile">
      ${mobileTopbarHTML({ title: "新对话" })}
      <div class="m-home-stage" id="m-home-stage">
        <div class="m-home-hero" id="m-home-hero">
          <div class="m-home-title" id="m-home-title">
            <h1>今天想做什么？</h1>
          </div>
          <div class="m-home-project-row" id="m-home-project-row">
            <button type="button" class="m-project-chip" data-action="open-project" aria-haspopup="dialog" aria-label="目标项目：${esc(currentProject().name)}" data-overlay-trigger data-focus-key="home-mobile-project">
              ${ic("folder")}<span class="m-project-name">${esc(currentProject().name)}</span>${ic("chevronDown", "chev")}
            </button>
          </div>
          <div class="m-home-composer" id="m-home-composer-wrap">
            ${composerMarkup({ id: "composer", includeProject: false, value: S.drafts.homeMobile })}
          </div>
        </div>
      </div>
      <div class="m-home-keyboard-zone" id="home-keyboard-zone"></div>
      <div class="overlay-root" id="overlay-root"></div>
    </div>`;
    injectToast();
    if (S.homeMobile.keyboard) {
      qs("#home-keyboard-zone").innerHTML = keyboardHTML();
    }
    refreshComposer();
    const ta = qs(".composer-input");
    if (ta) autoGrow(ta);
    layoutHomeMobile();
    requestAnimationFrame(() => {
      layoutHomeMobile();
      if (S.homeMobile.composing && ta) {
        html.dataset.modality = "pointer";
        focusEl(ta);
        try {
          ta.setSelectionRange(ta.value.length, ta.value.length);
        } catch {}
      }
    });
  }

  function layoutHomeMobile() {
    const screen = qs("#screen-home-mobile");
    if (!screen) return;
    const stage = qs("#m-home-stage");
    const hero = qs("#m-home-hero");
    const title = qs("#m-home-title");
    const composer = qs("#m-home-composer-wrap .composer");
    if (!stage || !hero || !composer) return;
    const stageH = stage.clientHeight;
    const composing = screen.classList.contains("is-composing");
    const composerH = composer.offsetHeight;
    const projectRow = qs("#m-home-project-row");
    const projectH = projectRow ? projectRow.offsetHeight + (composing ? 10 : 14) : 0;
    let totalH;
    let y;
    if (composing) {
      totalH = projectH + composerH;
      y = Math.max(10, stageH - totalH - 16);
    } else {
      const titleH = title ? title.offsetHeight + 18 : 0;
      totalH = titleH + projectH + composerH;
      y = Math.max(18, Math.round((stageH - totalH) * 0.42));
    }
    hero.style.setProperty("--hero-y", `${Math.round(y)}px`);
  }

  function enterHomeComposing() {
    const screen = qs("#screen-home-mobile");
    if (!screen) return;
    if (screen.classList.contains("is-composing")) {
      layoutHomeMobile();
      return;
    }
    screen.classList.add("is-composing");
    S.homeMobile.composing = true;
    requestAnimationFrame(() => layoutHomeMobile());
    syncToolbar();
  }

  function leaveHomeComposingIfEmpty() {
    const screen = qs("#screen-home-mobile");
    if (!screen) return;
    if (S.homeMobile.keyboard) return;
    if (activeOverlay) return;
    if (S.drafts.homeMobile.trim()) return;
    const active = document.activeElement;
    if (active && active.closest && active.closest(".composer")) return;
    screen.classList.remove("is-composing");
    S.homeMobile.composing = false;
    requestAnimationFrame(() => layoutHomeMobile());
    syncToolbar();
  }

  function setHomeMobileKeyboard(on) {
    const zone = qs("#home-keyboard-zone");
    const screen = qs("#screen-home-mobile");
    if (!zone || !screen) return;
    S.homeMobile.keyboard = on;
    if (on) {
      zone.innerHTML = keyboardHTML();
      S.homeMobile.composing = true;
      screen.classList.add("is-composing");
      if (!S.drafts.homeMobile) {
        S.drafts.homeMobile = "把登录页的间距统一一下，先看移动端效果。";
        const ta = qs(".composer-input");
        if (ta) {
          ta.value = S.drafts.homeMobile;
          autoGrow(ta);
        }
        refreshComposer();
      }
      requestAnimationFrame(() => {
        layoutHomeMobile();
        const ta = qs(".composer-input");
        if (ta) {
          html.dataset.modality = "pointer";
          focusEl(ta);
          try {
            ta.setSelectionRange(ta.value.length, ta.value.length);
          } catch {}
        }
      });
    } else {
      zone.innerHTML = "";
      requestAnimationFrame(() => layoutHomeMobile());
    }
    syncToolbar();
  }

  /* ---------------- Screen: Chat ---------------- */

  function mountChat() {
    const phase = S.chat.phase;
    app.innerHTML = `<div class="screen chat-screen" id="screen-chat">
      ${mobileTopbarHTML({ title: "重构登录模块", statusHTML: statusMarkup() })}
      <div class="chat-main">
        <div class="chat-scroll" id="chat-scroll">
          <div class="chat-thread" id="chat-thread"></div>
        </div>
        <button type="button" class="jump-latest" id="jump-latest" data-action="jump-latest" hidden>${ic("arrowDown")}<span>回到最新</span></button>
        <div class="chat-dock" id="chat-dock">
          <div class="chat-dock-inner">
            <div id="pending-zone"></div>
            <div id="composer-slot">
              ${composerMarkup({ id: "composer", includeProject: false, value: S.drafts.chat })}
            </div>
          </div>
        </div>
      </div>
      <div id="chat-keyboard-zone"></div>
      <div class="overlay-root" id="overlay-root"></div>
    </div>`;
    injectToast();
    if (S.chat.keyboard) {
      qs("#chat-keyboard-zone").innerHTML = keyboardHTML();
    }
    renderChatThread({ scroll: false });
    renderChatPending();
    refreshComposer();
    // reconnect banner if initial reconnecting
    if (phase === "reconnecting") addReconnectBanner();
    const sc = qs("#chat-scroll");
    if (sc) {
      sc.addEventListener(
        "scroll",
        () => {
          onChatScroll(sc, qs("#chat-topbar"), qs("#jump-latest"));
          S.chat.scrollTop = sc.scrollTop;
        },
        { passive: true },
      );
    }
    requestAnimationFrame(() => {
      initialChatScroll();
      const ta = qs(".composer-input");
      if (ta) autoGrow(ta);
      if (S.chat.keyboard && ta) {
        html.dataset.modality = "pointer";
        focusEl(ta);
        try {
          ta.setSelectionRange(ta.value.length, ta.value.length);
        } catch {}
      }
    });
  }

  function scrollTargetTop(sc, target, offset = 70) {
    if (!sc || !target) return;
    const scRect = sc.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    const top = tRect.top - scRect.top + sc.scrollTop;
    const max = Math.max(0, sc.scrollHeight - sc.clientHeight);
    sc.scrollTop = Math.min(max, Math.max(0, top - offset));
  }

  function ensureBottomAboveDock(sc, target, dock, gap = 10) {
    if (!sc || !target || !dock) return;
    const lr = target.getBoundingClientRect();
    const dr = dock.getBoundingClientRect();
    if (lr.bottom > dr.top - gap) {
      const max = Math.max(0, sc.scrollHeight - sc.clientHeight);
      sc.scrollTop = Math.min(max, sc.scrollTop + (lr.bottom - (dr.top - gap)));
    }
  }

  function initialChatScroll() {
    const sc = qs("#chat-scroll");
    if (!sc) return;
    const phase = S.chat.phase;
    if (S.chat.resumeScrollPending) {
      const top = S.chat.resumeScrollTop || 0;
      S.chat.resumeScrollPending = false;
      S.chat.resumeScrollTop = null;
      sc.scrollTop = top;
      onChatScroll(sc, qs("#chat-topbar"), qs("#jump-latest"));
      return;
    }
    if (S.chat.resumeScrollTop != null && S.chat.resumeScrollTop > 0 && !S.chat.scrollMode) {
      sc.scrollTop = S.chat.resumeScrollTop;
      S.chat.resumeScrollTop = null;
      onChatScroll(sc, qs("#chat-topbar"), qs("#jump-latest"));
      return;
    }
    if (S.chat.scrollMode === "top") {
      sc.scrollTop = 0;
    } else if (S.chat.scrollMode === "scrolled") {
      sc.scrollTop = 180;
    } else if (phase === "failed") {
      const fail = sc.querySelector("#current-error") || sc.querySelector(".tl-timeline");
      if (fail) scrollTargetTop(sc, fail, 78);
      else sc.scrollTop = sc.scrollHeight;
    } else if (phase === "completed") {
      const outcome = sc.querySelector(".tl-outcome");
      if (outcome) {
        scrollTargetTop(sc, outcome, 76);
        ensureBottomAboveDock(sc, sc.querySelector(".out-preview-row"), qs("#chat-dock"), 10);
      } else sc.scrollTop = sc.scrollHeight;
    } else if (phase === "question") {
      const qb = sc.querySelector("#question-block");
      if (qb) scrollTargetTop(sc, qb, 132);
      else sc.scrollTop = sc.scrollHeight;
    } else {
      sc.scrollTop = sc.scrollHeight;
    }
    onChatScroll(sc, qs("#chat-topbar"), qs("#jump-latest"));
  }

  function onChatScroll(sc, header, jump) {
    if (header) header.classList.toggle("is-scrolled", sc.scrollTop > 4);
    if (jump) {
      const dist = sc.scrollHeight - sc.scrollTop - sc.clientHeight;
      jump.hidden = dist < 200;
    }
  }

  function scrollChatToBottom(smooth = false) {
    const sc = qs("#chat-scroll") || qs("#collab-chat-scroll");
    if (!sc) return;
    const reduce =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const top = sc.scrollHeight;
    if (smooth && !reduce && typeof sc.scrollTo === "function")
      sc.scrollTo({ top, behavior: "smooth" });
    else sc.scrollTop = top;
  }

  function renderChatThread(opts = {}) {
    const thread = qs("#chat-thread") || qs("#collab-chat-thread");
    if (!thread) return;
    if (thread.id === "chat-thread") {
      thread.innerHTML = threadHTML(S.chat.phase, {
        stoppedFrom: S.chat.stoppedFrom,
        answered: S.chat.answered,
        answerId: S.chat.answerId,
        answerLabel: S.chat.answerLabel,
        reconnecting: S.chat.phase === "reconnecting",
      });
    } else {
      const answerId = S.chat.answerId || "keep";
      thread.innerHTML = threadHTML("completed", {
        answered: true,
        answerId,
        answerLabel: S.chat.answerLabel,
      });
    }
    if (opts.scroll) {
      requestAnimationFrame(() => scrollChatToBottom(opts.smooth));
    }
  }

  function renderChatHeader() {
    const el = qs("#chat-topbar .topbar-status");
    if (el) el.innerHTML = statusMarkup();
  }

  function renderChatPending() {
    const zone = qs("#pending-zone");
    if (!zone) return;
    if (S.chat.phase === "deferred") {
      zone.innerHTML = `<button type="button" class="pending-bar" data-action="reopen-question">
        <span class="pending-ic">${ic("question")}</span>
        <span class="pending-text">${esc(D.question.title)}</span>
        <span class="pending-go">回答</span>
      </button>`;
    } else {
      zone.innerHTML = "";
    }
  }

  function addReconnectBanner() {
    const main = qs(".chat-main");
    if (!main) return;
    main.classList.add("has-reconnect");
    if (qs(".reconnect-banner")) return;
    const htmlStr = `<div class="reconnect-banner" role="status">${ic("alert")}<span>连接已断开，正在同步最新进度…</span><button type="button" data-action="retry-connection">重试</button></div>`;
    main.insertAdjacentHTML("afterbegin", htmlStr);
  }
  function removeReconnectBanner() {
    const b = qs(".reconnect-banner");
    if (b) b.remove();
    const main = qs(".chat-main");
    if (main) main.classList.remove("has-reconnect");
  }

  function cancelStop() {
    if (S.chat.stopTimer) clearTimeout(S.chat.stopTimer);
    if (S.chat.actionTimer) clearTimeout(S.chat.actionTimer);
    S.chat.stopTimer = null;
    S.chat.actionTimer = null;
    S.chat.stopToken += 1;
    S.chat.stopping = false;
    S.chat.actionBusy = false;
  }
  function rerenderChatKeepScroll() {
    const sc = qs("#chat-scroll");
    const top = sc ? sc.scrollTop : 0;
    renderChatThread({ scroll: false });
    renderChatHeader();
    renderChatPending();
    refreshComposer();
    if (sc) sc.scrollTop = top;
  }
  function setExpanderDOM(exp, open) {
    if (!exp) return;
    exp.dataset.open = String(open);
    const inner = exp.querySelector(".expander-inner");
    if (inner) {
      if (open) {
        inner.removeAttribute("inert");
        inner.removeAttribute("aria-hidden");
      } else {
        inner.setAttribute("inert", "");
        inner.setAttribute("aria-hidden", "true");
      }
    }
  }

  function syncChatKeyboard(on) {
    const zone = qs("#chat-keyboard-zone");
    if (!zone) return;
    S.chat.keyboard = on;
    if (on) {
      zone.innerHTML = keyboardHTML();
      if (!S.drafts.chat) {
        S.drafts.chat = "另外，把「忘记密码」入口也居中对齐，并保留现有埋点。";
      }
      refreshComposer();
      requestAnimationFrame(() => {
        const ta = qs(".composer-input");
        if (ta) {
          html.dataset.modality = "pointer";
          focusEl(ta);
          try {
            ta.setSelectionRange(ta.value.length, ta.value.length);
          } catch {}
          autoGrow(ta);
        }
        scrollChatToBottom();
      });
    } else {
      zone.innerHTML = "";
      requestAnimationFrame(() => scrollChatToBottom());
    }
  }

  function refreshChatEverything(opts = {}) {
    renderChatThread({ scroll: false });
    renderChatHeader();
    renderChatPending();
    refreshComposer();
    if (S.chat.phase === "reconnecting") addReconnectBanner();
    else removeReconnectBanner();
    const dock = qs("#chat-dock");
    if (dock) dock.style.display = "";
    if (opts.scroll === "bottom") requestAnimationFrame(() => scrollChatToBottom(opts.smooth));
    else if (opts.scroll === "failed") requestAnimationFrame(() => initialChatScroll());
    if (opts.focus) requestAnimationFrame(() => focusEl(opts.focus));
  }

  function stopRun() {
    if (S.screen !== "chat") return;
    const phase = S.chat.phase;
    if (
      !["running", "question", "deferred", "approval", "failed"].includes(phase) ||
      isActionLocked()
    )
      return;
    if (S.chat.stopTimer) clearTimeout(S.chat.stopTimer);
    if (S.chat.actionTimer) clearTimeout(S.chat.actionTimer);
    S.chat.actionTimer = null;
    S.chat.actionBusy = false;
    const token = ++S.chat.stopToken;
    S.chat.stopping = true;
    const sourcePhase = phase;
    rerenderChatKeepScroll();
    const cfg = composerConfig();
    const slot = qs(".comp-action-slot");
    if (slot) slot.innerHTML = actionSlotHTML(cfg, S.drafts.chat);
    S.chat.stopTimer = setTimeout(() => {
      if (token !== S.chat.stopToken) return;
      S.chat.stopping = false;
      S.chat.stopTimer = null;
      S.chat.stoppedFrom =
        sourcePhase === "running"
          ? "running"
          : sourcePhase === "approval"
            ? "approval"
            : sourcePhase === "failed"
              ? "failed"
              : "question";
      S.chat.phase = "stopped";
      S.chat.keyboard = false;
      const zone = qs("#chat-keyboard-zone");
      if (zone) zone.innerHTML = "";
      S.chat.openSteps.clear();
      S.chat.openFailure = false;
      if (S.screen === "chat")
        refreshChatEverything({ scroll: "bottom", focus: ".composer-input" });
      syncToolbar();
      saveNavState();
    }, 720);
  }

  function applyChatPhase(phase, opts = {}) {
    cancelStop();
    removeReconnectBanner();
    S.chat.phase = phase;
    S.chat.stopping = false;
    S.chat.actionBusy = false;
    if (opts.resetStopped !== false) S.chat.stoppedFrom = "approval";
    S.chat.openSteps.clear();
    S.chat.openResolved = false;
    S.chat.openFailure = false;
    if (phase === "question") {
      S.chat.selection = opts.keepSelection ? S.chat.selection : null;
      S.chat.answered = false;
      S.chat.answerId = null;
    }
    if (phase === "deferred") {
      S.chat.deferredSelection = S.chat.selection;
      S.chat.answered = false;
      S.chat.answerId = null;
    }
    if (!["question", "deferred"].includes(phase)) {
      S.chat.answered = true;
      if (!S.chat.answerId) S.chat.answerId = "keep";
    }
    refreshChatEverything({ scroll: opts.scroll || "bottom", smooth: false, focus: opts.focus });
    syncToolbar();
  }

  function updateQuestionSelectionUI() {
    const locked = isActionLocked();
    qsa(".q-opt").forEach((btn) => {
      const idx = Number(btn.dataset.opt);
      const sel = S.chat.selection === idx;
      btn.classList.toggle("is-selected", sel);
      btn.setAttribute("aria-checked", String(sel));
      btn.disabled = locked;
    });
    const cont = qs(".q-continue");
    if (cont) cont.disabled = S.chat.selection == null || locked;
    const defer = qs(".q-defer");
    if (defer) defer.disabled = locked;
  }

  function toggleStep(stepId, el) {
    const li = el.closest(".tl-step");
    const exp = li ? li.querySelector(".tl-step-detail") : null;
    if (!exp) return;
    const next = exp.dataset.open !== "true";
    setExpanderDOM(exp, next);
    const set = S.chat.openSteps;
    if (next) set.add(stepId);
    else set.delete(stepId);
    el.setAttribute("aria-expanded", String(next));
  }

  function toggleDisclosureSection(expId, btn, openText, closeText) {
    const exp = qs(`#${expId}`);
    if (!exp) return;
    const next = exp.dataset.open !== "true";
    setExpanderDOM(exp, next);
    if (btn) {
      btn.setAttribute("aria-expanded", String(next));
      const label = btn.querySelector("[data-toggle-label]");
      if (label) label.textContent = next ? closeText : openText;
    }
    return next;
  }

  function appendUserMessageExtra(text) {
    const thread = qs("#chat-thread") || qs("#collab-chat-thread");
    if (!thread) return;
    S.chat.extraCount += 1;
    thread.insertAdjacentHTML("beforeend", userMessageHTML(text, { extra: true }));
    const last = thread.lastElementChild;
    if (last) last.classList.add("extra-msg");
    requestAnimationFrame(() => {
      const sc = qs("#chat-scroll") || qs("#collab-chat-scroll");
      if (sc) sc.scrollTop = sc.scrollHeight;
    });
  }

  function sendComposer() {
    const key = currentDraftKey();
    const text = S.drafts[key].trim();
    if (!text) return;
    if (S.screen === "reconnecting") return;
    if (S.screen === "home-mobile") {
      S.drafts.homeMobile = "";
      S.homeMobile.composing = false;
      refreshComposer();
      const sc = qs("#screen-home-mobile");
      if (sc) sc.classList.remove("is-composing");
      requestAnimationFrame(() => layoutHomeMobile());
      showToast("原型演示：已创建新对话（不连接真实执行）");
      syncToolbar();
      return;
    }
    if (S.screen === "home-desktop") {
      S.drafts.homeDesktop = "";
      refreshComposer();
      focusEl(qs(".composer-input"));
      showToast("原型演示：已创建新对话（不连接真实执行）");
      return;
    }
    // chat / collab
    S.drafts[key] = "";
    refreshComposer();
    appendUserMessageExtra(text);
    showToast("原型演示：已作为下一轮消息发送（未连接真实执行）");
    const ta = qs(".composer-input");
    if (ta) {
      ta.value = "";
      autoGrow(ta);
      focusEl(ta);
    }
  }

  /* ---------------- Screen: Mobile workspace (V3.1 new) ---------------- */

  const MWS_TABS = [
    ["files", "文件", "file"],
    ["git", "Git", "gitBranch"],
    ["terminal", "终端", "terminal"],
    ["preview", "预览", "monitor"],
    ["services", "服务", "server"],
  ];
  const MWS_TAB_LABELS = {
    files: "文件",
    git: "Git",
    terminal: "终端",
    preview: "预览",
    services: "服务",
  };

  function wsInitRefs() {
    const w = S.workspace;
    if (!w.transfers) w.transfers = JSON.parse(JSON.stringify(D.workspace.transfers));
    if (!w.gitStaged) w.gitStaged = JSON.parse(JSON.stringify(D.git.staged));
    if (!w.gitChanges) {
      const stagedPaths = new Set(w.gitStaged.map((f) => f.path));
      w.gitChanges = JSON.parse(
        JSON.stringify(D.changedFiles.filter((f) => !stagedPaths.has(f.path))),
      );
    }
    if (!w.gitHistory) w.gitHistory = JSON.parse(JSON.stringify(D.git.history));
    if (!w.terminals) {
      w.terminals = JSON.parse(JSON.stringify(D.workspace.terminals));
      if (initialScreen === "workspace" && initialState === "terminal-disconnected") {
        const t = w.terminals.find((x) => x.id === "t1");
        if (t) t.status = "disconnected";
      }
      if (initialScreen === "workspace" && initialState === "terminal-exited") {
        const t = w.terminals.find((x) => x.id === "t3");
        if (t) t.status = "exited";
      }
      w.terminals.forEach((t) => {
        w.terminalLogs[t.id] = t.lines;
      });
    }
    if (!w.services) w.services = JSON.parse(JSON.stringify(D.workspace.services));
    if (!w.extraTerminals) w.extraTerminals = 1;
  }

  function findWorkspaceNode(path) {
    let nodes = D.tree;
    for (const part of path.split("/")) {
      const found = nodes.find((n) => n.type === "folder" && n.name === part);
      if (!found) return null;
      nodes = found.children || [];
    }
    return nodes;
  }

  function listWorkspaceDir(dirPath) {
    const nodes = dirPath ? findWorkspaceNode(dirPath) : D.tree;
    const list = (nodes || []).map((n) => {
      if (n.type === "folder") {
        return {
          type: "folder",
          name: n.name,
          path: `${dirPath ? dirPath + "/" : ""}${n.name}`,
          count: (n.children || []).length,
        };
      }
      const changed = D.changedFiles.find((f) => f.path === n.path);
      return {
        type: "file",
        name: n.name,
        path: n.path,
        status: n.status || (changed ? changed.status : ""),
      };
    });
    if (!dirPath) {
      ["README.md", "package.json"].forEach((p) => {
        list.push({ type: "file", name: p, path: p, status: "" });
      });
    }
    return list;
  }

  function flattenWorkspaceFiles() {
    const out = [];
    const walk = (nodes) => {
      (nodes || []).forEach((n) => {
        if (n.type === "folder") walk(n.children);
        else out.push({ type: "file", name: n.name, path: n.path, status: n.status || "" });
      });
    };
    walk(D.tree);
    ["README.md", "package.json"].forEach((p) => {
      out.push({ type: "file", name: p, path: p, status: "" });
    });
    return out;
  }

  function wsFileLang(path) {
    const f = D.files[path];
    if (f) return f.lang;
    if (/\.tsx?$/.test(path)) return "tsx";
    if (/\.css$/.test(path)) return "css";
    if (/\.json$/.test(path)) return "json";
    return "md";
  }

  function wsReadFile(path) {
    const w = S.workspace;
    if (w.savedOverrides && Object.prototype.hasOwnProperty.call(w.savedOverrides, path))
      return w.savedOverrides[path];
    if (D.files[path]) return D.files[path].code;
    if (path === "package.json" || path === "README.md")
      return D.files[path] ? D.files[path].code : "";
    const name = path.split("/").pop();
    return `// ${name}\n// 此文件属于登录模块重构范围，原型仅内置关键文件的完整内容。\n// 你可以切换到「编辑」模式体验未保存状态与关闭确认。\n\nexport const placeholder = true;`;
  }

  function wsActiveFilePath() {
    const w = S.workspace;
    return w.editDraftPath && w.sub === "edit" ? w.editDraftPath : w.activeFile;
  }

  function wsIsDirty(path) {
    return Boolean(S.workspace.dirty && S.workspace.dirty[path]);
  }

  function wsTopbarHTML() {
    const tabLabel = MWS_TAB_LABELS[S.workspace.tab] || "工作空间";
    return `<header class="mws-topbar" id="mws-topbar">
      <button type="button" class="mws-back" data-action="mws-back" aria-label="返回对话">${ic("chevronLeft")}<span>对话</span></button>
      <div class="mws-title"><strong>${esc(tabLabel)}</strong><span>Larness · 重构登录模块</span></div>
      <button type="button" class="mws-open-btn" data-action="mws-open-views" aria-label="已打开的视图" aria-haspopup="dialog" data-overlay-trigger>${ic("layers")}<span class="mws-open-dot" aria-hidden="true"></span></button>
    </header>`;
  }

  function wsTabbarHTML() {
    const w = S.workspace;
    return `<nav class="mws-tabbar" aria-label="工作空间资源">
      ${MWS_TABS.map(
        ([
          id,
          label,
          icon,
        ]) => `<button type="button" class="mws-tab ${w.tab === id ? "is-active" : ""}" data-action="mws-tab" data-tab="${id}" role="tab" aria-selected="${w.tab === id}">
          <span class="mws-tab-ic">${ic(icon)}</span><span class="mws-tab-label">${label}</span>
        </button>`,
      ).join("")}
    </nav>`;
  }

  function wsOpenFilesStripHTML() {
    const w = S.workspace;
    const chips = w.openFiles
      .map((path) => {
        const name = path.split("/").pop();
        const active =
          wsActiveFilePath() === path && w.tab === "files" && ["file", "edit"].includes(w.sub);
        return `<button type="button" class="mws-open-chip ${active ? "is-active" : ""}" data-action="mws-open-file" data-path="${esc(path)}">
          ${wsIsDirty(path) ? '<span class="mws-dirty-dot" aria-label="未保存"></span>' : ""}<span>${esc(name)}</span>
        </button>`;
      })
      .join("");
    if (!w.openFiles.length) return "";
    return `<div class="mws-open-strip" aria-label="已打开的文件">
      <span class="mws-open-label">已打开</span>
      <div class="mws-open-scroll">${chips}</div>
    </div>`;
  }

  function wsBreadcrumbsHTML() {
    const w = S.workspace;
    const parts = w.dirPath ? w.dirPath.split("/") : [];
    const crumbs = [
      `<button type="button" class="mws-crumb" data-action="mws-open-folder" data-path="">Larness</button>`,
    ];
    let acc = "";
    parts.forEach((p) => {
      acc = acc ? `${acc}/${p}` : p;
      crumbs.push(
        `<span class="mws-crumb-sep" aria-hidden="true">/</span><button type="button" class="mws-crumb" data-action="mws-open-folder" data-path="${esc(acc)}">${esc(p)}</button>`,
      );
    });
    return `<div class="mws-crumbs">${crumbs.join("")}</div>`;
  }

  function wsFilesListHTML() {
    const w = S.workspace;
    const q = (w.search || "").trim().toLowerCase();
    let entries;
    if (q) {
      entries = flattenWorkspaceFiles().filter((e) => e.path.toLowerCase().includes(q));
    } else {
      entries = listWorkspaceDir(w.dirPath);
    }
    if (!entries.length) {
      return `<div class="mws-empty">${ic("search")}<strong>没有匹配的文件</strong><span>试试文件名或路径中的其他关键词。</span></div>`;
    }
    return entries
      .map((e) => {
        if (e.type === "folder") {
          return `<button type="button" class="mws-file-row is-folder" data-action="mws-open-folder" data-path="${esc(e.path)}">
            <span class="mws-file-ic">${ic("folder")}</span>
            <span class="mws-file-main"><span class="mws-file-name">${esc(e.name)}</span><span class="mws-file-meta">${q ? esc(e.path.replace(/\/?[^/]+$/, "")) : "文件夹"}</span></span>
            <span class="mws-file-count">${q ? "" : `${e.count} 项`}</span>${ic("chevronRight", "chev chev-static mws-row-chev")}
          </button>`;
        }
        const dirty = wsIsDirty(e.path);
        // Status is expressed once (the A/M badge); the secondary line only carries
        // contextual information such as a search path or unsaved state.
        const meta = q ? e.path.split("/").slice(0, -1).join("/") : dirty ? "未保存" : "";
        return `<button type="button" class="mws-file-row" data-action="mws-open-file" data-path="${esc(e.path)}">
          <span class="mws-file-ic">${ic(wsFileLang(e.path) === "md" ? "fileText" : "fileCode")}</span>
          <span class="mws-file-main"><span class="mws-file-name">${esc(e.name)}${dirty ? '<span class="mws-dirty-dot" aria-label="未保存"></span>' : ""}</span>${meta ? `<span class="mws-file-meta">${esc(meta)}</span>` : ""}</span>
          ${e.status ? `<span class="mws-file-status is-${e.status}" aria-label="${e.status === "A" ? "新增" : "修改"}">${e.status}</span>` : ""}
          ${ic("chevronRight", "chev chev-static mws-row-chev")}
        </button>`;
      })
      .join("");
  }

  function wsTransfersHTML() {
    const w = S.workspace;
    const active = w.transfers.filter(
      (t) => t.status === "uploading" || t.status === "downloading",
    ).length;
    const rows = w.transfers
      .map((t) => {
        const done = t.status === "done";
        const label = done
          ? "已完成"
          : t.paused
            ? "已暂停"
            : t.kind === "upload"
              ? "上传中"
              : "下载中";
        return `<li class="mws-transfer ${done ? "is-done" : ""}" data-transfer="${esc(t.id)}">
          <span class="mws-transfer-ic">${ic(t.kind === "upload" ? "upload" : "download")}</span>
          <div class="mws-transfer-main">
            <div class="mws-transfer-top"><span class="mws-transfer-name">${esc(t.name)}</span><span class="mws-transfer-meta">${done ? "已保存" : label}</span></div>
            <div class="mws-transfer-sub"><span>${t.kind === "upload" ? "上传至" : "下载到"} ${esc(t.target)} · ${esc(t.size)}</span><span>${t.progress}%</span></div>
            <div class="mws-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${t.progress}" aria-label="${esc(t.name)} 进度"><span style="width:${t.progress}%"></span></div>
          </div>
        </li>`;
      })
      .join("");
    return `<div class="mws-subpage">
      <div class="mws-subhead">
        <button type="button" class="mws-back-inline" data-action="mws-files-back">${ic("chevronLeft")}<span>文件</span></button>
        <strong>传输</strong>
        <button type="button" class="mws-text-btn" data-action="mws-transfer-pause" ${active ? "" : "disabled"}>${w.transferPaused ? "继续" : "暂停"}</button>
      </div>
      <ul class="mws-transfer-list">${rows}</ul>
      <div class="mws-sub-actions">
        <button type="button" class="btn btn-graphite btn-sm" data-action="mws-upload-demo">${ic("upload")}上传示例文件</button>
        <button type="button" class="btn btn-quiet btn-sm" data-action="mws-download-demo">${ic("download")}下载示例文件</button>
      </div>
      <p class="mws-note">发送给 Agent 的附件与这里的项目文件传输分开管理；关闭页面不会取消已完成的传输。</p>
    </div>`;
  }

  function wsFileViewerHTML() {
    const w = S.workspace;
    const path = wsActiveFilePath();
    if (!path) return wsFilesListHTML();
    const name = path.split("/").pop();
    const dirty = wsIsDirty(path);
    const editing = w.sub === "edit";
    const content = editing
      ? w.editDraft != null
        ? w.editDraft
        : wsReadFile(path)
      : wsReadFile(path);
    const changed = D.changedFiles.find((f) => f.path === path);
    const lang = wsFileLang(path);
    const body = editing
      ? `<textarea class="mws-editor" id="mws-editor" aria-label="编辑 ${esc(name)}" spellcheck="false">${esc(content)}</textarea>`
      : `<div class="code-editor mws-code-view" id="mws-code-view">${codeLines(content, lang)}</div>`;
    return `<div class="mws-subpage mws-fileview">
      <div class="mws-subhead">
        <button type="button" class="mws-back-inline" data-action="mws-files-back">${ic("chevronLeft")}<span>文件</span></button>
        <div class="mws-fileview-title"><strong>${esc(name)}</strong>${dirty ? '<span class="mws-unsaved">未保存</span>' : ""}</div>
        <div class="mws-fileview-actions">
          <button type="button" class="mws-icon-btn" data-action="mws-download" aria-label="下载 ${esc(name)}" title="下载">${ic("download")}</button>
          ${
            editing
              ? `<button type="button" class="mws-save-btn" data-action="mws-save-file" ${dirty ? "" : "disabled"}>保存</button>`
              : `<button type="button" class="mws-text-btn" data-action="mws-toggle-edit">编辑</button>`
          }
        </div>
      </div>
      <div class="mws-file-path">${esc(path)}${changed ? ` · ${changed.status === "A" ? "新增" : "修改"} +${changed.add} −${changed.del}` : ""}</div>
      <div class="mws-file-body ${editing ? "is-editing" : ""}" id="mws-file-body">${body}</div>
      <div class="mws-file-foot">
        ${editing ? `<span>编辑模式 · 原型本地保存</span>` : `<span>${codeLineCount(content)} 行 · ${esc(lang)}</span>`}
        <button type="button" class="mws-text-btn is-danger" data-action="mws-close-file">关闭文件</button>
      </div>
    </div>`;
  }

  function codeLineCount(code) {
    return String(code).split("\n").length;
  }

  function wsFilesHTML() {
    const w = S.workspace;
    if (w.sub === "transfers") return wsTransfersHTML();
    if (w.sub === "edit" || (w.sub === "file" && w.activeFile)) {
      return `${wsOpenFilesStripHTML()}${wsFileViewerHTML()}`;
    }
    const transferActive = w.transfers.filter(
      (t) => t.status === "uploading" || t.status === "downloading",
    ).length;
    return `<div class="mws-subpage mws-files">
      <div class="mws-files-tools">
        ${wsBreadcrumbsHTML()}
        <div class="mws-tool-row">
          <button type="button" class="mws-search-toggle ${w.searchOpen ? "is-active" : ""}" data-action="mws-toggle-search" aria-label="搜索文件" aria-expanded="${w.searchOpen}">${ic("search")}</button>
          <div class="mws-search-wrap ${w.searchOpen || w.search ? "is-open" : ""}" id="mws-search-wrap">
            <input type="search" class="mws-search-input" id="mws-search-input" placeholder="搜索项目文件…" aria-label="搜索文件" value="${esc(w.search)}" />
          </div>
          <button type="button" class="mws-transfer-btn" data-action="mws-open-transfers" aria-label="文件传输，${transferActive} 项进行中">${ic("upload")}${transferActive ? `<span class="mws-badge">${transferActive}</span>` : ""}</button>
        </div>
      </div>
      ${wsOpenFilesStripHTML()}
      <div class="mws-file-list" id="mws-file-list">${wsFilesListHTML()}</div>
      <p class="mws-note">点击文件夹进入目录；打开文件后可查看或编辑。草稿与未保存状态仅在当前页面会话内保留。</p>
    </div>`;
  }

  function ensureMwsGit() {
    wsInitRefs();
  }

  function mwsDiffHTML(path) {
    const file = D.changedFiles.find((f) => f.path === path);
    if (!file) return "";
    const diff = D.diffs[path];
    const parts = path.split("/");
    const name = parts.pop();
    const dir = parts.join("/");
    if (!diff) {
      return `<div class="mws-diff-head"><span class="mws-diff-name">${esc(name)}</span><span class="mws-diff-path">${esc(dir)}</span><span class="diff-stats"><span class="stat-add">+${file.add}</span> <span class="stat-del">−${file.del}</span></span></div>
        <div class="mws-diff-fallback">${ic("fileCode")}<strong>${esc(name)}</strong><span>${file.status === "A" ? "新增" : "修改"} ${file.add} 行，删除 ${file.del} 行。</span><span>原型仅内置关键文件的完整差异，其余文件保留统计与文件列表。</span></div>`;
    }
    let oldNo = 1;
    let newNo = 1;
    const body = diff
      .split("\n")
      .map((line) => {
        if (line.startsWith("@@")) {
          const m = line.match(/@@ -(\d+)/);
          const n = line.match(/\+(\d+)/);
          if (m) oldNo = Number(m[1]);
          if (n) newNo = Number(n[1]);
          return `<div class="diff-line hunk"><span class="diff-ln" aria-hidden="true"></span><span class="diff-sign" aria-hidden="true"></span><span class="diff-text">${esc(line)}</span></div>`;
        }
        if (line.startsWith("+")) {
          const out = `<div class="diff-line add"><span class="diff-ln" aria-hidden="true">${newNo}</span><span class="diff-sign" aria-hidden="true">+</span><span class="diff-text">${esc(line.slice(1))}</span></div>`;
          newNo += 1;
          return out;
        }
        if (line.startsWith("-")) {
          const out = `<div class="diff-line del"><span class="diff-ln" aria-hidden="true">${oldNo}</span><span class="diff-sign" aria-hidden="true">−</span><span class="diff-text">${esc(line.slice(1))}</span></div>`;
          oldNo += 1;
          return out;
        }
        const out = `<div class="diff-line"><span class="diff-ln" aria-hidden="true">${oldNo}</span><span class="diff-sign" aria-hidden="true"></span><span class="diff-text">${esc(line)}</span></div>`;
        oldNo += 1;
        newNo += 1;
        return out;
      })
      .join("");
    return `<div class="mws-diff-head"><span class="mws-diff-name">${esc(name)}</span><span class="mws-diff-path">${esc(dir)}</span><span class="diff-stats"><span class="stat-add">+${file.add}</span> <span class="stat-del">−${file.del}</span></span></div>
      <div class="mws-diff-scroll"><div class="diff-code mws-diff-code">${body}</div></div>`;
  }

  function wsGitHTML() {
    const w = S.workspace;
    ensureMwsGit();
    if (w.gitDiff) {
      return `<div class="mws-subpage mws-git">
        <div class="mws-subhead">
          <button type="button" class="mws-back-inline" data-action="mws-git-back">${ic("chevronLeft")}<span>${w.gitSub === "staged" ? "暂存区" : w.gitSub === "history" ? "历史" : "更改"}</span></button>
          <strong>文件差异</strong><span class="mws-subhead-spacer"></span>
        </div>
        <div class="mws-diff-wrap">${mwsDiffHTML(w.gitDiff)}</div>
        <p class="mws-note">单列行内差异：行号与 + / − 符号辅助辨认；原型只展示关键文件完整差异。</p>
      </div>`;
    }
    const counts = {
      changes: w.gitChanges.length,
      staged: w.gitStaged.length,
      history: w.gitHistory.length,
    };
    const tabs = [
      ["changes", "更改"],
      ["staged", "暂存区"],
      ["history", "历史"],
    ]
      .map(
        ([id, label]) =>
          `<button type="button" class="mws-seg-btn ${w.gitSub === id ? "is-active" : ""}" data-action="mws-git-sub" data-sub="${id}" aria-pressed="${w.gitSub === id}">${label}<span>${counts[id]}</span></button>`,
      )
      .join("");
    let content = "";
    if (w.gitSub === "changes") {
      content = w.gitChanges.length
        ? w.gitChanges
            .map((f) => {
              const parts = f.path.split("/");
              const name = parts.pop();
              return `<li class="mws-git-row">
                <button type="button" class="mws-git-main" data-action="mws-open-diff" data-path="${esc(f.path)}" data-from="changes">
                  <span class="git-file-status ${f.status === "A" ? "is-A" : ""}">${f.status}</span>
                  <span class="mws-git-info"><strong>${esc(name)}</strong><small>${esc(parts.join("/"))}</small></span>
                  <span class="mws-git-stat"><span class="stat-add">+${f.add}</span> <span class="stat-del">−${f.del}</span></span>
                </button>
                <button type="button" class="mws-git-op" data-action="mws-stage-file" data-path="${esc(f.path)}">暂存</button>
              </li>`;
            })
            .join("")
        : `<li class="mws-empty">${ic("checkCircle")}<strong>工作区没有未暂存更改</strong><span>新的修改会出现在这里。</span></li>`;
      content = `<ul class="mws-git-list">${content}</ul>`;
    } else if (w.gitSub === "staged") {
      content = w.gitStaged.length
        ? `<ul class="mws-git-list">${w.gitStaged
            .map((f) => {
              const parts = f.path.split("/");
              const name = parts.pop();
              return `<li class="mws-git-row">
                <button type="button" class="mws-git-main" data-action="mws-open-diff" data-path="${esc(f.path)}" data-from="staged">
                  <span class="git-file-status ${f.status === "A" ? "is-A" : ""}">${f.status}</span>
                  <span class="mws-git-info"><strong>${esc(name)}</strong><small>${esc(parts.join("/"))}</small></span>
                  <span class="mws-git-stat"><span class="stat-add">+${f.add}</span> <span class="stat-del">−${f.del}</span></span>
                </button>
                <button type="button" class="mws-git-op" data-action="mws-unstage-file" data-path="${esc(f.path)}">取消</button>
              </li>`;
            })
            .join("")}</ul>
          <div class="mws-git-commit">
            <button type="button" class="btn btn-graphite btn-sm" data-action="mws-open-commit">${ic("check")}提交 ${w.gitStaged.length} 个文件</button>
            <span>提交只包含暂存区内容</span>
          </div>`
        : `<div class="mws-empty">${ic("layers")}<strong>暂存区为空</strong><span>先在「更改」中暂存要提交的文件。</span></div>`;
    } else {
      content = `<ul class="mws-history-list">${w.gitHistory
        .map(
          (
            c,
          ) => `<li><button type="button" class="mws-history-row" data-action="mws-open-commit-info" data-hash="${esc(c.hash)}">
            <span class="mws-history-dot" aria-hidden="true"></span>
            <span class="mws-history-main"><strong>${esc(c.title)}</strong><small>${esc(c.hash)} · ${esc(c.author)} · ${esc(c.time)}</small></span>
            <span class="mws-history-meta"><span>${c.files} 个文件</span><span class="stat-add">+${c.add}</span> <span class="stat-del">−${c.del}</span></span>
          </button></li>`,
        )
        .join("")}</ul>`;
    }
    return `<div class="mws-subpage mws-git">
      <div class="mws-git-head">
        <span class="branch-pill">${ic("gitBranch")}${esc(D.scenario.branch)}</span>
        <span class="mws-git-total"><span class="stat-add">+${D.stats.added}</span> <span class="stat-del">−${D.stats.deleted}</span></span>
      </div>
      <div class="mws-seg" role="group" aria-label="Git 视图">${tabs}</div>
      ${content}
      <p class="mws-note">Git 写操作沿用项目锁与原有校验；原型仅本地模拟暂存与提交。</p>
    </div>`;
  }

  function wsTermStatus(term) {
    if (term.id === S.workspace.terminalId && S.workspace.terminalDisconnected)
      return "disconnected";
    if (term.status === "disconnected") return "disconnected";
    return term.status;
  }

  function wsTerminalOutputHTML(term) {
    const lines = S.workspace.terminalLogs[term.id] || [];
    return lines.map((l) => `<div class="term-line is-${l.tone}">${esc(l.text)}</div>`).join("");
  }

  function wsActiveTerminal() {
    wsInitRefs();
    return (
      S.workspace.terminals.find((t) => t.id === S.workspace.terminalId) || S.workspace.terminals[0]
    );
  }

  function wsTerminalBodyHTML() {
    const w = S.workspace;
    const term = wsActiveTerminal();
    const status = wsTermStatus(term);
    const connected = status === "connected" || status === "running";
    const readonly = Boolean(term.readonly);
    const inputDisabled = !connected || readonly;
    const banner =
      status === "disconnected"
        ? `<div class="mws-term-banner is-warn" role="status">${ic("wifiOff")}<span>连接已断开 · 显示最后一次输出，无法确认进程状态</span><button type="button" data-action="mws-term-reconnect">重新连接</button></div>`
        : status === "exited"
          ? `<div class="mws-term-banner is-idle" role="status">${ic("stop")}<span>进程已退出${term.exitCode != null ? ` · code ${term.exitCode}` : ""} · 终端视图仍可查看</span><button type="button" data-action="mws-term-restart">重新启动终端</button></div>`
          : "";
    return `<div class="mws-subpage mws-terminal ${w.terminalFullscreen ? "is-fullscreen" : ""}">
      <div class="mws-term-bar">
        <div class="mws-term-tabs" role="tablist" aria-label="终端列表">
          ${w.terminals
            .map(
              (t) =>
                `<button type="button" class="mws-term-tab ${t.id === w.terminalId ? "is-active" : ""}" role="tab" aria-selected="${t.id === w.terminalId}" data-action="mws-term-select" data-term="${t.id}">
                  <span class="status-dot ${t.status === "disconnected" ? "is-warn" : t.status === "exited" ? "is-idle" : "is-success"}" aria-hidden="true"></span><span>${esc(t.name)}</span>
                </button>`,
            )
            .join("")}
          <button type="button" class="mws-term-add" data-action="mws-term-new" aria-label="新建终端" title="新建终端">${ic("plus")}</button>
        </div>
        <div class="mws-term-tools">
          <button type="button" class="mws-term-tool ${w.terminalKeyboard ? "is-active" : ""}" data-action="mws-term-keyboard-toggle" aria-label="切换终端快捷键与模拟键盘" aria-pressed="${w.terminalKeyboard}" title="快捷键与键盘">${ic("keyboard")}</button>
          <button type="button" class="mws-term-tool" data-action="mws-term-fullscreen" aria-label="${w.terminalFullscreen ? "退出全屏终端" : "终端全屏"}" title="${w.terminalFullscreen ? "退出全屏" : "全屏"}">${ic(w.terminalFullscreen ? "minimize" : "maximize")}</button>
          <button type="button" class="mws-term-tool is-rotate" data-action="mws-term-landscape" aria-label="${w.terminalLandscape ? "退出横屏布局" : "横屏布局"}" aria-pressed="${w.terminalLandscape}" title="横屏布局">横屏</button>
          <button type="button" class="mws-term-tool is-danger" data-action="mws-term-terminate" aria-label="终止终端" title="终止终端">${ic("trash")}</button>
        </div>
      </div>
      ${banner}
      <div class="mws-term-output" id="mws-term-output" tabindex="0" aria-label="${esc(term.title || term.name)} 输出">${wsTerminalOutputHTML(term)}<div class="term-line is-prompt"><span class="term-prompt">larness@studio</span> <span class="term-dim">${esc(term.cwd)} %</span> <span class="term-cursor" aria-hidden="true"></span></div></div>
      <div class="mws-term-quickkeys" aria-label="终端快捷键">
        <button type="button" class="term-key" data-action="mws-term-key" data-key="Esc">Esc</button>
        <button type="button" class="term-key" data-action="mws-term-key" data-key="Tab">Tab</button>
        <button type="button" class="term-key" data-action="mws-term-key" data-key="Ctrl" aria-haspopup="menu" data-overlay-trigger>Ctrl</button>
        <button type="button" class="term-key" data-action="mws-term-key" data-key="Alt" aria-haspopup="menu" data-overlay-trigger>Alt</button>
        <button type="button" class="term-key" data-action="mws-term-key" data-key="Up" aria-label="上一个命令">↑</button>
        <button type="button" class="term-key" data-action="mws-term-key" data-key="Down" aria-label="下一个命令">↓</button>
        <button type="button" class="term-key" data-action="mws-term-key" data-key="Left" aria-label="光标左移">←</button>
        <button type="button" class="term-key" data-action="mws-term-key" data-key="Right" aria-label="光标右移">→</button>
        <button type="button" class="term-key" data-action="mws-term-copy">复制</button>
        <button type="button" class="term-key" data-action="mws-term-paste">粘贴</button>
      </div>
      <div class="mws-term-inputrow">
        <span class="mws-term-owner ${readonly ? "is-readonly" : ""}" id="mws-term-owner">${readonly ? "仅查看 · 输入控制权：" + esc(term.owner) : status === "exited" ? "终端已退出" : status === "disconnected" ? "连接已断开" : "输入控制权：此设备"}</span>
        <div class="mws-term-inputwrap">
          <span class="mws-term-prompt" aria-hidden="true">%</span>
          <input type="text" class="mws-term-input" id="mws-term-input" placeholder="${inputDisabled ? (readonly ? "其他设备正在输入，当前为只读" : "当前不可输入") : "输入命令，回车执行"}" aria-label="终端输入" value="${esc(w.terminalInput || "")}" ${inputDisabled ? "disabled" : ""} autocomplete="off" autocapitalize="off" spellcheck="false" />
          <button type="button" class="mws-term-send" data-action="mws-term-send" aria-label="执行命令" ${inputDisabled ? "disabled" : ""}>${ic("cornerDownLeft")}</button>
        </div>
      </div>
    </div>`;
  }

  function wsPreviewServicesHTML() {
    const w = S.workspace;
    const services = w.services.filter((s) => s.registered || s.status === "unavailable");
    const items = services
      .map((s) => {
        const unavailable = s.status === "unavailable" || !s.registered;
        const statusLabel =
          s.status === "running" ? "运行中" : s.status === "stopped" ? "已停止" : "预览不可用";
        const dotCls =
          s.status === "running"
            ? "is-success"
            : s.status === "unavailable"
              ? "is-warn"
              : "is-idle";
        return `<li class="mws-svc-row">
          <button type="button" class="mws-svc-main" data-action="mws-preview-open" data-service="${s.id}">
            <span class="mws-svc-ic">${ic(unavailable ? "serverOff" : "monitor")}</span>
            <span class="mws-svc-info">
              <strong>${esc(s.name)}</strong>
              <small><span class="status-dot ${dotCls}" aria-hidden="true"></span>${statusLabel} · ${esc(s.url)}</small>
            </span>
            ${unavailable ? `<span class="mws-svc-warn">不可用</span>` : ic("chevronRight", "chev chev-static mws-row-chev")}
          </button>
        </li>`;
      })
      .join("");
    return `<div class="mws-subpage mws-preview">
      <div class="mws-preview-head"><strong>已登记的服务</strong><span>${services.length} 个</span></div>
      <ul class="mws-svc-list">${items}</ul>
      <p class="mws-note">${ic("lock")}预览只允许访问已在 ServiceRegistry 登记、绑定 loopback 的本机服务；不加载来源不符或未登记的页面。</p>
    </div>`;
  }

  function wsPreviewPageHTML() {
    const w = S.workspace;
    const svc = w.services.find((s) => s.id === w.previewServiceId) || w.services[0];
    const unavailable = w.previewUnavailable || svc.status === "unavailable" || !svc.registered;
    if (unavailable) {
      return `<div class="mws-subpage mws-preview">
        <div class="mws-subhead">
          <button type="button" class="mws-back-inline" data-action="mws-preview-back">${ic("chevronLeft")}<span>预览</span></button>
          <strong>预览不可用</strong><span class="mws-subhead-spacer"></span>
        </div>
        <div class="mws-preview-unavailable" role="status">
          <span class="mws-unavailable-ic">${ic("serverOff")}</span>
          <strong>${esc(svc.name)} 无法预览</strong>
          <p>${esc(svc.unavailableReason || "该服务未在 ServiceRegistry 登记或当前不可访问，预览代理已拒绝加载。")}</p>
          <p class="mws-preview-constraint">${ic("lock")}Larness 不会降级为同源 iframe。你仍可复制本机地址，在外部浏览器中打开。</p>
          <div class="mws-preview-actions">
            <button type="button" class="btn btn-graphite btn-sm" data-action="mws-preview-copy">复制本机地址</button>
            <button type="button" class="btn btn-quiet btn-sm" data-action="mws-preview-back">返回服务列表</button>
          </div>
        </div>
      </div>`;
    }
    const opt =
      D.question.options.find((o) => o.id === (S.chat.answerId || "keep")) || D.question.options[0];
    return `<div class="mws-subpage mws-preview ${w.previewFullscreen ? "is-fullscreen" : ""}">
      <div class="mws-preview-chrome">
        <button type="button" class="mws-icon-btn" data-action="mws-preview-back" aria-label="返回预览列表">${ic("chevronLeft")}</button>
        <div class="mws-preview-url">${ic("lock")}<span>${esc(svc.url)}</span></div>
        <div class="mws-preview-tools">
          <button type="button" class="mws-icon-btn" data-action="mws-preview-refresh" aria-label="刷新预览" title="刷新">${ic("refresh")}</button>
          <button type="button" class="mws-icon-btn" data-action="mws-preview-external" aria-label="外部打开" title="外部打开">${ic("external")}</button>
          <button type="button" class="mws-icon-btn" data-action="mws-preview-fullscreen" aria-label="${w.previewFullscreen ? "退出全屏" : "全屏预览"}" title="${w.previewFullscreen ? "退出全屏" : "全屏"}">${ic(w.previewFullscreen ? "minimize" : "maximize")}</button>
        </div>
      </div>
      <div class="mws-preview-stage ${w.previewLoading ? "is-loading" : ""}" id="mws-preview-stage">
        <div class="mws-preview-device">${miniLoginHTML(opt.previewDomain !== false)}</div>
        <div class="mws-preview-loading" aria-hidden="true"><span class="stop-busy"></span>正在刷新预览…</div>
      </div>
      <p class="mws-preview-foot">${ic("lock")}已登记服务 · 隔离预览 · 非同源 iframe · 原型模拟页面</p>
    </div>`;
  }

  function wsServiceStatus(svc) {
    return svc.status === "running" ? "运行中" : svc.status === "stopped" ? "已停止" : "不可用";
  }

  function wsServicesHTML() {
    const w = S.workspace;
    wsInitRefs();
    const svc = w.services.find((s) => s.id === w.serviceId) || w.services[0];
    if (w.sub === "logs") {
      const logs = svc.logs || [];
      return `<div class="mws-subpage mws-services">
        <div class="mws-subhead">
          <button type="button" class="mws-back-inline" data-action="mws-service-detail" data-service="${svc.id}">${ic("chevronLeft")}<span>详情</span></button>
          <strong>实时日志</strong>
          <button type="button" class="mws-follow-switch" data-action="mws-service-follow" role="switch" aria-checked="${w.logFollow}" aria-label="跟随最新日志">${w.logFollow ? "跟随中" : "已暂停"}<span class="switch" aria-checked="${w.logFollow}" aria-hidden="true"></span></button>
        </div>
        <div class="mws-log-view" id="mws-log-view" role="log" aria-label="服务日志">
          ${logs.map((l) => `<div class="mws-log-line is-${l.tone}">${esc(l.text)}</div>`).join("")}
        </div>
        <div class="mws-log-foot">
          <span>${w.logFollow ? "自动跟随最新日志" : "已暂停自动跟随，向上阅读不会被抢占"}</span>
          ${w.logFollow ? "" : `<button type="button" class="mws-text-btn" data-action="mws-service-bottom">回到最新</button>`}
        </div>
      </div>`;
    }
    if (w.sub === "detail" && svc) {
      const running = svc.status === "running";
      const unavailable = svc.status === "unavailable";
      return `<div class="mws-subpage mws-services">
        <div class="mws-subhead">
          <button type="button" class="mws-back-inline" data-action="mws-services-list">${ic("chevronLeft")}<span>服务</span></button>
          <strong>服务详情</strong><span class="mws-subhead-spacer"></span>
        </div>
        <div class="mws-svc-detail-head">
          <span class="mws-svc-detail-name">${esc(svc.name)}</span>
          <span class="mws-svc-state is-${svc.status}"><span class="status-dot ${running ? "is-success" : unavailable ? "is-warn" : "is-idle"}" aria-hidden="true"></span>${wsServiceStatus(svc)}</span>
          <span class="mws-svc-command"><code>${esc(svc.command)}</code></span>
        </div>
        <dl class="mws-detail-list">
          <div><dt>项目</dt><dd>Larness</dd></div>
          <div><dt>地址</dt><dd><code>${esc(svc.url)}</code></dd></div>
          <div><dt>端口</dt><dd>${svc.port}</dd></div>
          <div><dt>PID</dt><dd>${svc.pid != null ? svc.pid : "—"}</dd></div>
          <div><dt>运行时长</dt><dd>${esc(svc.uptime)}</dd></div>
          <div><dt>内存</dt><dd>${esc(svc.memory)}</dd></div>
        </dl>
        <div class="mws-svc-actions">
          <button type="button" class="btn btn-graphite btn-sm" data-action="mws-preview-open" data-service="${svc.id}" ${running && svc.registered ? "" : "disabled"}>${ic("monitor")}打开预览</button>
          <button type="button" class="btn btn-quiet btn-sm" data-action="mws-service-logs" data-service="${svc.id}">${ic("terminal")}查看日志</button>
        </div>
        <div class="mws-svc-lifecycle">
          ${
            running
              ? `<button type="button" class="mws-danger-row" data-action="mws-service-stop" data-service="${svc.id}" ${S.ops.busy ? "disabled" : ""}>${ic("stop")}<span>停止开发服务</span><small>终止本机开发服务进程</small></button>`
              : svc.status === "stopped"
                ? `<button type="button" class="mws-primary-row" data-action="mws-service-start" data-service="${svc.id}" ${S.ops.busy ? "disabled" : ""}>${ic("play")}<span>${S.ops.busy ? "正在启动…" : "启动开发服务"}</span><small>使用原命令重新启动</small></button>`
                : ""
          }
        </div>
        <p class="mws-note">关闭预览或返回对话不会停止服务；停止服务是独立操作。正式 PM2 应用请在「运维」中管理。</p>
        <button type="button" class="mws-link-row" data-action="open-ops-from-ws">${ic("server")}<span>前往运维查看正式应用</span>${ic("chevronRight", "chev chev-static")}</button>
      </div>`;
    }
    const rows = w.services
      .map((s) => {
        const running = s.status === "running";
        return `<li class="mws-service-row">
          <button type="button" class="mws-service-main" data-action="mws-service-detail" data-service="${s.id}">
            <span class="mws-svc-ic">${ic(running ? "server" : s.status === "unavailable" ? "serverOff" : "server")}</span>
            <span class="mws-svc-info"><strong>${esc(s.name)}</strong><small><span class="status-dot ${running ? "is-success" : s.status === "unavailable" ? "is-warn" : "is-idle"}" aria-hidden="true"></span>${wsServiceStatus(s)} · ${esc(s.command)}</small></span>
            ${ic("chevronRight", "chev chev-static mws-row-chev")}
          </button>
        </li>`;
      })
      .join("");
    return `<div class="mws-subpage mws-services">
      <div class="mws-preview-head"><strong>临时开发服务</strong><span>${w.services.length} 个 · 项目 Larness</span></div>
      <ul class="mws-svc-list">${rows}</ul>
      <button type="button" class="mws-link-row" data-action="open-ops-from-ws">${ic("server")}<span>前往运维查看正式应用</span>${ic("chevronRight", "chev chev-static")}</button>
      <p class="mws-note">这里是项目临时开发服务；正式 PM2 应用归「运维」。停止、关闭预览与终止终端是三种不同操作。</p>
    </div>`;
  }

  function wsBodyHTML() {
    const w = S.workspace;
    if (w.tab === "files") return wsFilesHTML();
    if (w.tab === "git") return wsGitHTML();
    if (w.tab === "terminal") return wsTerminalBodyHTML();
    if (w.tab === "preview")
      return w.sub === "preview-page" || w.sub === "preview-unavailable"
        ? wsPreviewPageHTML()
        : wsPreviewServicesHTML();
    return wsServicesHTML();
  }

  function mountWorkspace() {
    wsInitRefs();
    const w = S.workspace;
    const cls = [
      w.tab === "terminal" && w.terminalFullscreen ? "is-term-fullscreen" : "",
      w.tab === "terminal" && w.terminalLandscape ? "is-landscape" : "",
      w.tab === "terminal" && w.terminalKeyboard ? "is-term-keyboard" : "",
      w.tab === "preview" && w.previewFullscreen ? "is-preview-fullscreen" : "",
    ]
      .filter(Boolean)
      .join(" ");
    app.innerHTML = `<div class="screen mws-screen ${cls}" id="screen-workspace" data-tab="${w.tab}">
      ${wsTopbarHTML()}
      <main class="mws-body" id="mws-body">${wsBodyHTML()}</main>
      ${w.tab === "terminal" && w.terminalKeyboard ? `<div class="mws-keyboard-zone" id="mws-keyboard-zone">${keyboardHTML()}</div>` : ""}
      ${wsTabbarHTML()}
      <div class="overlay-root" id="overlay-root"></div>
    </div>`;
    injectToast();
    const body = qs("#mws-body");
    if (body) {
      body.addEventListener("scroll", () => onMwsScroll(), { passive: true });
    }
    layoutWorkspaceScroll();
    if (w.tab === "terminal") {
      requestAnimationFrame(() => {
        const out = qs("#mws-term-output");
        if (out) out.scrollTop = out.scrollHeight;
      });
    }
  }

  function onMwsScroll() {
    const body = qs("#mws-body");
    const topbar = qs("#mws-topbar");
    if (body && topbar) topbar.classList.toggle("is-scrolled", body.scrollTop > 4);
  }

  function layoutWorkspaceScroll() {
    const w = S.workspace;
    const body = qs("#mws-body");
    if (!body) return;
    const key = `${w.tab}:${w.sub}:${w.tab === "files" ? w.dirPath : ""}:${w.tab === "files" ? wsActiveFilePath() : ""}:${w.tab === "git" ? w.gitSub : ""}`;
    const top = w.scroll[key] || 0;
    if (!w.activeTabFocus) body.scrollTop = top;
    onMwsScroll();
  }

  function rerenderWorkspace(opts = {}) {
    const body = qs("#mws-body");
    const top = body ? body.scrollTop : 0;
    const w = S.workspace;
    const key = `${w.tab}:${w.sub}:${w.tab === "files" ? w.dirPath : ""}:${w.tab === "files" ? wsActiveFilePath() : ""}:${w.tab === "git" ? w.gitSub : ""}`;
    if (!opts.keepScroll) w.scroll[key] = top;
    mountWorkspace();
    if (opts.keepScroll) {
      const nb = qs("#mws-body");
      if (nb) nb.scrollTop = top;
    }
    if (opts.focusTab) {
      requestAnimationFrame(() => focusEl(qs(".mws-tab.is-active")));
    }
    if (opts.focus) {
      requestAnimationFrame(() => focusEl(qs(opts.focus)));
    }
    syncToolbar();
  }

  function wsOpenFile(path, opts = {}) {
    const w = S.workspace;
    if (!w.openFiles.includes(path)) w.openFiles.unshift(path);
    w.activeFile = path;
    w.sub = opts.edit ? "edit" : "file";
    if (opts.edit) {
      w.editDraft = wsReadFile(path);
      w.editDraftPath = path;
    } else {
      w.editDraft = null;
      w.editDraftPath = null;
    }
    rerenderWorkspace({ focus: opts.edit ? "#mws-editor" : null });
  }

  function wsCloseActiveFile() {
    const w = S.workspace;
    const path = wsActiveFilePath();
    if (!path) return;
    if (wsIsDirty(path)) {
      openDirtyCloseSheet(path, document.activeElement);
      return;
    }
    wsDoCloseFile(path, false);
  }

  function wsDoCloseFile(path, save) {
    const w = S.workspace;
    if (save && w.editDraft != null) {
      w.savedOverrides[path] = w.editDraft;
      delete w.dirty[path];
    }
    if (!save) delete w.dirty[path];
    w.openFiles = w.openFiles.filter((p) => p !== path);
    if (w.activeFile === path) w.activeFile = w.openFiles[0] || null;
    w.editDraft = null;
    w.editDraftPath = null;
    w.sub = w.activeFile ? "file" : "";
    rerenderWorkspace({ focusTab: !w.activeFile });
  }

  function openDirtyCloseSheet(path, trigger) {
    const name = path.split("/").pop();
    openOverlay({
      kind: "sheet",
      html: sheetHTML({
        title: "保存对「" + esc(name) + "」的更改？",
        sub: "此文件有未保存的修改。原型中的保存不会写入真实项目文件。",
        body: `<div class="mws-confirm-actions">
          <button type="button" class="btn btn-graphite" data-action="mws-save-close-file" data-path="${esc(path)}">保存并关闭</button>
          <button type="button" class="btn btn-quiet" data-action="mws-discard-close-file" data-path="${esc(path)}">放弃更改</button>
          <button type="button" class="btn btn-text" data-action="close-overlay">取消</button>
        </div>`,
      }),
      returnFocus: trigger,
      initialFocus: ".sheet-close",
    });
  }

  function openMwsViewsSheet(trigger) {
    const w = S.workspace;
    const filesHTML = w.openFiles
      .map((p) => {
        const name = p.split("/").pop();
        return `<button type="button" class="sheet-item" data-action="mws-open-file" data-path="${esc(p)}">
          <span class="sheet-item-ic">${ic("fileCode")}</span><span class="sheet-item-label">${esc(name)}${wsIsDirty(p) ? " · 未保存" : ""}</span><span class="sheet-item-meta">文件</span>
        </button>`;
      })
      .join("");
    const others = [
      ["git", "Git 工作区", "gitBranch"],
      ["terminal", "终端 · " + wsActiveTerminal().name, "terminal"],
      ["preview", "预览 · 已登记服务", "monitor"],
      ["services", "临时开发服务", "server"],
    ]
      .map(
        ([tab, label, icon]) =>
          `<button type="button" class="sheet-item" data-action="mws-open-view" data-tab="${tab}"><span class="sheet-item-ic">${ic(icon)}</span><span class="sheet-item-label">${esc(label)}</span>${ic("chevronRight", "chev chev-static")}</button>`,
      )
      .join("");
    openOverlay({
      kind: "sheet",
      html: sheetHTML({
        title: "已打开的视图",
        sub: "隐藏视图不会终止终端、服务或任务",
        body: `<div class="sheet-list">${filesHTML}${others}</div>`,
      }),
      returnFocus: trigger,
      initialFocus: ".sheet-close",
    });
  }

  function openServiceStopConfirm(svc, trigger) {
    openOverlay({
      kind: "alert",
      html: alertHTML({
        title: "停止开发服务？",
        desc: `将停止「${svc.name}」及其本机开发服务进程（端口 ${svc.port}）。停止后预览与访问地址将不可用，但不会删除项目文件，也不会影响其他服务。`,
        confirmLabel: "停止服务",
        confirmAction: "mws-confirm-service-stop",
        danger: true,
      }),
      returnFocus: trigger,
    });
  }

  function openTerminateConfirm(term, trigger) {
    openOverlay({
      kind: "alert",
      html: alertHTML({
        title: "终止终端？",
        desc: `将终止「${term.name}」终端及其受管进程。返回对话或关闭整个工作空间视图不会终止终端；此操作只有显式确认才会执行。`,
        confirmLabel: "终止终端",
        confirmAction: "mws-confirm-term-terminate",
        danger: true,
      }),
      returnFocus: trigger,
    });
  }

  function ensureTransferTicker() {
    const w = S.workspace;
    if (w.transferTimer) return;
    w.transferTimer = setInterval(() => {
      if (S.screen !== "workspace") return;
      let changed = false;
      w.transfers.forEach((t) => {
        if ((t.status === "uploading" || t.status === "downloading") && !t.paused) {
          t.progress = Math.min(100, t.progress + 9);
          changed = true;
          if (t.progress >= 100) {
            t.progress = 100;
            t.status = "done";
          }
        }
      });
      if (
        changed &&
        S.screen === "workspace" &&
        S.workspace.tab === "files" &&
        S.workspace.sub === "transfers"
      ) {
        const list = qs(".mws-transfer-list");
        if (list) {
          const tmp = document.createElement("div");
          tmp.innerHTML = wsTransfersHTML();
          const newList = tmp.querySelector(".mws-transfer-list");
          if (newList) list.innerHTML = newList.innerHTML;
          const pauseBtn = qs('[data-action="mws-transfer-pause"]');
          const active = w.transfers.filter(
            (t) => t.status === "uploading" || t.status === "downloading",
          ).length;
          if (pauseBtn) {
            pauseBtn.disabled = !active;
            pauseBtn.textContent = w.transferPaused ? "继续" : "暂停";
          }
        }
      }
    }, 900);
  }

  function appendTerminalOutput(termId, lines) {
    const w = S.workspace;
    if (!w.terminalLogs[termId]) w.terminalLogs[termId] = [];
    lines.forEach((l) => {
      w.terminalLogs[termId].push(l);
    });
  }

  function wsSendTerminalCommand() {
    const w = S.workspace;
    const term = wsActiveTerminal();
    const status = wsTermStatus(term);
    if (!term || term.readonly || !["connected", "running"].includes(status)) return;
    const cmd = String(w.terminalInput || "").trim();
    if (!cmd) return;
    appendTerminalOutput(term.id, [{ tone: "cmd", text: `larness % ${cmd}` }]);
    if (cmd === "clear" || cmd === "cls") {
      w.terminalLogs[term.id] = [];
    } else if (cmd.includes("test")) {
      appendTerminalOutput(term.id, [
        { tone: "dim", text: " ✓ LoginPage.test.tsx (12 tests)" },
        { tone: "ok", text: " Tests  42 passed (42)" },
      ]);
    } else if (cmd.includes("build")) {
      appendTerminalOutput(term.id, [{ tone: "dim", text: " ✓ built in 8.61s" }]);
    } else if (cmd.startsWith("ls")) {
      appendTerminalOutput(term.id, [
        { tone: "dim", text: "apps  docs  packages  package.json  README.md" },
      ]);
    } else if (cmd.includes("lint")) {
      appendTerminalOutput(term.id, [
        { tone: "ok", text: "eslint: 0 problems" },
        { tone: "ok", text: "tsc: no errors" },
      ]);
    } else {
      appendTerminalOutput(term.id, [{ tone: "dim", text: `${cmd}: 完成（原型模拟输出）` }]);
    }
    w.terminalInput = "";
    w.terminalHistoryIdx = -1;
    const input = qs("#mws-term-input");
    if (input) input.value = "";
    const out = qs("#mws-term-output");
    if (out) {
      out.innerHTML = `${wsTerminalOutputHTML(term)}<div class="term-line is-prompt"><span class="term-prompt">larness@studio</span> <span class="term-dim">${esc(term.cwd)} %</span> <span class="term-cursor" aria-hidden="true"></span></div>`;
      out.scrollTop = out.scrollHeight;
    }
    if (input) focusEl(input);
  }

  function openTermModMenu(trigger, key) {
    const items =
      key === "Ctrl"
        ? [
            ["ctrl-c", "Ctrl+C", "发送中断信号"],
            ["ctrl-d", "Ctrl+D", "结束标准输入（EOF）"],
            ["ctrl-l", "Ctrl+L", "清屏"],
          ]
        : [
            ["alt-left", "Alt+←", "光标按词左移"],
            ["alt-right", "Alt+→", "光标按词右移"],
          ];
    openPopover(
      trigger,
      `<p class="popover-title">${key} 快捷操作</p><div class="opt-group">${items
        .map(
          ([id, label, desc]) =>
            `<button type="button" class="opt-row" data-action="mws-term-mod" data-mod="${id}"><span class="opt-row-main"><span class="opt-row-title">${label}</span><span class="opt-row-desc">${desc}</span></span></button>`,
        )
        .join("")}</div>`,
      { role: "menu", label: `${key} 快捷操作`, prefer: "above", initialFocus: ".opt-row" },
    );
  }

  /* ---------------- Shared management space (V3.2) ---------------- */

  function routeForCurrentChatBack() {
    return { screen: "chat", state: chatStateParam() };
  }

  function manageBackInfo() {
    const desktop = window.innerWidth >= 900;
    let prev = null;
    if (navStack.length > 1) prev = navStack[navStack.length - 2];
    if (prev) {
      if (prev.screen === "chat")
        return {
          label: "对话",
          route: routeForCurrentChatBack(),
          href: routeToUrl(routeForCurrentChatBack()),
        };
      if (prev.screen === "home-mobile")
        return { label: "工作空间", route: prev, href: routeToUrl(prev) };
      if (prev.screen === "workspace") {
        const route = {
          screen: "workspace",
          tab: S.workspace.tab || prev.tab || "services",
          sub: S.workspace.sub != null ? S.workspace.sub : prev.sub || "",
        };
        return { label: "工作空间", route, href: routeToUrl(route) };
      }
      if (prev.screen === "settings") {
        const route = { screen: "settings", view: "root" };
        return { label: "设置", route, href: routeToUrl(route) };
      }
      if (prev.screen === "automation")
        return { label: "自动化", route: prev, href: routeToUrl(prev) };
      if (prev.screen === "ops") return { label: "运维", route: prev, href: routeToUrl(prev) };
      if (prev.screen === "home-desktop")
        return { label: "工作空间", route: prev, href: routeToUrl(prev) };
    }
    const from = initialFrom || S.manageFrom || "workspace";
    if (from === "settings") {
      const route = { screen: "settings", view: "root" };
      return { label: "设置", route, href: routeToUrl(route) };
    }
    if (from === "chat") {
      const route = routeForCurrentChatBack();
      return { label: "对话", route, href: routeToUrl(route) };
    }
    if (from === "workspace") {
      const route = desktop
        ? { screen: "home-desktop" }
        : { screen: "workspace", tab: "services", sub: "" };
      return { label: "工作空间", route, href: routeToUrl(route) };
    }
    if (from === "home-mobile") {
      const route = { screen: "home-mobile" };
      return { label: "工作空间", route, href: routeToUrl(route) };
    }
    if (from === "home-desktop") {
      const route = { screen: "home-desktop" };
      return { label: "工作空间", route, href: routeToUrl(route) };
    }
    const route = desktop
      ? { screen: "home-desktop" }
      : { screen: "workspace", tab: "services", sub: "" };
    return { label: "工作空间", route, href: routeToUrl(route) };
  }

  function mgInfoRowsHTML(rows) {
    return `<dl class="mg-info-list">${rows
      .map(
        ([label, value]) =>
          `<div class="detail-info-row mg-info-row"><dt>${esc(label)}</dt><dd>${value}</dd></div>`,
      )
      .join("")}</dl>`;
  }

  function mgCompactNavHTML({
    backAction = "",
    backAttrs = "",
    backLabel = "",
    title = "",
    right = "",
  }) {
    return `<div class="detail-nav mg-compact-nav">
      ${backAction ? `<button type="button" class="detail-back mg-back" data-action="${backAction}" ${backAttrs}>${ic("chevronLeft")}<span>${esc(backLabel)}</span></button>` : `<span class="mg-nav-spacer"></span>`}
      <h1 class="detail-title">${esc(title)}</h1>
      <div class="mg-nav-right">${right}</div>
    </div>`;
  }

  // Settings pages reachable directly from desktop sidebar: mobile uses compact centered nav,
  // desktop uses the same left-aligned 26px/600 title as automation / ops.
  function mgResponsivePageHeadHTML({
    title,
    backLabel = "设置",
    backAction = "settings-back",
    right = "",
  }) {
    return `<div class="mg-page-head mg-responsive-head">
      <button type="button" class="detail-back mg-back mg-responsive-back" data-action="${backAction}">${ic("chevronLeft")}<span>${esc(backLabel)}</span></button>
      <h1 class="detail-title mg-page-title">${esc(title)}</h1>
      <div class="mg-nav-right">${right}</div>
    </div>`;
  }

  // True next-level details: always keep a back affordance (desktop and mobile).
  function mgDetailPageHeadHTML({
    title,
    backLabel = "模型与凭据",
    backAction = "settings-back",
    right = "",
  }) {
    return `<div class="mg-page-head mg-detail-page-head">
      <button type="button" class="detail-back mg-back mg-detail-back" data-action="${backAction}">${ic("chevronLeft")}<span>${esc(backLabel)}</span></button>
      <h1 class="detail-title mg-page-title">${esc(title)}</h1>
      <div class="mg-nav-right">${right}</div>
    </div>`;
  }

  /* ---------------- Screen: Automation ---------------- */

  function automationsList() {
    return D.management.automations;
  }

  function automationBy(id) {
    return automationsList().find((a) => a.id === id) || automationsList()[0];
  }

  function automationById(id) {
    if (!id) return null;
    return automationsList().find((a) => a.id === id) || null;
  }

  /* Automation edit/create context: drafts are explicitly bound to mode + task id. */
  function newAutomationCreateDraft(blank = true) {
    const base = D.management.newAutomation;
    return {
      mode: "create",
      taskId: null,
      name: blank ? "" : base.name,
      schedule: blank ? "" : base.schedule,
      command: blank ? "" : base.command,
      enabled: base.enabled !== false,
      dirty: false,
    };
  }

  function newAutomationEditDraft(task) {
    return {
      mode: "edit",
      taskId: task.id,
      name: task.name || "",
      schedule: task.schedule || "",
      command: task.command || "",
      enabled: task.enabled !== false,
      dirty: false,
    };
  }

  function automationDraftBinding(draft, mode, taskId) {
    if (!draft) return false;
    if (mode === "create") return draft.mode === "create" && draft.taskId == null;
    return (
      draft.mode === "edit" &&
      Boolean(taskId) &&
      draft.taskId === taskId &&
      Boolean(automationById(taskId))
    );
  }

  // Rebuild the editing context from the route + latest persisted data whenever a route is applied.
  // Saved/cancelled drafts are not restored; browser back/forward re-enters edit with current task data.
  function ensureAutomationRouteContext(route) {
    const a = S.automation;
    const view = a.view || "list";
    if (view !== "edit" && view !== "create") {
      a.draft = null;
      a.editError = null;
      return;
    }
    if (view === "create") {
      a.editError = null;
      if (!(a.draft && a.draft.mode === "create" && a.draft.taskId == null)) {
        a.draft = newAutomationCreateDraft(true);
      }
      return;
    }
    const routeTaskId = route && route.task ? route.task : a.activeId;
    if (!route.task && routeTaskId && a.activeId !== routeTaskId) a.activeId = routeTaskId;
    const task = automationById(routeTaskId);
    if (!task) {
      a.draft = null;
      a.editError = { reason: "missing", taskId: routeTaskId || "" };
      return;
    }
    a.activeId = task.id;
    a.editError = null;
    a.draft = newAutomationEditDraft(task);
  }

  function autoStatusText(result, withDot = true) {
    if (!result)
      return `<span class="mg-status is-idle"><span class="status-dot" aria-hidden="true"></span>未运行</span>`;
    if (result.status === "success")
      return `<span class="mg-status is-ok">${withDot ? '<span class="status-dot is-success" aria-hidden="true"></span>' : ic("check")}成功</span>`;
    if (result.status === "failed")
      return `<span class="mg-status is-danger">${ic("alert")}失败</span>`;
    return `<span class="mg-status is-idle">${esc(result.label)}</span>`;
  }

  function automationListMeta(task) {
    if (!task.enabled) return `${esc(task.schedule)} · 已暂停`;
    if (!task.lastResult) return `${esc(task.schedule)} · 尚未运行`;
    if (task.lastResult.status === "failed") return esc(task.schedule);
    return `${esc(task.schedule)} · 上次运行成功`;
  }

  function automationListHTML() {
    const tasks = automationsList();
    const back = manageBackInfo();
    if (!tasks.length) {
      return `<div class="mg-page-inner">
        <div class="mg-primary-head">
          <div class="mg-primary-back-row"><a class="mg-back" href="${back.href}">${ic("chevronLeft")}<span>${esc(back.label)}</span></a></div>
          <div class="mg-primary-title-row"><h1>自动化</h1><button type="button" class="mg-add-btn" data-action="auto-create" aria-label="新建任务">${ic("plus")}<span>新建任务</span></button></div>
        </div>
        <div class="mg-empty">
          <span class="mg-empty-ic">${ic("workflow")}</span>
          <strong>还没有自动化任务</strong>
          <p>按计划运行项目任务，并保留最近执行记录。</p>
          <button type="button" class="btn btn-graphite" data-action="auto-create">${ic("plus")}新建任务</button>
        </div>
      </div>`;
    }
    const rows = tasks
      .map((task) => {
        const failed = task.enabled && task.lastResult && task.lastResult.status === "failed";
        const selected = S.automation.activeId === task.id;
        return `<li class="${selected ? "is-selected" : ""}">
          <div class="mg-list-row ${selected ? "is-selected" : ""}">
            <button type="button" class="mg-list-main" data-action="auto-open" data-id="${task.id}" ${selected ? 'aria-current="true"' : ""}>
              <span class="mg-list-icon tone-blue">${ic("workflow")}</span>
              <span class="mg-list-text">
                <strong>${esc(task.name)}</strong>
                <small>${automationListMeta(task)}</small>
                ${failed ? `<span class="mg-inline-warn">${ic("alert")}<span>上次运行失败</span></span>` : ""}
              </span>
              ${ic("chevronRight", "chev chev-static")}
            </button>
            <button type="button" class="mg-switch-btn" data-action="auto-toggle" data-id="${task.id}" role="switch" aria-checked="${task.enabled}" aria-label="${task.enabled ? "暂停" : "启用"} ${esc(task.name)}"><span class="switch" aria-checked="${task.enabled}" aria-hidden="true"></span></button>
          </div>
        </li>`;
      })
      .join("");
    return `<div class="mg-page-inner">
      <div class="mg-primary-head">
        <div class="mg-primary-back-row"><a class="mg-back" href="${back.href}" data-action="nav-back">${ic("chevronLeft")}<span>${esc(back.label)}</span></a></div>
        <div class="mg-primary-title-row"><h1>自动化</h1><button type="button" class="mg-add-btn" data-action="auto-create" aria-label="新建任务">${ic("plus")}<span>新建任务</span></button></div>
      </div>
      <section class="mg-section" aria-label="自动化任务">
        <h2 class="mg-group-label">任务</h2>
        <ul class="mg-list">${rows}</ul>
      </section>
    </div>`;
  }

  function automationRunRowHTML(r, activeId, taskId, action = "auto-open-run") {
    const selected = activeId === r.id;
    return `<li class="${selected ? "is-selected" : ""}"><div class="mg-list-row ${selected ? "is-selected" : ""}">
      <button type="button" class="mg-list-main" data-action="${action}" data-id="${esc(taskId || "")}" data-run="${r.id}" ${selected ? 'aria-current="true"' : ""}>
        <span class="mg-list-icon ${r.status === "success" ? "tone-gray" : "tone-danger"}">${ic(r.status === "success" ? "check" : "alert")}</span>
        <span class="mg-list-text"><strong>${esc(r.startedAt)} · ${r.status === "success" ? "成功" : "1 项失败"}</strong><small>${esc(r.summary)}</small></span>
        <span class="mg-run-time">${esc(r.duration)}${ic("chevronRight", "chev chev-static")}</span>
      </button>
    </div></li>`;
  }

  function automationDetailHTML(task) {
    const a = S.automation;
    const failed = task.runs.find((r) => r.status === "failed");
    const activeRun = a.runId ? task.runs.find((r) => r.id === a.runId) || task.runs[0] : null;
    let runDetail = "";
    if (activeRun) {
      runDetail = `<div class="mg-run-detail" id="auto-run-detail" data-run-id="${esc(activeRun.id)}">
        <div class="mg-run-detail-head">
          <h3>运行详情</h3>
          ${autoStatusText({ status: activeRun.status, label: activeRun.status === "failed" ? "失败" : "成功" })}
        </div>
        ${mgInfoRowsHTML([
          ["开始时间", esc(activeRun.startedAt)],
          ["耗时", esc(activeRun.duration)],
          ["触发方式", esc(activeRun.trigger)],
        ])}
        <p class="mg-run-summary">${esc(activeRun.summary)}</p>
        <pre class="mg-log" aria-label="运行日志">${esc(activeRun.logs.join("\n"))}</pre>
        ${activeRun.status === "failed" ? `<div class="mg-failure-actions"><button type="button" class="btn btn-graphite btn-sm" data-action="auto-run-now" ${a.busy ? "disabled" : ""}>${a.busy ? "正在重新运行…" : "重试本次任务"}</button><span>重试会保存为一次新的运行记录，不覆盖失败记录。</span></div>` : ""}
      </div>`;
    }
    const nextRunText = automationNextRunLabel(task);
    return `<div class="mg-detail-content" data-active-id="${esc(task.id)}">
      ${mgCompactNavHTML({
        backAction: "auto-list",
        backLabel: "自动化",
        title: "任务详情",
        right: `<button type="button" class="mg-nav-action" data-action="auto-edit" data-id="${task.id}">编辑</button>`,
      })}
      <div class="mg-detail-head">
        <div class="mg-detail-head-row">
          <h1>${esc(task.name)}</h1>
          <button type="button" class="mg-text-btn mg-wide-only" data-action="auto-edit" data-id="${task.id}">编辑</button>
        </div>
        <div class="mg-detail-meta">${
          task.enabled
            ? `${autoStatusText(task.lastResult)}<span>已启用 · 下次运行 ${esc(nextRunText)}</span>`
            : `<span class="mg-status is-idle">${ic("pause")}已暂停</span><span>暂停期间不执行</span>`
        }</div>
      </div>
      <section class="mg-section">
        <h2 class="mg-group-label">任务信息</h2>
        <div class="mg-group">
          ${mgInfoRowsHTML([
            ["项目", esc(task.project)],
            ["命令", `<code class="mg-code-inline">${esc(task.command)}</code>`],
          ])}
        </div>
      </section>
      <section class="mg-section">
        <h2 class="mg-group-label">执行计划</h2>
        <div class="mg-group">
          ${mgInfoRowsHTML([
            ["计划", esc(task.schedule)],
            ["下次运行", esc(nextRunText)],
            ["状态", task.enabled ? "已启用" : "已暂停"],
          ])}
        </div>
      </section>
      <section class="mg-section">
        <div class="mg-group-head">
          <h2 class="mg-group-label">最近运行</h2>
          <button type="button" class="mg-text-btn" data-action="auto-run-now" data-id="${task.id}" ${a.busy ? "disabled" : ""}>${a.busy ? "运行中…" : "立即运行"}</button>
        </div>
        <ul class="mg-list mg-run-list">
          ${task.runs.length ? task.runs.map((r) => automationRunRowHTML(r, a.runId, task.id)).join("") : `<li class="mg-list-row mg-empty-row"><span class="mg-list-text"><small>还没有运行记录</small></span></li>`}
        </ul>
        ${failed && !a.runId ? `<div class="mg-inline-failure"><span>${ic("alert")}上次运行失败：${esc(failed.summary)}</span><button type="button" class="mg-text-btn" data-action="auto-open-run" data-run="${failed.id}">查看并重试</button></div>` : ""}
        ${runDetail}
      </section>
      <section class="mg-section">
        <h2 class="mg-group-label">任务管理</h2>
        <div class="mg-group">
          <button type="button" class="mg-action-row" data-action="auto-toggle" data-id="${task.id}">${ic(task.enabled ? "pause" : "play")}<span>${task.enabled ? "暂停任务" : "启用任务"}</span>${ic("chevronRight", "chev chev-static")}</button>
        </div>
      </section>
    </div>`;
  }

  function automationDraftErrorHTML(title, message) {
    return `<div class="mg-detail-content" data-automation-error="true">
      ${mgCompactNavHTML({
        backAction: "auto-go-list",
        backLabel: "自动化",
        title: "任务详情",
        right: "",
      })}
      <div class="mg-empty">
        <span class="mg-empty-ic">${ic("alert")}</span>
        <strong>${esc(title)}</strong>
        <p>${esc(message)}</p>
        <button type="button" class="btn btn-graphite" data-action="auto-go-list">返回任务列表</button>
      </div>
    </div>`;
  }

  function autoScheduleFieldError(message) {
    const input = qs("#auto-schedule");
    const fieldErr = qs("#auto-schedule-error");
    if (fieldErr) {
      fieldErr.textContent = message || "";
      fieldErr.hidden = !message;
    }
    if (input) {
      if (message) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }
  }

  function autoFormError(message) {
    const err = qs("#auto-form-error");
    if (!err) return;
    err.textContent = message || "";
    err.hidden = !message;
  }

  function clearAutoFormErrors() {
    autoFormError("");
    autoScheduleFieldError("");
  }

  function automationFormHTML() {
    const a = S.automation;
    const isCreate = a.view === "create";
    const d = a.draft;
    if (isCreate) {
      if (!d || d.mode !== "create" || d.taskId != null) {
        return automationDraftErrorHTML(
          "无法打开新建任务",
          "新建表单上下文无效，请返回任务列表后重试。",
        );
      }
    } else {
      if (a.editError && a.editError.reason === "missing") {
        const missingId = a.editError.taskId || a.activeId || "";
        return automationDraftErrorHTML(
          "找不到该自动化任务",
          missingId
            ? `任务 ID「${missingId}」不存在或已被删除，无法打开编辑页面。`
            : "缺少有效的任务 ID，无法打开编辑页面。",
        );
      }
      const task = automationById(a.activeId);
      if (!task) {
        return automationDraftErrorHTML(
          "找不到该自动化任务",
          "任务不存在或已被删除，无法打开编辑页面。",
        );
      }
      if (!d || d.mode !== "edit" || d.taskId !== task.id) {
        return automationDraftErrorHTML(
          "任务编辑上下文不一致",
          "当前草稿不属于该任务，已阻止编辑。请返回任务列表后重新进入。",
        );
      }
    }
    return `<div class="mg-detail-content" data-automation-mode="${isCreate ? "create" : "edit"}" data-task-id="${isCreate ? "" : esc(d.taskId)}">
      ${mgDetailPageHeadHTML({
        title: isCreate ? "新建任务" : "编辑任务",
        backLabel: isCreate ? "自动化" : "任务详情",
        backAction: "auto-back",
      })}
      <form class="mg-form mg-form-card" id="auto-form" novalidate data-mode="${isCreate ? "create" : "edit"}" data-task-id="${isCreate ? "" : esc(d.taskId)}">
        <div class="mg-field"><label for="auto-name">任务名称</label><input id="auto-name" name="name" value="${esc(d.name)}" placeholder="例如：每日依赖健康检查" autocomplete="off" /></div>
        <div class="mg-field"><label for="auto-schedule">运行时间</label><input id="auto-schedule" name="schedule" value="${esc(d.schedule)}" placeholder="例如：每天 09:00" autocomplete="off" aria-describedby="auto-schedule-error" /><span class="mg-field-error" id="auto-schedule-error" hidden></span></div>
        <div class="mg-field"><label for="auto-cmd">执行命令或提示</label><textarea id="auto-cmd" name="command" rows="3" placeholder="要在项目 Larness 中执行的命令">${esc(d.command || "")}</textarea></div>
        <div class="mg-field mg-switch-field"><div><label for="auto-enabled">启用任务</label><small>关闭后保留配置与历史记录，不再按计划运行。</small></div><button type="button" class="mg-switch-btn" data-action="auto-toggle-draft" role="switch" aria-checked="${d.enabled !== false}" aria-label="启用任务"><span class="switch" aria-checked="${d.enabled !== false}" aria-hidden="true"></span></button></div>
        <div class="mg-form-error" id="auto-form-error" role="alert" hidden></div>
        <div class="mg-form-actions">
          <button type="button" class="btn btn-graphite" data-action="auto-save">${isCreate ? "创建任务" : "保存更改"}</button>
          <button type="button" class="btn btn-text" data-action="auto-back">取消</button>
        </div>
      </form>
    </div>`;
  }

  function automationPageHTML() {
    const a = S.automation;
    if (a.view === "edit" || a.view === "create")
      return `<div class="mg-page-inner mg-page-secondary">${automationFormHTML()}</div>`;
    const active = a.activeId ? automationById(a.activeId) : null;
    const view = a.view === "detail" ? "detail" : "list";
    return `<div class="mg-workspace" data-view="${view}">
      <div class="mg-list-pane">${automationListHTML()}</div>
      <div class="mg-detail-pane" id="mg-auto-detail-col">${active ? automationDetailHTML(active) : `<div class="mg-desktop-placeholder"><strong>选择一个自动化任务</strong><span>右侧显示任务配置、最近运行与失败重试入口。</span></div>`}</div>
    </div>`;
  }

  function rerenderAutomationDetail() {
    if (S.screen !== "automation") return;
    const sc = qs("#manage-scroll");
    const top = sc ? sc.scrollTop : 0;
    mountManage({ keepScroll: true, scrollTop: top });
    const nsc = qs("#manage-scroll");
    if (nsc) nsc.scrollTop = top;
  }

  function rerenderOpsDetail() {
    if (S.screen !== "ops") return;
    const sc = qs("#manage-scroll");
    const top = sc ? sc.scrollTop : 0;
    mountManage({ keepScroll: true, scrollTop: top });
    const nsc = qs("#manage-scroll");
    if (nsc) nsc.scrollTop = top;
  }

  function openOpsConfirm(action, app, trigger) {
    S.ops.confirm = { action, id: app.id };
    const isStop = action === "stop";
    openOverlay({
      kind: "alert",
      html: alertHTML({
        title: isStop ? "停止正式应用？" : "重启正式应用？",
        desc: isStop
          ? `将停止正式应用「${app.name}」（项目 ${app.project}，端口 ${app.port}）及其托管进程。停止后该应用将不可访问，其他应用和临时开发服务不受影响。`
          : `将重启正式应用「${app.name}」（项目 ${app.project}，端口 ${app.port}）。重启期间短暂不可用，PID 与内存会重新初始化。`,
        confirmLabel: isStop ? "停止应用" : "重启应用",
        confirmAction: "confirm-ops-action",
        danger: isStop,
      }),
      returnFocus: trigger,
    });
  }

  /* ---------------- Screen: Ops ---------------- */

  function opsAppBy(id) {
    return D.management.opsApps.find((a) => a.id === id) || D.management.opsApps[0];
  }

  function opsStatusText(app) {
    if (app.status === "online")
      return `<span class="mg-status is-ok"><span class="status-dot is-success" aria-hidden="true"></span>运行中</span>`;
    if (app.status === "errored")
      return `<span class="mg-status is-danger">${ic("alert")}异常</span>`;
    return `<span class="mg-status is-idle"><span class="status-dot" aria-hidden="true"></span>已停止</span>`;
  }

  function opsDetailHTML(app) {
    const logs = app.logs || [];
    const online = app.status === "online";
    return `<div class="mg-detail-content" data-active-id="${esc(app.id)}">
      ${mgCompactNavHTML({ backAction: "ops-list", backLabel: "运维", title: "应用详情", right: "" })}
      <div class="mg-detail-head">
        <h1>${esc(app.name)}</h1>
        <div class="mg-detail-meta">${opsStatusText(app)}<span>${esc(app.project)} · ${esc(app.description)}</span></div>
      </div>
      ${app.status === "errored" && app.lastError ? `<div class="mg-error-banner" role="alert">${ic("alert")}<div><strong>应用异常退出</strong><span>${esc(app.lastError)}</span></div></div>` : ""}
      <section class="mg-section">
        <h2 class="mg-group-label">应用信息</h2>
        <div class="mg-group">
          ${mgInfoRowsHTML([
            ["PID", online && app.pid != null ? String(app.pid) : "—"],
            ["端口", String(app.port)],
            ["已运行", online ? esc(app.uptime) : "—"],
            ["重启次数", String(app.restarts)],
            ["启动命令", `<code class="mg-code-inline">${esc(app.command)}</code>`],
          ])}
        </div>
      </section>
      <section class="mg-section">
        <h2 class="mg-group-label">资源使用</h2>
        <div class="mg-group">
          ${mgInfoRowsHTML([
            ["内存", online ? esc(app.memory) : "—"],
            ["CPU", online ? esc(app.cpu) : "—"],
          ])}
        </div>
      </section>
      <section class="mg-section">
        <div class="mg-group-head">
          <h2 class="mg-group-label">日志</h2>
          <button type="button" class="mg-text-btn" data-action="ops-logs" data-app="${app.id}">查看全部</button>
        </div>
        <div class="mg-group mg-log-group">
          <pre class="mg-log" id="ops-log-preview" aria-label="最近日志">${logs.map((l) => `<span class="is-${l.tone}">${esc(l.text)}</span>`).join("\n")}</pre>
        </div>
      </section>
      <section class="mg-section">
        <h2 class="mg-group-label">应用管理</h2>
        <div class="mg-group mg-action-group">
          <div class="mg-ops-actions">
            ${app.status === "online" ? `<button type="button" class="btn btn-graphite btn-sm" data-action="ops-restart" data-app="${app.id}" ${S.ops.busy ? "disabled" : ""}>${S.ops.busy ? "处理中…" : "重启应用"}</button><button type="button" class="btn btn-quiet btn-sm" data-action="ops-stop" data-app="${app.id}" ${S.ops.busy ? "disabled" : ""}>停止应用</button>` : `<button type="button" class="btn btn-graphite btn-sm" data-action="ops-start" data-app="${app.id}" ${S.ops.busy ? "disabled" : ""}>${S.ops.busy ? "启动中…" : "启动应用"}</button>`}
          </div>
          <p class="mg-note">正式应用由 PM2 托管；临时开发服务在工作空间「服务」中管理。</p>
        </div>
      </section>
    </div>`;
  }

  function opsListHTML() {
    const back = manageBackInfo();
    const rows = D.management.opsApps
      .map((app) => {
        const failed = app.status === "errored";
        const selected = S.ops.activeId === app.id;
        return `<li class="${selected ? "is-selected" : ""}">
          <div class="mg-list-row ${selected ? "is-selected" : ""}">
            <button type="button" class="mg-list-main" data-action="ops-detail" data-app="${app.id}" ${selected ? 'aria-current="true"' : ""}>
              <span class="mg-list-icon ${failed ? "tone-danger" : app.status === "online" ? "tone-teal" : "tone-gray"}">${ic("server")}</span>
              <span class="mg-list-text">
                <strong>${esc(app.name)}</strong>
                ${failed ? `<small>${esc(app.project)} · ${esc(app.description)}</small><span class="mg-inline-warn is-danger">${ic("alert")}<span>异常退出 · 连续重启 ${app.restarts} 次</span></span>` : `<small>${esc(app.description)}</small>`}
              </span>
              ${failed ? "" : `<span class="mg-list-status">${opsStatusText(app)}</span>`}
              ${ic("chevronRight", "chev chev-static")}
            </button>
          </div>
        </li>`;
      })
      .join("");
    return `<div class="mg-page-inner">
      <div class="mg-primary-head">
        <div class="mg-primary-back-row"><a class="mg-back" href="${back.href}" data-action="nav-back">${ic("chevronLeft")}<span>${esc(back.label)}</span></a></div>
        <div class="mg-primary-title-row"><h1>运维</h1></div>
      </div>
      <section class="mg-section" aria-label="正式应用">
        <h2 class="mg-group-label">正式应用</h2>
        <ul class="mg-list">${rows}</ul>
      </section>
    </div>`;
  }

  function opsPageHTML() {
    const o = S.ops;
    const active = o.activeId ? opsAppBy(o.activeId) : null;
    if (o.view === "logs" && active) {
      return `<div class="mg-page-inner mg-page-secondary">
        ${mgCompactNavHTML({ backAction: "ops-detail", backAttrs: `data-app="${active.id}"`, backLabel: "详情", title: "日志", right: "" })}
        <div class="mg-log-toolbar">
          <strong>${esc(active.name)}</strong>
          <button type="button" class="mg-follow-btn" data-action="ops-follow" role="switch" aria-checked="${o.follow}" aria-label="跟随最新日志">${o.follow ? "跟随中" : "已暂停"}<span class="switch" aria-checked="${o.follow}" aria-hidden="true"></span></button>
        </div>
        <pre class="mg-log is-full" id="ops-log-full" tabindex="0" aria-label="应用日志">${(active.logs || []).map((l) => `<span class="is-${l.tone}">${esc(l.text)}</span>`).join("\n")}</pre>
        <div class="mg-log-foot">${o.follow ? "自动跟随最新日志" : "已暂停自动跟随"} ${o.follow ? "" : `<button type="button" class="mg-text-btn" data-action="ops-log-bottom">回到最新</button>`}</div>
      </div>`;
    }
    const view = o.view === "detail" ? "detail" : "list";
    return `<div class="mg-workspace" data-view="${view}">
      <div class="mg-list-pane">${opsListHTML()}</div>
      <div class="mg-detail-pane" id="mg-ops-detail-col">${active ? opsDetailHTML(active) : `<div class="mg-desktop-placeholder"><strong>选择一个正式应用</strong><span>右侧先呈现状态与日志，再给出启动、停止、重启等操作。</span></div>`}</div>
    </div>`;
  }

  /* ---------------- Screen: Settings (placeholder until V3.1 management replacement) ---------------- */

  function mountSettingsOld() {
    const root = oldSettingsRootHTML();
    app.innerHTML = `<div class="screen settings-screen" id="screen-settings">
      <div class="settings-scroll" id="settings-scroll">
        <div class="settings-inner" id="settings-root-view">${root}</div>
      </div>
      <div class="overlay-root" id="overlay-root"></div>
    </div>`;
    injectToast();
    if (S.settings.view !== "root") {
      oldOpenSettingsDetail(S.settings.view, true);
    }
    if (S.settings.openSheet === "appearance") {
      S.settings.openSheet = null;
      requestAnimationFrame(() => openAppearanceSheet(qs('[data-focus-key="row-appearance"]')));
    } else if (S.settings.openSheet === "logout") {
      S.settings.openSheet = null;
      requestAnimationFrame(() => openLogoutAlert(qs('[data-focus-key="logout-btn"]')));
    }
  }

  function oldSettingsRootHTML() {
    const groups = D.settings.groups
      .map((g) => {
        const rows = g.rows
          .map((r) => {
            const summary = r.id === "appearance" ? themeSummary() : r.summary;
            return `<button type="button" class="set-row" data-action="settings-row" data-target="${r.id}" data-focus-key="row-${r.id}">
              <span class="set-icon tone-${r.tone}">${ic(r.icon)}</span>
              <span class="set-title">${esc(r.title)}</span>
              ${summary ? `<span class="set-summary" data-row-summary="${r.id}">${esc(summary)}</span>` : ""}
              ${ic("chevronRight", "chev chev-static set-chev")}
            </button>`;
          })
          .join("");
        return `<section class="settings-group" aria-labelledby="sg-${g.id}">
          <h2 class="settings-label" id="sg-${g.id}">${esc(g.title)}</h2>
          <div class="settings-list">${rows}</div>
        </section>`;
      })
      .join("");
    return `<header class="settings-head">
        <a class="settings-back" href="${protoUrl("chat", { theme: S.theme })}" data-focus-key="settings-back-root">${ic("chevronLeft")}<span>返回</span></a>
        <h1>设置</h1>
      </header>
      <div class="settings-groups">${groups}</div>
      <button type="button" class="settings-logout" data-action="open-logout" data-focus-key="logout-btn">退出登录</button>`;
  }

  function themeSummary() {
    if (S.themePref === "system") return "跟随系统";
    return S.themePref === "dark" ? "深色" : "浅色";
  }

  function oldSettingsDetailHTML(view) {
    const titles = {
      models: "模型与凭据",
      web: "联网搜索",
      memory: "记忆与偏好",
      session: "当前登录",
      about: "关于 Larness",
    };
    const back = `<div class="detail-nav">
        <button type="button" class="detail-back" data-action="settings-back" data-focus-key="settings-detail-back">${ic("chevronLeft")}<span>设置</span></button>
        <h1 class="detail-title">${esc(titles[view] || "设置")}</h1>
        <span aria-hidden="true"></span>
      </div>`;
    let body = "";
    if (view === "models") {
      const rows = D.settings.connections
        .map(
          (c) => `<div class="conn-row">
            <span class="set-icon tone-blue">${ic("key")}</span>
            <div class="conn-main">
              <span class="conn-name">${esc(c.name)}</span>
              <span class="conn-meta">${esc(c.meta)}</span>
              ${c.warning ? `<span class="conn-warning">${ic("alert")}<span>${esc(c.warning)}</span></span>` : ""}
            </div>
          </div>`,
        )
        .join("");
      body = `<p class="detail-hint">按 API Key 分组，同名模型不跨 Key 合并。</p><div class="detail-list">${rows}</div>`;
    } else if (view === "web") {
      body = `<div class="detail-list">
          <button type="button" class="detail-switch-row" data-action="toggle-web-setting" role="switch" aria-checked="${S.settings.webSwitch}" data-focus-key="web-switch">
            <span class="detail-switch-main"><strong>在会话中启用联网搜索</strong><small>${S.settings.webSwitch ? "已配置 · 默认开启" : "已配置 · 默认关闭"}</small></span>
            <span class="switch" aria-hidden="true" aria-checked="${S.settings.webSwitch}"></span>
          </button>
          <div class="detail-info-row"><dt>状态</dt><dd><span class="ok-inline">${ic("check")}已配置</span></dd></div>
          <div class="detail-info-row"><dt>搜索连接</dt><dd>默认搜索</dd></div>
        </div>
        <p class="detail-note">会话内的联网搜索开关只影响当前会话；切换后将在下一轮生效。</p>`;
    } else if (view === "memory") {
      body = `<p class="detail-hint">区分全局与项目范围，编辑前会再次确认作用域。</p>
        <div class="detail-list">
          <div class="detail-info-row"><dt>全局记忆</dt><dd>回复先给结论，保持简洁</dd></div>
          <div class="detail-info-row"><dt>项目 · Larness</dt><dd>登录页保留实例名称</dd></div>
        </div>
        <p class="detail-note">项目记忆只作用于当前项目；密钥与临时文件不会被写入记忆。</p>`;
    } else if (view === "session") {
      body = `<div class="detail-list">
          <div class="detail-info-row"><dt>当前实例</dt><dd>larness.local</dd></div>
          <div class="detail-info-row"><dt>登录方式</dt><dd>通行密钥</dd></div>
          <div class="detail-info-row"><dt>状态</dt><dd><span class="ok-inline">${ic("check")}已登录</span></dd></div>
        </div>
        <p class="detail-note">实例批准、撤销与恢复需要在运行 Larness 的主机上完成，网页端不提供远程批准。</p>
        <button type="button" class="detail-danger-btn" data-action="open-logout">退出登录</button>`;
    } else if (view === "about") {
      body = `<div class="detail-list">
          <div class="detail-info-row"><dt>版本</dt><dd>0.9.0</dd></div>
          <div class="detail-info-row"><dt>实例</dt><dd>larness.local</dd></div>
        </div>
        <p class="detail-note">升级与实例管理由主机负责，网页端不提供自动更新。</p>`;
    }
    return `${back}<div class="detail-body">${body}</div>`;
  }

  function oldOpenSettingsDetail(view, initial = false) {
    const scrollEl = qs("#settings-scroll");
    const rootView = qs("#settings-root-view");
    const scrollHost = qs(".settings-scroll");
    if (!scrollEl || !rootView) return;
    if (!initial) {
      S.settings.scroll = scrollEl.scrollTop;
    }
    S.settings.returnRow = view;
    S.settings.view = view;
    rootView.hidden = true;
    let detail = qs("#settings-detail-view");
    if (!detail) {
      detail = document.createElement("div");
      detail.className = "settings-inner settings-detail-view";
      detail.id = "settings-detail-view";
      scrollEl.appendChild(detail);
    }
    detail.hidden = false;
    detail.innerHTML = oldSettingsDetailHTML(view);
    scrollEl.scrollTop = 0;
    requestAnimationFrame(() => focusEl(qs('[data-focus-key="settings-detail-back"]')));
    syncToolbar();
  }

  function oldCloseSettingsDetail() {
    const detail = qs("#settings-detail-view");
    const rootView = qs("#settings-root-view");
    const scrollEl = qs("#settings-scroll");
    const returnRow = S.settings.returnRow;
    if (detail) {
      detail.hidden = true;
      detail.innerHTML = "";
    }
    if (rootView) rootView.hidden = false;
    S.settings.view = "root";
    if (scrollEl) scrollEl.scrollTop = S.settings.scroll;
    if (returnRow) {
      requestAnimationFrame(() => focusEl(qs(`[data-focus-key="row-${returnRow}"]`)));
    }
    syncToolbar();
  }

  function openAppearanceSheet(trigger) {
    const rows = D.settings.themeOptions
      .map(
        (
          o,
        ) => `<button type="button" class="theme-option ${S.themePref === o.id ? "is-selected" : ""}" role="radio" aria-checked="${S.themePref === o.id}" data-action="select-theme" data-theme-pref="${o.id}">
          <span class="theme-opt-ic">${ic(o.icon)}</span>
          <span class="theme-opt-label">${esc(o.label)}</span>
          <span class="theme-opt-radio" aria-hidden="true"></span>
        </button>`,
      )
      .join("");
    openOverlay({
      kind: "sheet",
      html: sheetHTML({
        title: "外观",
        sub: "主题作用于对话、菜单、编辑器、终端与弹层。",
        body: `<div class="theme-options" role="radiogroup" aria-label="外观">${rows}</div>`,
        autofocusClose: false,
      }),
      returnFocus: trigger,
      initialFocus: ".theme-option.is-selected, .sheet-close",
    });
  }

  function openLogoutAlert(trigger) {
    openOverlay({
      kind: "alert",
      html: alertHTML({
        title: "退出登录？",
        desc: "退出当前设备上的登录。主机上运行的服务、自动化和任务不会停止。",
        confirmLabel: "退出登录",
        confirmAction: "confirm-logout",
        danger: true,
      }),
      returnFocus: trigger,
    });
  }

  function applyThemePref(pref) {
    S.themePref = pref;
    if (pref === "system") {
      const dark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
      S.theme = dark ? "dark" : "light";
    } else {
      S.theme = pref;
    }
    html.dataset.theme = S.theme;
    const sum = qs('[data-row-summary="appearance"]');
    if (sum) sum.textContent = themeSummary();
    syncToolbar();
  }

  /* ---------------- Screen: Home (desktop) ---------------- */

  function sidebarHTML(activeSession) {
    const projects = D.projects
      .map((p) => {
        const open =
          S.screen === "home-desktop"
            ? Boolean(S.homeDesktop.expanded[p.id])
            : p.id === S.composer.project;
        const target = p.id === S.composer.project;
        const sessions = p.sessions
          .map(
            (
              s,
            ) => `<button type="button" class="d-session ${activeSession === s.id ? "is-active" : ""}" data-action="session-click" data-session="${s.id}" ${activeSession === s.id ? 'aria-current="page"' : ""}>
              <span class="d-session-title">${esc(s.title)}</span>
            </button>`,
          )
          .join("");
        return `<div class="d-project-group ${target ? "is-target" : ""}" data-project-group="${p.id}">
          <button type="button" class="d-project ${open ? "is-open" : ""}" data-action="toggle-project" data-project="${p.id}" aria-expanded="${open}" data-focus-key="project-${p.id}">
            ${ic("chevronRight", "d-project-chev")}<span class="d-project-ic">${ic(open ? "folderOpen" : "folder")}</span><span class="d-project-name">${esc(p.name)}</span>
          </button>
          <div class="expander" data-project-expander="${p.id}" data-open="${open}">
            <div class="expander-inner" ${open ? "" : 'inert aria-hidden="true"'}><div class="d-sessions">${sessions}</div></div>
          </div>
        </div>`;
      })
      .join("");
    return `<aside class="d-nav" id="d-nav" aria-label="主导航">
      <div class="d-nav-head">
        <button type="button" class="d-brand" aria-label="Larness，新建对话" data-action="new-chat">${logo()}<span>Larness</span></button>
        <button type="button" class="icon-btn d-nav-collapse" data-action="toggle-nav" aria-label="收起导航" aria-expanded="true" data-focus-key="nav-collapse">${ic("panelLeft")}</button>
      </div>
      <button type="button" class="d-new" data-action="new-chat" data-focus-key="new-chat">${ic("plus")}<span>新建对话</span></button>
      <nav class="d-nav-primary" aria-label="快捷入口">
        <button type="button" class="d-row" data-action="nav-search" data-focus-key="nav-search">${ic("search")}<span class="d-row-label">搜索项目或会话</span></button>
        <button type="button" class="d-row" data-action="nav-pending" data-focus-key="nav-pending">${ic("inbox")}<span class="d-row-label">待处理</span><span class="d-count">2</span><span class="d-rail-badge" aria-hidden="true">2</span></button>
        <button type="button" class="d-row" data-action="nav-automation" data-focus-key="nav-automation">${ic("workflow")}<span class="d-row-label">自动化</span><span class="d-error">1 项失败</span><span class="d-rail-error-dot" aria-hidden="true"></span></button>
        <button type="button" class="d-row" data-action="nav-ops" data-focus-key="nav-ops">${ic("server")}<span class="d-row-label">运维</span></button>
      </nav>
      <div class="d-label">项目</div>
      <div class="d-projects">${projects}</div>
      <div class="d-nav-foot">
        <a class="d-row" href="${protoUrl("settings", { theme: S.theme })}" data-action="drawer-settings" data-focus-key="nav-settings">${ic("gear")}<span class="d-row-label">设置</span></a>
      </div>
    </aside>`;
  }

  function mountHomeDesktop() {
    if (window.innerWidth < 768) {
      S.screen = "home-mobile";
      applyRootAttrs();
      mountHomeMobile();
      return;
    }
    app.innerHTML = `<div class="screen home-desktop" id="screen-home-desktop">
      <div class="d-layout">
        ${sidebarHTML(null)}
        <main class="d-panel d-home-panel">
          <div class="d-home-starter">
            <h1 class="d-home-title">今天想做什么？</h1>
            ${composerMarkup({ id: "composer", includeProject: true, desktop: true, value: S.drafts.homeDesktop })}
          </div>
        </main>
      </div>
      <div class="overlay-root" id="overlay-root"></div>
    </div>`;
    injectToast();
    refreshComposer();
    const ta = qs(".composer-input");
    if (ta) autoGrow(ta);
    applyDesktopNavState();
    window.addEventListener("resize", () => {
      applyDesktopNavState();
      layoutHomeMobile();
    });
  }

  function desktopShouldCollapse(userCollapsed) {
    return userCollapsed || window.innerWidth < 1100;
  }

  function applyDesktopNavState() {
    const nav = qs("#d-nav");
    if (!nav) return;
    const collapsed = desktopShouldCollapse(S.homeDesktop.userCollapsed);
    nav.classList.toggle("is-collapsed", collapsed);
    const btn = nav.querySelector(".d-nav-collapse");
    if (btn) {
      btn.setAttribute("aria-label", collapsed ? "展开导航" : "收起导航");
      btn.setAttribute("aria-expanded", String(!collapsed));
    }
  }

  function syncSidebarProjects() {
    const nav = qs("#d-nav");
    if (!nav) return;
    const map = S.screen === "home-desktop" ? S.homeDesktop.expanded : null;
    qsa(".d-project-group", nav).forEach((group) => {
      const id = group.dataset.projectGroup;
      const open = map ? Boolean(map[id]) : id === S.composer.project;
      const target = id === S.composer.project;
      group.classList.toggle("is-target", target);
      const btn = group.querySelector(".d-project");
      const exp = group.querySelector(".expander");
      if (btn) {
        btn.classList.toggle("is-open", open);
        btn.setAttribute("aria-expanded", String(open));
        const icon = btn.querySelector(".d-project-ic");
        if (icon) icon.innerHTML = ic(open ? "folderOpen" : "folder");
      }
      if (exp) {
        exp.dataset.open = String(open);
        const inner = exp.querySelector(".expander-inner");
        if (inner) {
          if (open) {
            inner.removeAttribute("inert");
            inner.removeAttribute("aria-hidden");
          } else {
            inner.setAttribute("inert", "");
            inner.setAttribute("aria-hidden", "true");
          }
        }
      }
    });
  }

  function applyHomeProjectSelection(projectId) {
    S.composer.project = projectId;
    S.homeDesktop.expanded = {
      larness: projectId === "larness",
      site: projectId === "site",
      widget: projectId === "widget",
    };
    refreshComposerControls();
    syncSidebarProjects();
  }

  function newChatOnHome() {
    S.drafts.homeDesktop = "";
    const ta = qs(".composer-input");
    if (ta) {
      ta.value = "";
      autoGrow(ta);
    }
    S.homeDesktop.activeSession = null;
    qsa(".d-session.is-active").forEach((el) => {
      el.classList.remove("is-active");
      el.removeAttribute("aria-current");
    });
    refreshComposer();
    focusEl(ta);
    showToast(`已新建空白会话 · 归属项目 ${currentProject().name}（原型）`);
  }

  /* ---------------- Screen: Collab ---------------- */

  function treeHTML() {
    function renderNodes(nodes, parentPath = "") {
      return nodes
        .map((node) => {
          if (node.type === "folder") {
            const path = parentPath ? `${parentPath}/${node.name}` : node.name;
            const open = Boolean(S.collab.treeOpen[path]);
            return `<div class="tree-group">
              <button type="button" class="tree-folder ${open ? "is-open" : ""}" data-action="toggle-folder" data-folder="${esc(path)}" aria-expanded="${open}">
                ${ic("chevronRight", "tree-chev")}${ic(open ? "folderOpen" : "folder", "tree-folder-ic")}<span>${esc(node.name)}</span>
              </button>
              <div class="tree-children" data-folder-children="${esc(path)}" ${open ? "" : "hidden"}>${renderNodes(node.children || [], path)}</div>
            </div>`;
          }
          const status = node.status
            ? `<span class="tree-status is-${node.status}" aria-label="${node.status === "A" ? "新增" : "修改"}">${node.status}</span>`
            : "";
          return `<button type="button" class="tree-file ${S.collab.activeFile === node.path ? "is-active" : ""}" data-action="select-file" data-path="${esc(node.path)}" data-focus-key="tree-${esc(node.path)}">
            ${ic("fileCode")}<span class="tree-file-name">${esc(node.name)}</span>${status}
          </button>`;
        })
        .join("");
    }
    return renderNodes(D.tree);
  }

  function codeLines(code, lang) {
    return code
      .split("\n")
      .map(
        (line, i) =>
          `<div class="code-line"><span class="code-ln" aria-hidden="true">${i + 1}</span><span class="code-text">${D.highlight(line, lang)}</span></div>`,
      )
      .join("");
  }

  function collabReadFile(path) {
    if (
      S.collab.savedOverrides &&
      Object.prototype.hasOwnProperty.call(S.collab.savedOverrides, path)
    )
      return S.collab.savedOverrides[path];
    return D.files[path] ? D.files[path].code : null;
  }

  function editorInner(path) {
    const c = S.collab;
    if (path && c.editing && c.editDraftPath === path) {
      const draft = Object.prototype.hasOwnProperty.call(c.editDrafts, path)
        ? c.editDrafts[path]
        : collabReadFile(path) || "";
      const lang = D.files[path] ? D.files[path].lang : "tsx";
      return `<div class="collab-editor-wrap">
        <textarea class="collab-editor" id="collab-editor" aria-label="编辑 ${esc(path.split("/").pop())}" spellcheck="false">${esc(draft)}</textarea>
        <div class="collab-edit-status" id="collab-edit-status"><span class="collab-edit-dirty">${c.dirty[path] ? "未保存更改" : "已保存"}</span><span>原型本地编辑，不写入真实文件</span></div>
      </div>`;
    }
    const content = collabReadFile(path);
    if (content == null) {
      const changed = D.changedFiles.find((f) => f.path === path);
      const name = path.split("/").pop();
      const meta = changed
        ? `${changed.status === "A" ? "新增" : "修改"} · +${changed.add} −${changed.del}`
        : "";
      return `<div class="editor-empty">${ic("fileCode")}<div><strong>${esc(name)}</strong><br />${esc(meta || "该文件未在本次变更中")}<br />此文件的完整源码未内置于原型。</div></div>`;
    }
    const file = D.files[path];
    const lang = file
      ? file.lang
      : /\.css$/.test(path)
        ? "css"
        : /\.tsx?$/.test(path)
          ? "tsx"
          : "md";
    return `<div class="code-editor">${codeLines(content, lang)}</div>`;
  }

  function diffInner(path) {
    const diff = D.diffs[path];
    const file = D.changedFiles.find((f) => f.path === path);
    if (!file) return "";
    const parts = path.split("/");
    const name = parts.pop();
    const dir = parts.join("/");
    const header = `<div class="diff-head">
      <span class="diff-path">${esc(dir)}/<strong>${esc(name)}</strong></span>
      <span class="diff-stats"><span class="stat-add">+${file.add}</span> <span class="stat-del">−${file.del}</span></span>
    </div>`;
    if (!diff) {
      return `${header}<div class="diff-fallback">${esc(name)} 已在本次重构中${file.status === "A" ? "新增" : "修改"}（+${file.add} −${file.del}）。<br />原型仅内置关键文件的完整差异，其余文件保留统计与文件列表。</div>`;
    }
    const lines = diff.split("\n");
    let oldNo = 1;
    let newNo = 1;
    const body = lines
      .map((line) => {
        if (line.startsWith("@@")) {
          const m = line.match(/@@ -(\d+)/);
          const n = line.match(/\+(\d+)/);
          if (m) oldNo = Number(m[1]);
          if (n) newNo = Number(n[1]);
          return `<div class="diff-line hunk"><span class="diff-ln" aria-hidden="true"></span><span class="diff-sign" aria-hidden="true"></span><span class="diff-text">${esc(line)}</span></div>`;
        }
        if (line.startsWith("+")) {
          const htmlLine = `<div class="diff-line add"><span class="diff-ln" aria-hidden="true">${newNo}</span><span class="diff-sign" aria-hidden="true">+</span><span class="diff-text">${esc(line.slice(1))}</span></div>`;
          newNo += 1;
          return htmlLine;
        }
        if (line.startsWith("-")) {
          const htmlLine = `<div class="diff-line del"><span class="diff-ln" aria-hidden="true">${oldNo}</span><span class="diff-sign" aria-hidden="true">−</span><span class="diff-text">${esc(line.slice(1))}</span></div>`;
          oldNo += 1;
          return htmlLine;
        }
        const htmlLine = `<div class="diff-line"><span class="diff-ln" aria-hidden="true">${oldNo}</span><span class="diff-sign" aria-hidden="true"></span><span class="diff-text">${esc(line)}</span></div>`;
        oldNo += 1;
        newNo += 1;
        return htmlLine;
      })
      .join("");
    return `${header}<div class="diff-scroll"><div class="diff-code">${body}</div></div>`;
  }

  function filesPanelHTML() {
    return `<button type="button" class="tree-scrim" data-action="collab-close-tree" aria-label="关闭文件树"></button>
      <div class="file-tree" aria-label="文件树">
        <div class="file-tree-head"><span>文件</span><button type="button" class="icon-btn file-tree-close" data-action="collab-close-tree" aria-label="关闭文件树">${ic("x")}</button></div>
        ${treeHTML()}
      </div>
      <div class="editor-pane">
        <div class="editor-scroll" id="editor-scroll-host">${editorInner(S.collab.activeFile)}</div>
      </div>`;
  }

  function gitFilesListHTML() {
    return D.changedFiles
      .map((f) => {
        const parts = f.path.split("/");
        const name = parts.pop();
        const dir = parts.join("/");
        return `<button type="button" class="git-file ${S.collab.activeDiff === f.path ? "is-active" : ""}" data-action="select-git-file" data-path="${esc(f.path)}">
          <span class="git-file-top"><span class="git-file-status ${f.status === "A" ? "is-A" : ""}">${f.status}</span><span class="git-file-name">${esc(name)}</span><span class="git-file-stat"><span class="stat-add">+${f.add}</span> <span class="stat-del">−${f.del}</span></span></span>
          <span class="git-file-dir">${esc(dir)}</span>
        </button>`;
      })
      .join("");
  }

  function gitPanelHTML() {
    return `<div class="git-files" id="git-files" aria-label="变更文件">${gitFilesListHTML()}</div>
      <div class="diff-pane" id="diff-pane">${diffInner(S.collab.activeDiff)}</div>`;
  }

  function terminalPanelHTML() {
    return `<div class="terminal-shell"><div class="terminal-body" aria-label="模拟终端输出"><span class="term-prompt">larness@studio</span> <span class="term-dim">larness %</span> <span class="term-cmd">pnpm test -- auth</span>

 <span class="term-ok">✓</span> src/features/auth/LoginPage.test.tsx <span class="term-dim">(12 tests) 412ms</span>
 <span class="term-ok">✓</span> src/features/auth/LoginForm.test.tsx <span class="term-dim">(16 tests) 538ms</span>
 <span class="term-ok">✓</span> src/features/auth/authState.test.ts <span class="term-dim">(6 tests) 88ms</span>
 <span class="term-ok">✓</span> src/features/auth/passkey.test.ts <span class="term-dim">(8 tests) 129ms</span>

 <span class="term-dim">Test Files</span>  <span class="term-ok">4 passed</span> (4)
 <span class="term-dim">Tests</span>       <span class="term-ok">42 passed</span> (42)
 <span class="term-dim">Duration</span>    4.82s

<span class="term-prompt">larness@studio</span> <span class="term-dim">larness %</span> <span class="term-cmd">pnpm lint &amp;&amp; pnpm typecheck</span>
eslint: <span class="term-ok">0 problems</span>
tsc: <span class="term-ok">no errors</span>

<span class="term-prompt">larness@studio</span> <span class="term-dim">larness %</span> <span class="term-cmd">pnpm build</span>
<span class="term-ok">✓</span> built in <span class="term-dim">8.61s</span>

<span class="term-prompt">larness@studio</span> <span class="term-dim">larness %</span> <span class="term-cursor" aria-hidden="true"></span></div></div>`;
  }

  function previewPanelHTML() {
    return `<div class="preview-frame">
      <div class="preview-chrome">${ic("lock")}<div class="preview-url">${esc(D.preview.url)}</div><span class="tag">已登记服务</span></div>
      <div class="preview-stage">${miniLoginHTML(true)}</div>
    </div>`;
  }

  function wsContextInner() {
    const c = S.collab;
    const panel = c.panel;
    if (panel === "files") {
      const tabs = c.tabs
        .map((path) => {
          const name = path.split("/").pop();
          const changed = D.changedFiles.some((f) => f.path === path);
          const dirty = Boolean(c.dirty[path]);
          return `<div class="file-tab ${c.activeFile === path ? "is-active" : ""} ${dirty ? "is-dirty" : ""}">
            <button type="button" class="file-tab-main" data-action="select-file" data-path="${esc(path)}" data-focus-key="filetab-${esc(name)}" title="${esc(path)}">${dirty ? '<span class="mod-dot is-dirty" aria-label="未保存"></span>' : changed ? '<span class="mod-dot" aria-hidden="true"></span>' : ""}<span class="file-tab-name">${esc(name)}</span></button>
            <button type="button" class="file-close" data-action="close-tab" data-path="${esc(path)}" aria-label="关闭 ${esc(name)}">${ic("x")}</button>
          </div>`;
        })
        .join("");
      const editing = c.editing;
      return `<div class="file-tabs" aria-label="已打开文件">${tabs}</div>
        <button type="button" class="ws-ctx-btn" data-action="collab-tabs-overflow" aria-label="查看全部已打开文件" title="全部已打开文件">${ic("chevronDown")}</button>
        ${
          editing && c.editDraftPath === c.activeFile
            ? `<button type="button" class="ws-ctx-btn is-primary" data-action="collab-file-save" title="保存文件">保存</button><button type="button" class="ws-ctx-btn" data-action="collab-file-cancel" title="取消编辑">取消</button>`
            : `<button type="button" class="ws-ctx-btn" data-action="collab-file-edit" title="编辑当前文件">编辑</button>`
        }`;
    }
    if (panel === "git") {
      return `<div class="ws-context-info"><span class="branch-pill">${ic("gitBranch")}${esc(D.scenario.branch)}</span><span>${D.stats.filesChanged} 个文件</span><span class="stat-add">+${D.stats.added}</span><span class="stat-del">−${D.stats.deleted}</span></div>`;
    }
    if (panel === "terminal") {
      return `<div class="ws-context-info"><span class="branch-pill">${ic("terminal")}受管终端</span><span>auth-refactor · zsh</span></div>`;
    }
    return `<div class="ws-context-info"><span class="ws-url">${ic("lock")}${esc(D.preview.url)}</span></div>`;
  }

  function mountCollab() {
    const c = S.collab;
    if (window.innerWidth < 768) {
      // Below 768px the collaborative workspace is replaced by the full-screen mobile resource page.
      S.screen = "workspace";
      const map = { files: "files", git: "git", terminal: "terminal", preview: "preview" };
      S.workspace.tab = map[c.panel] || "files";
      S.workspace.activeFile = c.activeFile;
      S.workspace.openFiles = c.tabs.slice();
      applyRootAttrs();
      mountWorkspace();
      return;
    }
    app.innerHTML = `<div class="screen collab-screen ${c.focus ? "is-focus" : ""} ${c.wsExpanded ? "is-ws-expanded" : ""}" id="screen-collab" data-layout="split">
      <div class="d-layout">
        ${sidebarHTML("refactor-login")}
        <main class="d-panel collab-panel" id="collab-panel">
          <section class="conv-pane" id="conv-pane" aria-label="对话">
            <header class="conv-head">
              <div class="conv-head-inner">
                <div class="conv-title">
                  <h1>重构登录模块</h1>
                  <p class="conv-status"><span class="status-dot is-success" aria-hidden="true"></span><span>Larness · 已完成 · 20 分 14 秒</span></p>
                </div>
                <div class="conv-actions">
                  <button type="button" class="icon-btn has-tip only-split" data-action="toggle-focus" id="conv-focus" aria-label="隐藏工作空间" aria-pressed="${c.focus}" data-tip="隐藏工作空间" data-focus-key="conv-focus">${ic("panel")}</button>
                  <button type="button" class="icon-btn has-tip only-narrow" data-action="collab-show-workspace" aria-label="显示工作空间" data-tip="显示工作空间" data-focus-key="conv-show-ws">${ic("panel")}</button>
                  <button type="button" class="icon-btn has-tip only-split" data-action="toggle-ws-expanded" aria-label="工作空间全宽" aria-pressed="${c.wsExpanded}" data-tip="工作空间全宽" data-focus-key="conv-expand">${ic("expand")}</button>
                  <button type="button" class="icon-btn" data-action="open-more-sheet" aria-label="更多会话操作" aria-haspopup="dialog" data-overlay-trigger title="更多会话操作">${ic("more")}</button>
                </div>
              </div>
            </header>
            <div class="chat-scroll conv-scroll" id="collab-chat-scroll">
              <div class="chat-thread conv-thread" id="collab-chat-thread"></div>
            </div>
            <button type="button" class="jump-latest" id="collab-jump-latest" data-action="jump-latest" hidden>${ic("arrowDown")}<span>回到最新</span></button>
            <div class="conv-dock">
              <div class="conv-dock-inner">
                <div id="pending-zone"></div>
                ${composerMarkup({ id: "composer", includeProject: false, desktop: true, value: S.drafts.collab })}
              </div>
            </div>
          </section>
          <div class="splitter" id="splitter" role="separator" aria-orientation="vertical" aria-label="调整对话与工作空间比例，可拖拽或使用左右方向键" aria-valuemin="320" aria-valuenow="440" tabindex="0" title="拖拽调整分栏比例"></div>
          <section class="ws-pane" id="ws-pane" aria-label="工作空间">
            <header class="ws-head">
              <div class="ws-tabs" role="tablist" aria-label="工作空间视图">
                ${[
                  ["files", "文件", "file"],
                  ["git", "Git", "gitBranch"],
                  ["terminal", "终端", "terminal"],
                  ["preview", "预览", "monitor"],
                ]
                  .map(
                    ([id, label, icon]) =>
                      `<button type="button" class="ws-tab ${c.panel === id ? "is-active" : ""}" role="tab" aria-selected="${c.panel === id}" aria-label="${label}" title="${label}" data-action="select-panel" data-panel="${id}" data-focus-key="ws-tab-${id}">${ic(icon)}<span class="ws-tab-label">${label}</span></button>`,
                  )
                  .join("")}
              </div>
              <div class="ws-context" id="ws-context">${wsContextInner()}</div>
              <div class="ws-actions">
                <button type="button" class="icon-btn has-tip" data-action="collab-tree-toggle" id="ws-tree-btn" aria-label="切换文件树" aria-pressed="false" data-tip="切换文件树" data-focus-key="ws-tree">${ic("folderTree")}</button>
                <button type="button" class="icon-btn has-tip" data-action="collab-close-current" id="ws-close-file" aria-label="关闭当前文件" data-tip="关闭当前文件" data-focus-key="ws-close-file">${ic("x")}</button>
                <button type="button" class="icon-btn has-tip only-narrow" data-action="collab-narrow-split" id="ws-split-btn" aria-label="分栏显示对话与工作空间" aria-pressed="false" data-tip="分栏显示" data-focus-key="ws-split">${ic("split")}</button>
                <button type="button" class="icon-btn has-tip only-narrow" data-action="collab-back-conv" id="ws-back-conv" aria-label="返回对话" data-tip="返回对话" data-focus-key="ws-back-conv">${ic("arrowLeft")}</button>
                <button type="button" class="icon-btn has-tip" data-action="toggle-ws-expanded" id="ws-restore-btn" aria-label="工作空间全宽" aria-pressed="${c.wsExpanded}" data-tip="工作空间全宽" data-focus-key="ws-expand">${ic("expand")}</button>
              </div>
            </header>
            <div class="ws-body">
              <div class="ws-panel" data-panel="files" ${c.panel === "files" ? "" : "hidden"}>${filesPanelHTML()}</div>
              <div class="ws-panel" data-panel="git" ${c.panel === "git" ? "" : "hidden"}>${gitPanelHTML()}</div>
              <div class="ws-panel" data-panel="terminal" ${c.panel === "terminal" ? "" : "hidden"}>${terminalPanelHTML()}</div>
              <div class="ws-panel" data-panel="preview" ${c.panel === "preview" ? "" : "hidden"}>${previewPanelHTML()}</div>
            </div>
          </section>
        </main>
      </div>
      <div class="overlay-root" id="overlay-root"></div>
    </div>`;
    injectToast();
    renderCollabThread();
    refreshComposer();
    const ta = qs(".composer-input");
    if (ta) ta.style.height = "auto";
    if (ta) autoGrow(ta);
    applyCollabLayout();
    bindSplitter();
    const cs = qs("#collab-chat-scroll");
    if (cs) {
      cs.addEventListener(
        "scroll",
        () => {
          const jump = qs("#collab-jump-latest");
          if (jump) jump.hidden = cs.scrollHeight - cs.scrollTop - cs.clientHeight < 200;
          S.collab.chatScroll = cs.scrollTop;
        },
        { passive: true },
      );
      requestAnimationFrame(() => {
        const outcome = cs.querySelector(".tl-outcome");
        if (outcome) {
          scrollTargetTop(cs, outcome, 14);
          ensureBottomAboveDock(cs, cs.querySelector(".out-preview-row"), qs(".conv-dock"), 10);
          const jump = qs("#collab-jump-latest");
          if (jump) jump.hidden = cs.scrollHeight - cs.scrollTop - cs.clientHeight < 200;
        } else {
          cs.scrollTop = S.collab.chatScroll || cs.scrollHeight;
        }
      });
    }
    window.addEventListener("resize", () => {
      applyCollabLayout();
    });
  }

  function renderCollabThread() {
    const thread = qs("#collab-chat-thread");
    if (!thread) return;
    thread.innerHTML = threadHTML("completed", {
      answered: true,
      answerId: S.chat.answerId || "keep",
      answerLabel: S.chat.answerLabel,
    });
  }

  function getCollabMetrics() {
    const c = S.collab;
    const w = window.innerWidth;
    const mode = w >= 1280 ? "split" : w >= 1024 ? "compact" : w >= 768 ? "narrow" : "phone";
    const autoCollapsed = w < 1600;
    const navCollapsed = c.navPref ? c.navPref === "collapsed" : autoCollapsed;
    const panelMargin = w <= 900 ? 8 : 10;
    const panelW = Math.max(0, w - (navCollapsed ? 64 : 272) - panelMargin);
    const canSplitNarrow = mode === "narrow" && panelW >= 820;
    const split =
      mode === "split" ||
      mode === "compact" ||
      (mode === "narrow" && c.userSplitRequested && canSplitNarrow);
    const treeDocked = mode === "split" && c.treePref !== "hidden";
    const treeFloating = (mode === "compact" || mode === "narrow") && c.treeFloating;
    return { mode, panelW, navCollapsed, split, canSplitNarrow, treeDocked, treeFloating };
  }

  function applyCollabLayout() {
    const screen = qs("#screen-collab");
    if (!screen) {
      S.screen = "workspace";
      applyRootAttrs();
      mountWorkspace();
      return;
    }
    const c = S.collab;
    const m = getCollabMetrics();
    c.layout = m.mode;
    c.canSplitNarrow = m.canSplitNarrow;
    screen.classList.toggle("is-focus", c.focus);
    screen.classList.toggle("is-ws-expanded", c.wsExpanded);
    screen.dataset.layout = m.mode;
    screen.dataset.view = c.viewMode;
    screen.classList.toggle("is-tree-docked", m.treeDocked);
    screen.classList.toggle("is-tree-hidden", !m.treeDocked && m.mode === "split");
    screen.classList.toggle("is-tree-floating", m.treeFloating);
    screen.classList.toggle("is-narrow-split", m.mode === "narrow" && m.split);
    const nav = qs("#d-nav");
    if (nav) {
      nav.classList.toggle("is-collapsed", m.navCollapsed);
      const nb = nav.querySelector(".d-nav-collapse");
      if (nb) {
        const label = m.navCollapsed ? "展开项目导航" : "收起项目导航";
        nb.setAttribute("aria-label", label);
        nb.setAttribute("title", label);
        nb.dataset.tip = label;
        nb.setAttribute("aria-expanded", String(!m.navCollapsed));
      }
    }
    const convFocus = qs('[data-focus-key="conv-focus"]');
    if (convFocus) {
      const label = c.focus ? "显示工作空间" : "隐藏工作空间";
      convFocus.setAttribute("aria-label", label);
      convFocus.dataset.tip = label;
      convFocus.setAttribute("aria-pressed", String(c.focus));
      convFocus.innerHTML = ic("panel");
    }
    const expBtn = qs('[data-focus-key="conv-expand"]');
    if (expBtn) expBtn.setAttribute("aria-pressed", String(c.wsExpanded));
    const wsBtn = qs("#ws-restore-btn");
    if (wsBtn) {
      const label = c.wsExpanded ? "返回分栏" : "工作空间全宽";
      wsBtn.setAttribute("aria-label", label);
      wsBtn.dataset.tip = label;
      wsBtn.title = label;
      wsBtn.setAttribute("aria-pressed", String(c.wsExpanded));
      wsBtn.innerHTML = c.wsExpanded ? ic("split") : ic("expand");
    }
    const treeBtn = qs("#ws-tree-btn");
    if (treeBtn) {
      const shown = m.mode === "split" ? m.treeDocked : m.treeFloating;
      const label =
        m.mode === "split"
          ? shown
            ? "隐藏文件树"
            : "显示文件树"
          : m.treeFloating
            ? "关闭文件树浮层"
            : "浮出文件树";
      treeBtn.setAttribute("aria-label", label);
      treeBtn.dataset.tip = label;
      treeBtn.setAttribute("aria-pressed", String(shown));
    }
    const splitBtn = qs("#ws-split-btn");
    if (splitBtn) {
      const on = m.mode === "narrow" && c.userSplitRequested && m.canSplitNarrow;
      splitBtn.setAttribute("aria-pressed", String(on));
      splitBtn.disabled = !m.canSplitNarrow;
      const label = !m.canSplitNarrow
        ? "空间不足，无法分栏"
        : on
          ? "恢复单视图"
          : "分栏显示对话与工作空间";
      splitBtn.setAttribute("aria-label", label);
      splitBtn.dataset.tip = label;
      splitBtn.title = label;
      splitBtn.hidden = !m.canSplitNarrow;
    }
    const closeFileBtn = qs("#ws-close-file");
    if (closeFileBtn) closeFileBtn.hidden = c.panel !== "files";
    const panel = qs("#collab-panel");
    if (panel) {
      if (c.convWidth == null) panel.style.removeProperty("--conv-w");
      else clampConvWidth();
      panel.dataset.layout = m.mode;
    }
    const splitter = qs("#splitter");
    if (splitter) {
      const isSplit = m.split && !c.focus && !c.wsExpanded;
      splitter.hidden = !isSplit;
      if (isSplit) {
        const pW = panel ? panel.getBoundingClientRect().width : window.innerWidth;
        const min = 320;
        const max = Math.max(min, Math.round(pW * 0.58));
        splitter.setAttribute("aria-valuemin", String(min));
        splitter.setAttribute("aria-valuemax", String(max));
        const conv = qs("#conv-pane");
        splitter.setAttribute(
          "aria-valuenow",
          String(Math.round(conv ? conv.getBoundingClientRect().width : 440)),
        );
      }
    }
    if (!m.treeFloating && c.treeFloating && m.mode === "split") c.treeFloating = false;
    syncToolbar();
  }

  // Backwards-compatible wrappers used by toolbar helpers.
  function applyCollabNav() {
    applyCollabLayout();
  }
  function applyCollabModes() {
    applyCollabLayout();
  }

  function syncCollabPanels() {
    const p = S.collab.panel;
    qsa(".ws-tab").forEach((tab) => {
      const active = tab.dataset.panel === p;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    qsa(".ws-panel").forEach((panel) => {
      panel.hidden = panel.dataset.panel !== p;
    });
    if (p !== "files") S.collab.treeFloating = false;
    const ctx = qs("#ws-context");
    if (ctx) ctx.innerHTML = wsContextInner();
    applyCollabLayout();
  }

  function updateCollabActiveFileUI() {
    qsa(".tree-file").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.path === S.collab.activeFile);
    });
    const host = qs("#editor-scroll-host");
    if (host) host.innerHTML = editorInner(S.collab.activeFile);
    const ctx = qs("#ws-context");
    if (ctx) ctx.innerHTML = wsContextInner();
  }

  function selectCollabFile(path, focusTab) {
    const c = S.collab;
    if (!c.tabs.includes(path)) c.tabs.unshift(path);
    if (c.editing && c.editDraftPath !== path) {
      c.editing = false;
      c.editDraftPath = null;
    }
    c.activeFile = path;
    if (c.panel !== "files") {
      c.panel = "files";
      syncCollabPanels();
    }
    const ctx = qs("#ws-context");
    if (ctx) ctx.innerHTML = wsContextInner();
    qsa(".tree-file").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.path === path);
    });
    const host = qs("#editor-scroll-host");
    if (host) host.innerHTML = editorInner(path);
    applyCollabLayout();
    if (focusTab) {
      const name = path.split("/").pop();
      requestAnimationFrame(() =>
        focusEl(qs(`[data-focus-key="filetab-${escapeSelector(name)}"]`)),
      );
    }
    syncToolbar();
  }

  function openCollabTabsSheet(trigger) {
    const c = S.collab;
    const rows = c.tabs
      .map((path) => {
        const name = path.split("/").pop();
        return `<div class="sheet-tab-row">
          <button type="button" class="sheet-item" data-action="select-file" data-path="${esc(path)}">
            <span class="sheet-item-ic">${ic("fileCode")}</span><span class="sheet-item-label">${esc(name)}${c.dirty[path] ? ' <span class="sheet-dirty">未保存</span>' : ""}</span><span class="sheet-item-meta">${c.activeFile === path ? "当前" : ""}</span>
          </button>
          <button type="button" class="icon-btn" data-action="close-tab-sheet" data-path="${esc(path)}" aria-label="关闭 ${esc(name)}">${ic("x")}</button>
        </div>`;
      })
      .join("");
    openOverlay({
      kind: "sheet",
      html: sheetHTML({
        title: "已打开文件",
        sub: `${c.tabs.length} 个文件 · 未保存内容会在关闭前确认`,
        body: `<div class="sheet-list">${rows}</div>`,
      }),
      returnFocus: trigger,
      initialFocus: ".sheet-close",
    });
  }

  function openCollabDirtyAlert(path, trigger) {
    const name = path.split("/").pop();
    openOverlay({
      kind: "sheet",
      html: sheetHTML({
        title: `保存对「${name}」的更改？`,
        sub: "此文件有未保存的修改；关闭后仍可重新打开。",
        body: `<div class="mws-confirm-actions">
          <button type="button" class="btn btn-graphite" data-action="collab-save-close" data-path="${esc(path)}">保存并关闭</button>
          <button type="button" class="btn btn-quiet" data-action="collab-discard-close" data-path="${esc(path)}">放弃更改</button>
          <button type="button" class="btn btn-text" data-action="close-overlay">取消</button>
        </div>`,
      }),
      returnFocus: trigger,
      initialFocus: ".sheet-close",
    });
  }

  function closeCollabTab(path) {
    const c = S.collab;
    if (c.dirty[path]) {
      openCollabDirtyAlert(path, document.activeElement);
      return;
    }
    doCloseCollabTab(path, false);
  }

  function doCloseCollabTab(path, save) {
    const c = S.collab;
    const idx = c.tabs.indexOf(path);
    if (idx < 0) return;
    if (save && Object.prototype.hasOwnProperty.call(c.editDrafts, path)) {
      c.savedOverrides[path] = c.editDrafts[path];
    }
    delete c.dirty[path];
    delete c.editDrafts[path];
    c.tabs.splice(idx, 1);
    if (c.editDraftPath === path) {
      c.editDraftPath = null;
      c.editing = false;
    }
    if (c.activeFile === path) {
      const next = c.tabs[Math.max(0, idx - 1)] || null;
      c.activeFile = next;
      const host = qs("#editor-scroll-host");
      if (host) host.innerHTML = editorInner(next || "");
      qsa(".tree-file").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.path === next);
      });
    }
    const ctx = qs("#ws-context");
    if (ctx) ctx.innerHTML = wsContextInner();
    if (c.tabs.length)
      requestAnimationFrame(() =>
        focusEl(qs(".file-tab.is-active .file-tab-main") || qs(".ws-tab.is-active")),
      );
    else requestAnimationFrame(() => focusEl(qs('.ws-tab[data-panel="files"]')));
  }

  function collabStartEdit() {
    const c = S.collab;
    if (!c.activeFile) return;
    c.editing = true;
    c.editDraftPath = c.activeFile;
    if (!Object.prototype.hasOwnProperty.call(c.editDrafts, c.activeFile)) {
      c.editDrafts[c.activeFile] = collabReadFile(c.activeFile) || "";
    }
    const host = qs("#editor-scroll-host");
    if (host) host.innerHTML = editorInner(c.activeFile);
    const ctx = qs("#ws-context");
    if (ctx) ctx.innerHTML = wsContextInner();
    applyCollabLayout();
    requestAnimationFrame(() => focusEl(qs("#collab-editor")));
  }
  function collabSaveEdit() {
    const c = S.collab;
    if (!c.editing || !c.editDraftPath) return;
    const p = c.editDraftPath;
    if (Object.prototype.hasOwnProperty.call(c.editDrafts, p))
      c.savedOverrides[p] = c.editDrafts[p];
    delete c.dirty[p];
    c.editing = false;
    c.editDraftPath = null;
    const host = qs("#editor-scroll-host");
    if (host) host.innerHTML = editorInner(c.activeFile);
    const ctx = qs("#ws-context");
    if (ctx) ctx.innerHTML = wsContextInner();
    applyCollabLayout();
    showToast("已保存（原型演示，不写入真实文件）");
  }
  function collabCancelEdit() {
    const c = S.collab;
    if (!c.editing) return;
    const p = c.editDraftPath;
    delete c.dirty[p];
    delete c.editDrafts[p];
    c.editing = false;
    c.editDraftPath = null;
    const host = qs("#editor-scroll-host");
    if (host) host.innerHTML = editorInner(c.activeFile);
    const ctx = qs("#ws-context");
    if (ctx) ctx.innerHTML = wsContextInner();
    applyCollabLayout();
  }

  function collabBounds() {
    const panel = qs("#collab-panel");
    const pW = panel ? panel.getBoundingClientRect().width : 1200;
    const mode = S.collab.layout;
    const min = mode === "compact" ? 340 : 320;
    const max = Math.max(min, Math.min(Math.round(pW * 0.58), pW - 420));
    return { min, max, pW };
  }

  function bindSplitter() {
    const splitter = qs("#splitter");
    const panel = qs("#collab-panel");
    const conv = qs("#conv-pane");
    if (!splitter || !panel || !conv) return;
    const startDrag = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      const startX = e.clientX;
      const startW = conv.getBoundingClientRect().width;
      document.body.classList.add("is-resizing");
      splitter.setPointerCapture && splitter.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const { min, max } = collabBounds();
        const w = Math.max(min, Math.min(max, startW + (ev.clientX - startX)));
        panel.style.setProperty("--conv-w", `${Math.round(w)}px`);
        S.collab.convWidth = w;
        splitter.setAttribute("aria-valuenow", String(Math.round(w)));
      };
      const up = () => {
        document.body.classList.remove("is-resizing");
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    };
    splitter.addEventListener("pointerdown", startDrag);
    splitter.addEventListener("dblclick", () => {
      panel.style.removeProperty("--conv-w");
      S.collab.convWidth = null;
      applyCollabLayout();
    });
    splitter.addEventListener("keydown", (e) => {
      if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      const current = conv.getBoundingClientRect().width;
      const delta = e.key === "ArrowLeft" ? -24 : 24;
      const { min, max } = collabBounds();
      const w = Math.max(min, Math.min(max, current + delta));
      panel.style.setProperty("--conv-w", `${w}px`);
      S.collab.convWidth = w;
      splitter.setAttribute("aria-valuenow", String(w));
    });
  }

  function clampConvWidth() {
    const panel = qs("#collab-panel");
    const conv = qs("#conv-pane");
    if (!panel || !conv || S.collab.convWidth == null) return;
    const { min, max } = collabBounds();
    const w = Math.max(min, Math.min(max, S.collab.convWidth));
    panel.style.setProperty("--conv-w", `${w}px`);
  }

  function applyCollabToolbarState(id) {
    const c = S.collab;
    if (["files", "git", "terminal", "preview"].includes(id)) {
      c.panel = id;
      c.focus = false;
      c.wsExpanded = false;
      syncCollabPanels();
      applyCollabLayout();
    } else if (id === "focus") {
      c.focus = !c.focus;
      if (c.focus) c.wsExpanded = false;
      applyCollabLayout();
    } else if (id === "expand") {
      c.wsExpanded = !c.wsExpanded;
      if (c.wsExpanded) c.focus = false;
      applyCollabLayout();
    } else if (id === "nav-collapsed") {
      const m = getCollabMetrics();
      c.navPref = m.navCollapsed ? "expanded" : "collapsed";
      applyCollabLayout();
    } else if (id === "view-workspace") {
      c.viewMode = "workspace";
      applyCollabLayout();
    } else if (id === "view-conversation") {
      c.viewMode = "conversation";
      applyCollabLayout();
    }
    syncToolbar();
  }

  /* ---------------- Composer model / policy / project actions ---------------- */

  function applyModelSelection(id) {
    S.composer.model = id;
    refreshComposerControls();
    const trigger = activeOverlay ? activeOverlay.returnFocus : null;
    closeActiveOverlay(false);
    if (trigger) focusEl(trigger);
    if (
      S.screen === "chat" &&
      ["running", "question", "deferred", "approval"].includes(S.chat.phase)
    ) {
      showToast("模型已切换，将在下一轮生效（原型）");
    }
    syncToolbar();
  }
  function applyThinkingSelection(id) {
    S.composer.thinking = id;
    refreshComposerControls();
    const trigger = activeOverlay ? activeOverlay.returnFocus : null;
    closeActiveOverlay(false);
    if (trigger) focusEl(trigger);
    if (
      S.screen === "chat" &&
      ["running", "question", "deferred", "approval"].includes(S.chat.phase)
    ) {
      showToast("思考档位已切换，将在下一轮生效（原型）");
    }
  }
  function applyPolicySelection(id, trigger) {
    if (id === "autonomous" && S.composer.policy !== "autonomous") {
      if (activeOverlay) closeActiveOverlay(false);
      openAutonomousAlert(trigger || document.activeElement);
      return;
    }
    S.composer.policy = id;
    refreshComposerControls();
    if (activeOverlay) closeActiveOverlay(false);
    const trig = trigger || (activeOverlay ? activeOverlay.returnFocus : null);
    if (trig) focusEl(trig);
  }
  function applyProjectSelection(id, trigger) {
    S.composer.project = id;
    refreshComposerControls();
    if (S.screen === "home-desktop") {
      applyHomeProjectSelection(id);
    } else if (S.screen === "collab") {
      syncSidebarProjects();
    }
    closeActiveOverlay(false);
    if (trigger) focusEl(trigger);
    syncToolbar();
  }

  /* ---------------- Keyboard markup ---------------- */

  function keyboardHTML() {
    const row = (keys) => `<div class="sim-kb-row">${keys}</div>`;
    const k = (ch) => `<span class="sim-key">${ch}</span>`;
    return `<div class="sim-keyboard" aria-hidden="true" data-simulated="keyboard">
      <div class="sim-kb-suggest"><span>顺便</span><span>把</span><span>“忘记密码”</span><span>也</span></div>
      ${row("qwertyuiop".split("").map(k).join(""))}
      ${row("asdfghjkl".split("").map(k).join(""))}
      ${row(`<span class="sim-key is-fn is-shift">⇧</span>${"zxcvbnm".split("").map(k).join("")}<span class="sim-key is-fn is-del">⌫</span>`)}
      ${row(`<span class="sim-key is-fn">123</span><span class="sim-key is-space">空格</span><span class="sim-key is-wide">换行</span>`)}
      <div class="sim-kb-home"></div>
    </div>`;
  }
  function syncKeyboardStateUI() {
    qsa(".sim-keyboard").forEach(() => {});
    if (S.screen === "chat") {
      const on = S.chat.phase === "keyboard";
      // handled by explicit syncChatKeyboard / applyChatPhase
    }
  }

  /* ---------------- Screen: Settings (V3.1 complete management) ---------------- */

  function settingsConnections() {
    return S.settings.connections || [];
  }
  function connById(id) {
    return settingsConnections().find((c) => c.id === id) || null;
  }
  function connEnabledCount(c) {
    return c.models.filter((m) => m.enabled).length;
  }
  function connStatusChip(c) {
    if (c.status === "ok") return `<span class="mg-chip is-ok">${ic("check")}正常</span>`;
    if (c.status === "quota") return `<span class="mg-chip is-warn">${ic("alert")}额度受限</span>`;
    return `<span class="mg-chip is-danger">${ic("alert")}连接失败</span>`;
  }

  /* ---------------- Settings content (V3.2 shared management components) ---------------- */

  function settingsManageGroupHTML() {
    return `<section class="settings-group settings-manage-group" aria-labelledby="sg-manage">
      <h2 class="settings-label" id="sg-manage">管理</h2>
      <div class="settings-list">
        <a class="set-row" href="${protoUrl("automation", { theme: S.theme, from: "settings" })}" data-action="open-manage-link" data-screen="automation" data-focus-key="row-automation">
          <span class="set-icon tone-blue">${ic("workflow")}</span><span class="set-title">自动化</span><span class="set-summary">按计划运行任务</span>${ic("chevronRight", "chev chev-static set-chev")}
        </a>
        <a class="set-row" href="${protoUrl("ops", { theme: S.theme, from: "settings" })}" data-action="open-manage-link" data-screen="ops" data-focus-key="row-ops">
          <span class="set-icon tone-teal">${ic("server")}</span><span class="set-title">运维</span><span class="set-summary">正式应用</span>${ic("chevronRight", "chev chev-static set-chev")}
        </a>
      </div>
    </section>`;
  }

  function settingsRootHTMLNew() {
    const groups = D.settings.groups
      .map((g) => {
        const rows = g.rows
          .map((r) => {
            let summary = r.summary;
            if (r.id === "appearance") summary = themeSummary();
            if (r.id === "models") {
              const cs = settingsConnections();
              const warn = cs.filter((c) => c.status !== "ok").length;
              summary = cs.length
                ? `${cs.length} 个连接${warn ? ` · ${warn} 项异常` : ""}`
                : "未配置";
            }
            if (r.id === "web") summary = S.settings.webSwitch ? "已配置" : "未配置";
            return `<button type="button" class="set-row" data-action="settings-row" data-target="${r.id}" data-focus-key="row-${r.id}">
              <span class="set-icon tone-${r.tone}">${ic(r.icon)}</span>
              <span class="set-title">${esc(r.title)}</span>
              ${summary ? `<span class="set-summary" data-row-summary="${r.id}">${esc(summary)}</span>` : ""}
              ${ic("chevronRight", "chev chev-static set-chev")}
            </button>`;
          })
          .join("");
        return `<section class="settings-group" aria-labelledby="sg-${g.id}">
          <h2 class="settings-label" id="sg-${g.id}">${esc(g.title)}</h2>
          <div class="settings-list">${rows}</div>
        </section>`;
      })
      .join("");
    const back = manageBackInfo();
    return `<div class="mg-primary-head">
        <div class="mg-primary-back-row"><a class="settings-back mg-back" href="${back.href}" data-action="nav-back" data-focus-key="settings-back-root">${ic("chevronLeft")}<span>${esc(back.label)}</span></a></div>
        <div class="mg-primary-title-row"><h1>设置</h1></div>
      </div>
      <div class="settings-groups">${groups}${settingsManageGroupHTML()}</div>
      <button type="button" class="settings-logout" data-action="open-logout" data-focus-key="logout-btn">退出登录</button>`;
  }

  function settingsModelsHTML() {
    const cs = settingsConnections();
    if (!cs.length) {
      return `<div class="settings-empty mg-empty">
        <span class="settings-empty-ic mg-empty-ic">${ic("key")}</span>
        <strong>还没有模型连接</strong>
        <p>添加一个模型连接后，即可在对话中选择对应模型。凭据保存后仅显示掩码。</p>
        <button type="button" class="btn btn-graphite" data-action="open-add-model">${ic("plus")}添加模型连接</button>
      </div>`;
    }
    const rows = cs
      .map((c) => {
        const enabled = connEnabledCount(c);
        const statusLabel =
          c.status === "ok" ? "连接正常" : c.status === "quota" ? "额度受限" : "连接失败";
        const warning = c.warning
          ? `<span class="conn-warning ${c.status === "error" ? "is-danger" : ""}">${ic("alert")}<span>${esc(c.warning)}</span></span>`
          : "";
        return `<button type="button" class="conn-row is-button" data-action="open-connection" data-id="${esc(c.id)}" data-focus-key="conn-${esc(c.id)}">
          <span class="set-icon tone-blue">${ic("key")}</span>
          <span class="conn-main">
            <span class="conn-name">${esc(c.name)}</span>
            <span class="conn-meta">${c.models.length} 个模型 · ${enabled} 个已启用${c.status === "ok" && c.default ? " · 默认" : ""}</span>
            ${warning}
          </span>
          ${c.status === "ok" ? `<span class="conn-status-text is-ok"><span class="status-dot is-success" aria-hidden="true"></span>${statusLabel}</span>` : ""}
          ${ic("chevronRight", "chev chev-static set-chev")}
        </button>`;
      })
      .join("");
    return `<section class="mg-section">
        <h2 class="mg-group-label">模型连接</h2>
        <div class="detail-list">${rows}</div>
      </section>
      <button type="button" class="settings-add-row" data-action="open-add-model">${ic("plus")}<span>添加模型连接</span></button>`;
  }

  function settingsConnectionHTML(conn) {
    if (!conn) return settingsModelsHTML();
    const testState = S.settings.testState[conn.id] || "";
    const statusBanner =
      conn.status === "error"
        ? `<div class="mg-error-banner" role="alert">${ic("alert")}<div><strong>连接失败</strong><span>${esc(conn.lastError || "凭据被提供方拒绝，请更换凭据后重新测试。")}</span></div></div>`
        : conn.status === "quota"
          ? `<div class="mg-warn-banner" role="status">${ic("alert")}<div><strong>部分模型额度受限</strong><span>${esc(conn.warning || "额度已用尽，可更换凭据或切换到其他连接。")}</span></div></div>`
          : "";
    const models = conn.models
      .map(
        (m) => `<li class="conn-model ${m.enabled ? "" : "is-disabled"}">
          <div class="conn-model-main">
            <strong>${esc(m.name)}</strong>
            <small>${esc(m.context)} · ${esc(m.note)}</small>
            ${m.quotaError ? `<span class="conn-warning">${ic("alert")}<span>${esc(m.quotaError)}</span></span>` : ""}
            ${!m.quotaError && m.quota === "正常" ? `<span class="conn-quota-ok">额度正常</span>` : ""}
          </div>
          <button type="button" class="mg-switch-btn" data-action="toggle-model" data-conn="${esc(conn.id)}" data-model="${esc(m.id)}" role="switch" aria-checked="${m.enabled}" aria-label="${m.enabled ? "停用" : "启用"} ${esc(m.name)}"><span class="switch" aria-checked="${m.enabled}" aria-hidden="true"></span></button>
        </li>`,
      )
      .join("");
    const statusLabel =
      conn.status === "ok" ? "连接正常" : conn.status === "quota" ? "额度受限" : "连接失败";
    const statusMarkup =
      conn.status === "ok"
        ? `<span class="conn-status-text is-ok"><span class="status-dot is-success" aria-hidden="true"></span>${statusLabel}</span>`
        : `<span class="conn-status-text is-${conn.status}">${statusLabel}</span>`;
    return `<div class="conn-detail-head">
        <span class="set-icon tone-blue">${ic("key")}</span>
        <div class="conn-detail-title"><h2>${esc(conn.name)}</h2><span class="conn-detail-sub">${esc(conn.provider)} · 凭据 ${esc(conn.credentialMask)}</span></div>
        ${statusMarkup}
      </div>
      ${statusBanner}
      <div class="conn-test-row">
        <div><strong>连接测试</strong><span id="conn-test-status">${testState === "testing" ? "正在测试连接…" : testState === "ok" ? "测试通过 · 连接正常" : testState === "quota" ? "额度受限 · 其他模型可用" : testState === "error" ? "测试失败 · 请检查凭据" : esc(conn.lastTest || "尚未测试")}</span></div>
        <button type="button" class="btn btn-quiet btn-sm" data-action="test-connection" data-conn="${esc(conn.id)}" ${testState === "testing" ? "disabled" : ""}>${testState === "testing" ? "测试中…" : "测试连接"}</button>
      </div>
      <section class="mg-section">
        <div class="mg-group-head"><h2 class="mg-group-label">模型</h2><span class="mg-section-meta">${conn.models.length} 个模型 · ${connEnabledCount(conn)} 个已启用</span></div>
        <ul class="conn-model-list">${models}</ul>
      </section>
      <section class="mg-section">
        <h2 class="mg-group-label">连接管理</h2>
        <div class="conn-actions">
          <button type="button" class="settings-action-row mg-action-row" data-action="open-edit-connection" data-conn="${esc(conn.id)}">${ic("edit")}<span>编辑连接名称</span>${ic("chevronRight", "chev chev-static")}</button>
          <button type="button" class="settings-action-row mg-action-row" data-action="open-replace-key" data-conn="${esc(conn.id)}">${ic("refresh")}<span>更换凭据</span><small>仅显示掩码</small>${ic("chevronRight", "chev chev-static")}</button>
          <button type="button" class="settings-action-row mg-action-row is-danger" data-action="open-delete-connection" data-conn="${esc(conn.id)}">${ic("trash")}<span>删除连接</span>${ic("chevronRight", "chev chev-static")}</button>
        </div>
      </section>
      <details class="settings-advanced">
        <summary>高级信息</summary>
        <dl class="mg-kv">
          <div><dt>提供方</dt><dd>${esc(conn.provider)}</dd></div>
          <div><dt>凭据引用</dt><dd><code>secretRef: credential/${esc(conn.id)}</code></dd></div>
          <div><dt>分组规则</dt><dd>每个连接使用独立凭据；相同模型不跨连接合并，切换模型时作用于下一轮。</dd></div>
        </dl>
      </details>`;
  }

  function settingsAddModelHTML() {
    const d = S.settings.addDraft;
    const providers = D.management.providers
      .map(
        (p) =>
          `<button type="button" class="mg-choice ${d.provider === p ? "is-active" : ""}" data-action="pick-provider" data-provider="${esc(p)}" aria-pressed="${d.provider === p}">${esc(p)}</button>`,
      )
      .join("");
    return `<div class="mg-form mg-conn-form mg-form-card" id="conn-form" novalidate>
      <div class="mg-field"><span class="mg-field-label">提供方</span><div class="mg-choices" role="group" aria-label="提供方">${providers}</div></div>
      <div class="mg-field"><label for="conn-alias">连接别名</label><input id="conn-alias" name="alias" value="${esc(d.alias)}" placeholder="例如：个人、团队" autocomplete="off" /><small class="mg-field-help">用于区分同一提供方的不同凭据。</small><span class="mg-field-error" id="conn-alias-error" hidden></span></div>
      <div class="mg-field"><label for="conn-secret">API Key</label><input id="conn-secret" name="secret" type="password" value="${esc(d.secret)}" placeholder="粘贴新凭据" autocomplete="off" autocapitalize="off" spellcheck="false" /><small class="mg-field-help">保存后仅显示掩码；离开或取消时清空输入，不写入日志或草稿。</small><span class="mg-field-error" id="conn-secret-error" hidden></span></div>
      <p class="mg-form-error" id="conn-form-error" role="alert" hidden></p>
      <div class="mg-form-actions">
        <button type="button" class="btn btn-graphite" data-action="save-new-connection">${S.settings.busy ? "正在保存…" : "保存并测试"}</button>
        <button type="button" class="btn btn-text" data-action="settings-back">取消</button>
      </div>
    </div>
    <p class="mg-note">原型演示：不会发送真实凭据，也不会连接模型提供方。</p>`;
  }

  function settingsAppearanceBodyHTML() {
    const rows = D.settings.themeOptions
      .map((o) => {
        const active = S.themePref === o.id;
        const tone = o.id === "light" ? "amber" : o.id === "dark" ? "slate" : "blue";
        return `<button type="button" class="set-row theme-page-row ${active ? "is-selected" : ""}" data-action="select-theme" data-theme-pref="${o.id}" role="radio" aria-checked="${active}">
          <span class="set-icon tone-${tone}">${ic(o.icon)}</span>
          <span class="set-title">${esc(o.label)}</span>
          ${active ? `<span class="mg-theme-check" aria-hidden="true">${ic("check")}</span>` : ""}
        </button>`;
      })
      .join("");
    return `<section class="mg-section">
        <h2 class="mg-group-label">主题</h2>
        <div class="settings-list mg-theme-list" role="radiogroup" aria-label="主题">${rows}</div>
      </section>
      <p class="detail-note">主题作用于对话、菜单、编辑器、终端与弹层。</p>`;
  }

  function v31SettingsDetailHTML(view) {
    const titles = {
      appearance: "外观",
      models: "模型与凭据",
      connection: "连接详情",
      "add-model": "添加模型连接",
      web: "联网搜索",
      memory: "记忆与偏好",
      session: "当前登录",
      about: "关于 Larness",
    };
    const isDetail = view === "connection" || view === "add-model";
    const head = isDetail
      ? mgDetailPageHeadHTML({
          title: titles[view] || "连接详情",
          backLabel: "模型与凭据",
          backAction: "settings-back",
        })
      : mgResponsivePageHeadHTML({
          title: titles[view] || "设置",
          backLabel: "设置",
          backAction: "settings-back",
        });
    let body = "";
    if (view === "appearance") {
      body = settingsAppearanceBodyHTML();
    } else if (view === "models") {
      body = settingsModelsHTML();
    } else if (view === "connection") {
      body = settingsConnectionHTML(connById(S.settings.connectionId));
    } else if (view === "add-model") {
      body = settingsAddModelHTML();
    } else if (view === "web") {
      body = `<div class="detail-list">
          <button type="button" class="detail-switch-row" data-action="toggle-web-setting" role="switch" aria-checked="${S.settings.webSwitch}" data-focus-key="web-switch">
            <span class="detail-switch-main"><strong>在会话中启用联网搜索</strong><small>${S.settings.webSwitch ? "已配置 · 默认开启" : "已配置 · 默认关闭"}</small></span>
            <span class="switch" aria-hidden="true" aria-checked="${S.settings.webSwitch}"></span>
          </button>
          <div class="detail-info-row"><dt>状态</dt><dd><span class="ok-inline">${ic("check")}已配置</span></dd></div>
          <div class="detail-info-row"><dt>搜索连接</dt><dd>默认搜索</dd></div>
        </div>
        <p class="detail-note">会话内的开关只影响当前会话，并在下一轮生效。</p>`;
    } else if (view === "memory") {
      body = `<div class="detail-list">
          <div class="detail-info-row"><dt>全局记忆</dt><dd>回复先给结论，保持简洁</dd></div>
          <div class="detail-info-row"><dt>项目 · Larness</dt><dd>登录页保留实例名称</dd></div>
        </div>
        <p class="detail-note">全局记忆作用于所有项目；项目记忆只作用于当前项目，密钥与临时文件不会被写入记忆。</p>`;
    } else if (view === "session") {
      body = `<div class="detail-list">
          <div class="detail-info-row"><dt>当前实例</dt><dd>larness.local</dd></div>
          <div class="detail-info-row"><dt>登录方式</dt><dd>通行密钥</dd></div>
          <div class="detail-info-row"><dt>状态</dt><dd><span class="ok-inline">${ic("check")}已登录</span></dd></div>
        </div>
        <p class="detail-note">实例批准、撤销与恢复需要在运行 Larness 的主机上完成，网页端不提供远程批准。</p>
        <button type="button" class="detail-danger-btn" data-action="open-logout">退出登录</button>`;
    } else if (view === "about") {
      body = `<div class="detail-list">
          <div class="detail-info-row"><dt>版本</dt><dd>0.9.0</dd></div>
          <div class="detail-info-row"><dt>实例</dt><dd>larness.local</dd></div>
        </div>
        <p class="detail-note">升级与实例管理由主机负责，网页端不提供自动更新。</p>`;
    }
    return `${head}<div class="detail-body mg-detail-body${isDetail ? "" : " mg-primary-body"}">${body}</div>`;
  }

  function settingsPageHTML() {
    if (S.settings.view === "root") return settingsRootHTMLNew();
    return v31SettingsDetailHTML(S.settings.view);
  }

  /* ---------------- Shared management shell ---------------- */

  function activeManageKey() {
    if (S.screen === "automation") return "automation";
    if (S.screen === "ops") return "ops";
    if (S.screen !== "settings") return "";
    const v = S.settings.view;
    if (v === "models" || v === "connection" || v === "add-model") return "models";
    if (v === "web" || v === "memory" || v === "session" || v === "about" || v === "appearance")
      return v;
    if (S.settings.activeNav) return S.settings.activeNav;
    return "";
  }

  function manageSideHTML() {
    const item = (key, icon, label, tone = "gray", target = key) =>
      `<button type="button" class="manage-side-item" data-action="manage-nav" data-target="${target}" data-manage-key="${key}"><span class="set-icon tone-${tone}">${ic(icon)}</span><span>${label}</span></button>`;
    return `<div class="manage-side-head">
        <a class="manage-side-back" href="${protoUrl("home-desktop", { theme: S.theme, resume: false })}" data-action="manage-exit-workspace">${ic("chevronLeft")}<span>返回工作空间</span></a>
        <div class="manage-side-title">Larness</div>
      </div>
      <nav class="manage-side-nav" aria-label="管理导航">
        <p class="manage-side-label">个性化</p>
        ${item("appearance", "sun", "外观", "amber")}
        <p class="manage-side-label">AI 与工具</p>
        ${item("models", "key", "模型与凭据", "blue")}
        ${item("web", "globe", "联网搜索", "teal")}
        ${item("memory", "book", "记忆与偏好", "violet")}
        <p class="manage-side-label">管理</p>
        ${item("automation", "workflow", "自动化", "blue")}
        ${item("ops", "server", "运维", "teal")}
        <p class="manage-side-label">实例</p>
        ${item("session", "user", "当前登录", "slate")}
        ${item("about", "info", "关于 Larness", "gray")}
      </nav>
      <div class="manage-side-foot">
        <button type="button" class="manage-side-logout" data-action="open-logout">退出登录</button>
      </div>`;
  }

  function updateManageSide() {
    const active = activeManageKey();
    qsa(".manage-side-item").forEach((el) => {
      const on = el.dataset.manageKey === active;
      el.classList.toggle("is-active", on);
      if (on) el.setAttribute("aria-current", "page");
      else el.removeAttribute("aria-current");
    });
  }

  function managePageHTML() {
    if (S.screen === "automation")
      return `<div class="manage-page manage-page--wide">${automationPageHTML()}</div>`;
    if (S.screen === "ops")
      return `<div class="manage-page manage-page--wide">${opsPageHTML()}</div>`;
    return `<div class="manage-page manage-page--settings">${settingsPageHTML()}</div>`;
  }

  function mountManage(opts = {}) {
    if (!["settings", "automation", "ops"].includes(S.screen)) return;
    let shell = qs("#manage-shell");
    if (!shell) {
      app.innerHTML = `<div class="screen manage-screen" id="manage-shell" data-module="${S.screen}">
        <aside class="manage-side" id="manage-side" aria-label="管理导航">${manageSideHTML()}</aside>
        <div class="manage-main">
          <div class="manage-scroll" id="manage-scroll"><div class="manage-content" id="manage-content"></div></div>
        </div>
        <div class="overlay-root" id="overlay-root"></div>
      </div>`;
      injectToast();
      shell = qs("#manage-shell");
    }
    shell.dataset.module = S.screen;
    const content = qs("#manage-content");
    const scroll = qs("#manage-scroll");
    const keep = scroll ? scroll.scrollTop : 0;
    if (content) content.innerHTML = managePageHTML();
    updateManageSide();
    if (scroll)
      scroll.scrollTop = opts.keepScroll
        ? opts.scrollTop != null
          ? opts.scrollTop
          : keep
        : opts.scrollTop || 0;

    if (S.screen === "settings" && S.settings.openSheet) {
      const sheet = S.settings.openSheet;
      S.settings.openSheet = null;
      if (sheet === "appearance")
        requestAnimationFrame(() =>
          openAppearanceSheet(qs('[data-action="settings-row"][data-target="appearance"]')),
        );
      else if (sheet === "logout")
        requestAnimationFrame(() => openLogoutAlert(qs('[data-focus-key="logout-btn"]')));
      else if (sheet === "replace-key")
        requestAnimationFrame(() =>
          openReplaceKeySheet(
            connById(S.settings.connectionId) || settingsConnections()[0],
            qs('[data-action="open-replace-key"]'),
          ),
        );
      else if (sheet === "edit-connection")
        requestAnimationFrame(() =>
          openEditConnectionSheet(
            connById(S.settings.connectionId) || settingsConnections()[0],
            qs('[data-action="open-edit-connection"]'),
          ),
        );
    }
    if (S.screen === "ops" && initialState === "confirm" && !S.ops.confirmOpened) {
      S.ops.confirmOpened = true;
      requestAnimationFrame(() => openOpsConfirm("stop", opsAppBy("larness-web"), null));
    }
  }

  function mountSettings(opts = {}) {
    mountManage(opts);
  }

  function mountAutomation(opts = {}) {
    mountManage(opts);
  }

  function mountOps(opts = {}) {
    mountManage(opts);
  }

  function openSettingsDetailNew(view, initial = false) {
    if (view === "models-empty") {
      S.settings.connections = [];
      view = "models";
    }
    const route = { screen: "settings", view };
    if ((view === "connection" || view === "add-model") && S.settings.connectionId)
      route.connection = S.settings.connectionId;
    if (initial) applyRoute(route);
    else navigateToRoute(route);
    if (!initial)
      requestAnimationFrame(() =>
        focusEl(
          qs('[data-focus-key="settings-detail-back"]') ||
            qs(".mg-detail-back") ||
            qs(".mg-responsive-back"),
        ),
      );
  }

  function refreshSettingsSide() {
    updateManageSide();
  }

  function rerenderSettingsDetail(opts = {}) {
    const scrollEl = qs("#manage-scroll");
    const top = scrollEl ? scrollEl.scrollTop : 0;
    mountManage({ keepScroll: true, scrollTop: opts.keepScroll ? top : 0 });
    if (opts.focus) requestAnimationFrame(() => focusEl(qs(opts.focus)));
  }

  function settingsBack() {
    const view = S.settings.view;
    if (view === "connection" || view === "add-model") {
      S.settings.secretDraft = "";
      S.settings.addDraft = { provider: "DeepSeek", alias: "", secret: "" };
    }
    const fallback = defaultBackRoute();
    goBackTo(fallback);
    if (navStack.length <= 1)
      requestAnimationFrame(() =>
        focusEl(qs('[data-focus-key="settings-detail-back"]') || qs(".mg-responsive-back")),
      );
  }

  function openReplaceKeySheet(conn, trigger) {
    if (!conn) return;
    openOverlay({
      kind: "sheet",
      html: sheetHTML({
        title: "更换凭据",
        sub: `${esc(conn.name)} · 新凭据保存后仅显示掩码`,
        body: `<div class="mg-form mg-sheet-form" novalidate>
          <div class="mg-field"><label for="replace-secret">新 API Key</label><input id="replace-secret" type="password" placeholder="粘贴新凭据" autocomplete="off" autocapitalize="off" spellcheck="false" /><span class="mg-field-error" id="replace-secret-error" hidden></span></div>
          <p class="mg-note">取消或离开时清空输入，不写入日志、草稿或截图。</p>
          <div class="mg-form-actions"><button type="button" class="btn btn-graphite" data-action="save-replace-key" data-conn="${esc(conn.id)}">保存新凭据</button><button type="button" class="btn btn-text" data-action="close-overlay">取消</button></div>
        </div>`,
      }),
      returnFocus: trigger,
      initialFocus: "#replace-secret",
      onClose: () => {
        S.settings.secretDraft = "";
      },
    });
  }

  function openEditConnectionSheet(conn, trigger) {
    if (!conn) return;
    openOverlay({
      kind: "sheet",
      html: sheetHTML({
        title: "编辑连接名称",
        body: `<div class="mg-form mg-sheet-form" novalidate>
          <div class="mg-field"><label for="edit-alias">连接别名</label><input id="edit-alias" value="${esc(conn.alias)}" placeholder="例如：个人、团队" autocomplete="off" /><span class="mg-field-error" id="edit-alias-error" hidden></span></div>
          <div class="mg-form-actions"><button type="button" class="btn btn-graphite" data-action="save-edit-connection" data-conn="${esc(conn.id)}">保存</button><button type="button" class="btn btn-text" data-action="close-overlay">取消</button></div>
        </div>`,
      }),
      returnFocus: trigger,
      initialFocus: "#edit-alias",
    });
  }

  function openDeleteConnectionAlert(conn, trigger) {
    if (!conn) return;
    openOverlay({
      kind: "alert",
      html: alertHTML({
        title: "删除模型连接？",
        desc: `将删除「${conn.name}」及其 ${conn.models.length} 个模型配置与凭据引用。使用该连接的会话下一轮将无法选择这些模型；历史记录不会被删除。`,
        confirmLabel: "删除连接",
        confirmAction: "confirm-delete-connection",
        danger: true,
      }),
      returnFocus: trigger,
    });
  }

  function openAddConnection() {
    S.settings.addDraft = { provider: "DeepSeek", alias: "", secret: "" };
    openSettingsDetailNew("add-model", false);
  }

  /* ---------------- Global event handlers ---------------- */

  function handleScrimClose(el, e) {
    if (e.target !== el) return;
    closeActiveOverlay(true);
  }

  app.addEventListener("input", (e) => {
    const t = e.target;
    if (!t) return;
    if (t.matches && t.matches(".composer-input")) {
      onComposerInput(t);
      return;
    }
    if (t.id === "mws-search-input") {
      S.workspace.search = t.value;
      const list = qs("#mws-file-list");
      if (list) list.innerHTML = wsFilesListHTML();
      return;
    }
    if (t.id === "mws-editor") {
      const w = S.workspace;
      const path = wsActiveFilePath();
      w.editDraft = t.value;
      w.editDraftPath = path;
      w.dirty[path] = true;
      const saveBtn = qs('[data-action="mws-save-file"]');
      if (saveBtn) saveBtn.disabled = false;
      const dirtyBadge = qs(".mws-fileview-title .mws-unsaved");
      if (dirtyBadge) dirtyBadge.hidden = false;
      else {
        const title = qs(".mws-fileview-title");
        if (title) title.insertAdjacentHTML("beforeend", '<span class="mws-unsaved">未保存</span>');
      }
      const foot = qs(".mws-file-foot");
      if (foot) {
        const span = foot.querySelector("span");
        if (span) span.textContent = "编辑模式 · 未保存更改";
      }
      return;
    }
    if (t.id === "mws-term-input") {
      S.workspace.terminalInput = t.value;
      return;
    }
    if (t.id === "collab-editor") {
      const c = S.collab;
      const p = c.editDraftPath;
      if (p) {
        c.editDrafts[p] = t.value;
        c.dirty[p] = true;
        const st = qs("#collab-edit-status .collab-edit-dirty");
        if (st) st.textContent = "未保存更改";
        const ctx = qs("#ws-context");
        if (ctx) ctx.innerHTML = wsContextInner();
      }
      return;
    }
    if (t.id === "conn-alias") {
      S.settings.addDraft.alias = t.value;
      return;
    }
    if (t.id === "conn-secret") {
      S.settings.addDraft.secret = t.value;
      return;
    }
    if (t.id === "auto-name" || t.id === "auto-schedule" || t.id === "auto-cmd") {
      const a = S.automation;
      const mode = a.view;
      const validBinding =
        mode === "create"
          ? automationDraftBinding(a.draft, "create", null)
          : mode === "edit"
            ? automationDraftBinding(a.draft, "edit", a.activeId)
            : false;
      if (!validBinding) return;
      if (t.id === "auto-name") {
        a.draft.name = t.value;
        a.draft.dirty = true;
      }
      if (t.id === "auto-schedule") {
        a.draft.schedule = t.value;
        a.draft.dirty = true;
        // Clear/refresh the inline schedule error immediately when it was shown.
        if (t.getAttribute("aria-invalid") === "true" || !qs("#auto-schedule-error")?.hidden) {
          const res = classifyAutomationSchedule(t.value);
          if (res.status === "valid" || res.status === "unsupported") autoScheduleFieldError("");
          else autoScheduleFieldError(res.message);
        }
      }
      if (t.id === "auto-cmd") {
        a.draft.command = t.value;
        a.draft.dirty = true;
      }
    }
  });

  app.addEventListener("focusin", (e) => {
    const t = e.target;
    if (S.screen === "home-mobile" && t && t.matches && t.matches(".composer-input")) {
      enterHomeComposing();
    }
  });

  app.addEventListener("focusout", (e) => {
    if (S.screen !== "home-mobile") return;
    if (e.target && e.target.matches && e.target.matches(".composer-input")) {
      setTimeout(() => leaveHomeComposingIfEmpty(), 140);
    }
  });

  let imeComposing = false;
  app.addEventListener("compositionstart", (e) => {
    if (e.target && e.target.matches && e.target.matches(".composer-input")) imeComposing = true;
  });
  app.addEventListener("compositionend", (e) => {
    if (e.target && e.target.matches && e.target.matches(".composer-input")) imeComposing = false;
  });

  app.addEventListener("keydown", (e) => {
    const t = e.target;
    if (!t) return;
    if (t.matches && t.matches(".composer-input")) {
      const composingNow =
        imeComposing ||
        e.isComposing ||
        e.keyCode === 229 ||
        (e.nativeEvent && e.nativeEvent.isComposing);
      if (e.key === "Enter" && !e.shiftKey && !composingNow) {
        const cfg = composerConfig();
        if (!isMobileInput() && cfg.mode === "send" && !cfg.locked) {
          e.preventDefault();
          sendComposer();
        }
        // Mobile: Enter inserts a newline; sending only via the send button.
        // IME composition: never send, let the input method commit the candidate.
      }
      return;
    }
    if (t.id === "mws-term-input" && e.key === "Enter") {
      e.preventDefault();
      wsSendTerminalCommand();
      return;
    }
    if (t.id === "mws-search-input" && e.key === "Escape") {
      e.preventDefault();
      S.workspace.search = "";
      S.workspace.searchOpen = false;
      rerenderWorkspace({ focus: ".mws-search-toggle" });
      return;
    }
    if (
      t.matches &&
      t.matches(".q-opt") &&
      ["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.key)
    ) {
      if (isActionLocked()) return;
      e.preventDefault();
      const opts = qsa(".q-opt");
      const idx = opts.indexOf(t);
      if (idx < 0) return;
      const dir = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
      const next = (idx + dir + opts.length) % opts.length;
      S.chat.selection = next;
      updateQuestionSelectionUI();
      focusEl(opts[next]);
    }
    if (t === qs("#splitter") && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
      // splitter keydown handled by bindSplitter listener above
    }
  });

  app.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    if (el.tagName === "A" && el.getAttribute("href")) e.preventDefault();
    const action = el.dataset.action;
    switch (action) {
      /* scrim / overlay */
      case "scrim-close":
        handleScrimClose(el, e);
        break;
      case "close-overlay":
        closeActiveOverlay(true);
        break;

      /* login */
      case "toggle-help": {
        S.login.help = !S.login.help;
        const exp = qs("#login-help");
        const inner = exp ? exp.querySelector(".expander-inner") : null;
        el.setAttribute("aria-expanded", String(S.login.help));
        if (exp) exp.dataset.open = String(S.login.help);
        if (inner) {
          if (S.login.help) {
            inner.removeAttribute("inert");
            inner.removeAttribute("aria-hidden");
          } else {
            inner.setAttribute("inert", "");
            inner.setAttribute("aria-hidden", "true");
          }
        }
        syncToolbar();
        break;
      }
      case "mock-login":
        showToast("原型演示：登录入口已触发，未调用真实认证，也不会采集凭据");
        break;
      case "mock-register":
        showToast("原型演示：注册入口已触发，未调用真实认证，也不会采集凭据");
        break;

      /* generic composer */
      case "attach":
        openAttachSheet(el);
        break;
      case "pick-attachment": {
        const sample = ATTACH_SAMPLES.find((a) => a.id === el.dataset.attId);
        if (sample && !S.composer.attachments.some((a) => a.id === sample.id)) {
          S.composer.attachments.push({ ...sample });
        }
        closeActiveOverlay(true);
        refreshComposer();
        showToast("原型演示：已添加示例附件（未读取真实文件）");
        break;
      }
      case "remove-attachment": {
        S.composer.attachments = S.composer.attachments.filter((a) => a.id !== el.dataset.att);
        refreshComposer();
        focusEl(qs(".comp-plus"));
        break;
      }
      case "open-model":
        openModelMenu(el);
        break;
      case "open-policy":
        openPolicyMenu(el);
        break;
      case "open-project":
        openProjectMenu(el);
        break;
      case "select-model":
        applyModelSelection(el.dataset.model);
        break;
      case "select-thinking":
        applyThinkingSelection(el.dataset.thinking);
        break;
      case "toggle-web": {
        S.composer.web = !S.composer.web;
        const checked = S.composer.web;
        const row = el.closest("[role=switch]");
        if (row) {
          row.setAttribute("aria-checked", String(checked));
          const sw = row.querySelector(".switch");
          if (sw) sw.setAttribute("aria-checked", String(checked));
          const small = row.querySelector(".sst small");
          if (small)
            small.textContent = checked
              ? "本次会话已开启 · 仅对下一轮生效"
              : "本次会话已关闭 · 仅对下一轮生效";
        }
        const optDesc = el.querySelector(".opt-row-desc");
        if (optDesc) optDesc.textContent = checked ? "已开启 · 下一轮生效" : "已关闭 · 下一轮生效";
        const capNote = el.closest('[role="dialog"]')
          ? el.closest('[role="dialog"]').querySelector(".model-cap-note")
          : null;
        if (capNote)
          capNote.textContent = checked
            ? "联网搜索已开启 · 仅对下一轮生效，当前轮次保持原配置。"
            : "联网搜索已关闭 · 仅对下一轮生效，当前轮次保持原配置。";
        refreshComposerControls();
        showToast(
          checked
            ? "已开启联网搜索，将在下一轮生效（原型）"
            : "已关闭联网搜索，将在下一轮生效（原型）",
        );
        break;
      }
      case "select-policy": {
        const trigger = activeOverlay ? activeOverlay.returnFocus : el;
        applyPolicySelection(el.dataset.policy, trigger);
        break;
      }
      case "confirm-autonomous": {
        S.composer.policy = "autonomous";
        refreshComposerControls();
        const trigger = activeOverlay ? activeOverlay.returnFocus : null;
        closeActiveOverlay(false);
        if (trigger) focusEl(trigger);
        showToast("已启用完全自主，将在下一轮生效（原型）");
        break;
      }
      case "select-project": {
        const trigger = activeOverlay ? activeOverlay.returnFocus : el;
        applyProjectSelection(el.dataset.project, trigger);
        break;
      }
      case "composer-send":
        sendComposer();
        break;
      case "stop-run": {
        stopRun();
        break;
      }

      /* chat thread */
      case "toggle-step":
        toggleStep(el.dataset.stepId, el);
        break;
      case "toggle-resolved": {
        S.chat.openResolved = !S.chat.openResolved;
        const exp = qs("#resolved-detail");
        setExpanderDOM(exp, S.chat.openResolved);
        el.setAttribute("aria-expanded", String(S.chat.openResolved));
        const wrap = el.closest(".tl-resolved");
        if (wrap) wrap.classList.toggle("is-open", S.chat.openResolved);
        const label = el.querySelector("[data-toggle-label]");
        if (label) label.textContent = S.chat.openResolved ? "收起记录" : "查看记录";
        break;
      }
      case "toggle-failure": {
        S.chat.openFailure = toggleDisclosureSection(
          "failure-output",
          el,
          "查看失败输出",
          "收起失败输出",
        );
        break;
      }
      case "toggle-checks": {
        S.chat.openChecks = toggleDisclosureSection("out-checks", el, "详细结果", "收起");
        break;
      }
      case "toggle-outcome-files": {
        S.chat.openOutcomeFiles = !S.chat.openOutcomeFiles;
        rerenderChatKeepScroll();
        break;
      }
      case "open-record-sheet": {
        openRecordSheet(el);
        break;
      }
      case "select-option": {
        if (isActionLocked()) break;
        S.chat.selection = Number(el.dataset.opt);
        updateQuestionSelectionUI();
        break;
      }
      case "defer-question": {
        if (isActionLocked()) break;
        S.chat.deferredSelection = S.chat.selection;
        S.chat.phase = "deferred";
        S.chat.openSteps.clear();
        renderChatThread({ scroll: false });
        renderChatHeader();
        renderChatPending();
        refreshComposer();
        syncToolbar();
        requestAnimationFrame(() => {
          scrollChatToBottom();
          focusEl(qs(".pending-bar"));
        });
        break;
      }
      case "reopen-question": {
        if (isActionLocked()) break;
        S.chat.selection = S.chat.deferredSelection;
        S.chat.phase = "question";
        renderChatThread({ scroll: false });
        renderChatHeader();
        renderChatPending();
        refreshComposer();
        syncToolbar();
        requestAnimationFrame(() => {
          const qb = qs("#question-block");
          const sc = qs("#chat-scroll");
          if (qb && sc) {
            const max = sc.scrollHeight - sc.clientHeight;
            sc.scrollTop = Math.min(max, Math.max(0, qb.offsetTop - 110));
          }
          const opts = qsa(".q-opt");
          const target =
            S.chat.selection != null && opts[S.chat.selection] ? opts[S.chat.selection] : opts[0];
          focusEl(target);
        });
        break;
      }
      case "submit-answer": {
        if (isActionLocked()) break;
        if (S.chat.selection == null) break;
        const picked = D.question.options[S.chat.selection];
        S.chat.answerId = picked.id;
        S.chat.answerLabel = picked.label;
        S.chat.answered = true;
        S.chat.phase = "running";
        S.chat.openSteps.clear();
        S.chat.openResolved = false;
        renderChatThread({ scroll: false });
        renderChatHeader();
        renderChatPending();
        refreshComposer();
        syncToolbar();
        requestAnimationFrame(() => {
          scrollChatToBottom();
          focusEl(qs(".composer-input"));
        });
        break;
      }
      case "retry-failed": {
        if (isActionLocked()) break;
        cancelStop();
        const token = ++S.chat.stopToken;
        S.chat.actionBusy = true;
        rerenderChatKeepScroll();
        S.chat.actionTimer = setTimeout(() => {
          if (token !== S.chat.stopToken) return;
          S.chat.actionBusy = false;
          S.chat.actionTimer = null;
          S.chat.phase = "running";
          S.chat.stoppedFrom = "approval";
          S.chat.answered = true;
          S.chat.openSteps.clear();
          S.chat.openFailure = false;
          if (S.screen === "chat")
            refreshChatEverything({ scroll: "bottom", smooth: false, focus: ".composer-input" });
          showToast("原型演示：已重新开始验证（未连接真实执行）");
          syncToolbar();
          saveNavState();
        }, 420);
        break;
      }
      case "approve-command": {
        if (isActionLocked()) break;
        cancelStop();
        const token = ++S.chat.stopToken;
        S.chat.actionBusy = true;
        rerenderChatKeepScroll();
        S.chat.actionTimer = setTimeout(() => {
          if (token !== S.chat.stopToken) return;
          S.chat.actionBusy = false;
          S.chat.actionTimer = null;
          S.chat.phase = "running";
          S.chat.openSteps.clear();
          if (S.screen === "chat")
            refreshChatEverything({ scroll: "bottom", smooth: false, focus: ".composer-input" });
          showToast("原型演示：已允许运行测试命令（未连接真实执行）");
          syncToolbar();
          saveNavState();
        }, 420);
        break;
      }
      case "reject-command": {
        if (isActionLocked()) break;
        cancelStop();
        const token = ++S.chat.stopToken;
        S.chat.actionBusy = true;
        rerenderChatKeepScroll();
        S.chat.actionTimer = setTimeout(() => {
          if (token !== S.chat.stopToken) return;
          S.chat.actionBusy = false;
          S.chat.actionTimer = null;
          S.chat.stoppedFrom = "approval";
          S.chat.phase = "stopped";
          S.chat.openSteps.clear();
          if (S.screen === "chat")
            refreshChatEverything({ scroll: "bottom", smooth: false, focus: ".composer-input" });
          syncToolbar();
          saveNavState();
        }, 360);
        break;
      }
      case "retry-connection": {
        if (isActionLocked()) break;
        S.chat.phase = "running";
        removeReconnectBanner();
        S.chat.openSteps.clear();
        refreshChatEverything({ scroll: "bottom", smooth: false, focus: ".composer-input" });
        showToast("原型演示：连接已恢复（模拟）");
        syncToolbar();
        break;
      }
      case "jump-latest": {
        scrollChatToBottom(true);
        break;
      }
      case "open-preview-sheet": {
        openPreviewSheet(el);
        break;
      }
      case "open-changes-sheet": {
        openChangesSheet(el);
        break;
      }
      case "copy-code": {
        try {
          const pre = el.closest(".code-block").querySelector("pre");
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(pre.innerText).then(
              () => showToast("已复制代码"),
              () => showToast("原型演示：复制入口已触发（未写入系统剪贴板）"),
            );
          } else {
            showToast("原型演示：复制入口已触发（未写入系统剪贴板）");
          }
        } catch {
          showToast("原型演示：复制入口已触发（未写入系统剪贴板）");
        }
        break;
      }

      /* drawer & mobile sheets */
      case "open-drawer":
        openDrawer(S.screen === "chat" ? "refactor-login" : "");
        break;
      case "open-workspace-sheet":
        openWorkspaceSheet(el);
        break;
      case "open-more-sheet":
        openMoreSheet(el);
        break;
      case "drawer-new":
        closeActiveOverlay(false);
        goScreen("home-mobile");
        break;
      case "drawer-search":
        closeActiveOverlay(false);
        showToast("原型演示：搜索入口在桌面侧栏中演示");
        break;
      case "drawer-pending":
        closeActiveOverlay(false);
        goScreen("chat", { state: "question", chatResetState: true });
        break;
      case "drawer-settings":
        closeActiveOverlay(false);
        navigateToRoute({ screen: "settings", view: "root" });
        break;
      case "drawer-project": {
        const p = el.dataset.project;
        if (p === S.composer.project) {
          S.composer.project = p;
          closeActiveOverlay(false);
        } else {
          S.composer.project = p;
          closeActiveOverlay(false);
          showToast("原型演示：已切换项目归属（示例）");
        }
        break;
      }
      case "drawer-session": {
        const sid = el.dataset.session;
        if (sid === "refactor-login") {
          closeActiveOverlay(false);
          goScreen("chat");
        } else {
          closeActiveOverlay(true);
          showToast("原型演示：仅「重构登录模块」为完整样例会话");
        }
        break;
      }
      case "open-manage-link": {
        const target = el.dataset.screen;
        navigateToRoute(routeFromLegacy(target, { state: "list", from: "settings" }));
        break;
      }
      case "nav-back":
        goBackTo(defaultBackRoute());
        break;
      /* shared management navigation (keeps the desktop shell mounted) */
      case "manage-nav": {
        const target = el.dataset.target;
        if (target === "appearance") {
          navigateToRoute({ screen: "settings", view: "appearance" });
          break;
        }
        if (target === "automation" || target === "ops") {
          navigateToRoute(routeFromLegacy(target, { state: "list" }));
          break;
        }
        if (["models", "web", "memory", "session", "about"].includes(target)) {
          navigateToRoute({ screen: "settings", view: target });
        }
        break;
      }
      case "manage-exit-workspace": {
        const idx = navStack.map((r) => r.screen).lastIndexOf("home-desktop");
        if (idx >= 0 && idx < navStack.length - 1) {
          history.go(idx - (navStack.length - 1));
        } else {
          navigateToRoute(
            { screen: "home-desktop" },
            { replace: navStack.length === 1, dedupe: true },
          );
        }
        break;
      }
      case "settings-row": {
        const target = el.dataset.target;
        if (target === "appearance") {
          if (window.innerWidth >= 900) {
            navigateToRoute({ screen: "settings", view: "appearance" });
          } else {
            S.settings.activeNav = "appearance";
            updateManageSide();
            openAppearanceSheet(el);
          }
        } else {
          S.settings.returnRow = target;
          openSettingsDetailNew(target);
        }
        break;
      }
      case "settings-back":
        settingsBack();
        break;
      case "open-connection": {
        S.settings.connectionId = el.dataset.id;
        openSettingsDetailNew("connection");
        break;
      }
      case "open-add-model":
        openAddConnection();
        break;
      case "pick-provider": {
        S.settings.addDraft.provider = el.dataset.provider;
        const aliasEl = qs("#conn-alias");
        const secretEl = qs("#conn-secret");
        if (aliasEl) S.settings.addDraft.alias = aliasEl.value;
        if (secretEl) S.settings.addDraft.secret = secretEl.value;
        rerenderSettingsDetail({
          keepScroll: true,
          focus: `[data-provider="${escapeSelector(el.dataset.provider)}"]`,
        });
        break;
      }
      case "save-new-connection": {
        if (S.settings.busy) break;
        const aliasEl = qs("#conn-alias");
        const secretEl = qs("#conn-secret");
        const alias = aliasEl ? aliasEl.value.trim() : "";
        const secret = secretEl ? secretEl.value.trim() : "";
        const ae = qs("#conn-alias-error");
        const se = qs("#conn-secret-error");
        if (ae) ae.hidden = true;
        if (se) se.hidden = true;
        if (aliasEl) aliasEl.removeAttribute("aria-invalid");
        if (secretEl) secretEl.removeAttribute("aria-invalid");
        let bad = false;
        if (alias.length < 2) {
          if (ae) {
            ae.textContent = "请输入至少 2 个字符的连接别名";
            ae.hidden = false;
          }
          if (aliasEl) {
            aliasEl.setAttribute("aria-invalid", "true");
            focusEl(aliasEl);
          }
          bad = true;
        }
        if (secret.length < 4) {
          if (se) {
            se.textContent = secret ? "凭据长度不足，请检查后重试" : "请粘贴 API Key";
            se.hidden = false;
          }
          if (secretEl && !bad) {
            secretEl.setAttribute("aria-invalid", "true");
            focusEl(secretEl);
          }
          bad = true;
        }
        if (bad) break;
        S.settings.busy = true;
        const provider = S.settings.addDraft.provider || "DeepSeek";
        const id = `conn-${provider.toLowerCase().replace(/[^a-z]+/g, "-")}-${Date.now().toString(36).slice(-4)}`;
        const conn = {
          id,
          name: `${provider} · ${alias}`,
          provider,
          alias,
          credentialMask: `sk-••••••••${secret.slice(-4)}`,
          status: "ok",
          lastTest: "刚刚 · 连接正常",
          models: [
            {
              id: `${id}-default`,
              name: `${provider} 默认模型`,
              enabled: true,
              context: "上下文由提供方返回",
              note: "添加连接后自动发现的模型",
              quota: "正常",
            },
          ],
        };
        S.settings.connections.push(conn);
        S.settings.addDraft = { provider: "DeepSeek", alias: "", secret: "" };
        S.settings.secretDraft = "";
        S.settings.busy = false;
        S.settings.connectionId = conn.id;
        navigateToRoute(
          { screen: "settings", view: "connection", connection: conn.id },
          { replace: true },
        );
        showToast("已添加模型连接（原型演示，未保存真实凭据）");
        break;
      }
      case "toggle-model": {
        const conn = connById(el.dataset.conn);
        const model = conn ? conn.models.find((m) => m.id === el.dataset.model) : null;
        if (!conn || !model) break;
        model.enabled = !model.enabled;
        rerenderSettingsDetail({
          keepScroll: true,
          focus: `[data-action="toggle-model"][data-model="${escapeSelector(model.id)}"]`,
        });
        showToast(model.enabled ? `已启用 ${model.name}（原型）` : `已停用 ${model.name}（原型）`);
        break;
      }
      case "test-connection": {
        const conn = connById(el.dataset.conn);
        if (!conn) break;
        const cur = S.settings.testState[conn.id];
        if (cur === "testing") break;
        S.settings.testState[conn.id] = "testing";
        rerenderSettingsDetail({ keepScroll: true });
        setTimeout(() => {
          if (S.settings.view !== "connection" || S.settings.connectionId !== conn.id) return;
          let result = "ok";
          if (conn.status === "quota") result = "quota";
          if (conn.status === "error") result = "error";
          S.settings.testState[conn.id] = result;
          conn.lastTest =
            result === "ok"
              ? "刚刚 · 连接正常"
              : result === "quota"
                ? "刚刚 · 额度受限"
                : "刚刚 · 认证失败";
          rerenderSettingsDetail({ keepScroll: true });
          showToast(
            result === "ok"
              ? "连接测试通过（原型模拟）"
              : result === "quota"
                ? "连接可用，但部分模型额度受限"
                : "连接测试失败：凭据无效（原型模拟）",
          );
        }, 620);
        break;
      }
      case "open-replace-key": {
        const conn = connById(el.dataset.conn);
        openReplaceKeySheet(conn, el);
        break;
      }
      case "save-replace-key": {
        const conn = connById(el.dataset.conn);
        const input = qs("#replace-secret");
        const val = input ? input.value.trim() : "";
        const err = qs("#replace-secret-error");
        if (!conn) break;
        if (val.length < 4) {
          if (err) {
            err.textContent = val ? "凭据长度不足，请检查后重试" : "请粘贴新凭据";
            err.hidden = false;
          }
          if (input) {
            input.setAttribute("aria-invalid", "true");
            focusEl(input);
          }
          break;
        }
        conn.credentialMask = `sk-••••••••${val.slice(-4)}`;
        conn.status = "ok";
        conn.warning = "";
        conn.lastError = "";
        conn.lastTest = "刚刚 · 连接正常";
        S.settings.testState[conn.id] = "ok";
        S.settings.secretDraft = "";
        closeActiveOverlay(true);
        rerenderSettingsDetail({ keepScroll: true });
        requestAnimationFrame(() => focusEl(qs('[data-action="open-replace-key"]')));
        showToast("凭据已更换，仅显示掩码（原型演示）");
        break;
      }
      case "open-edit-connection": {
        const conn = connById(el.dataset.conn);
        openEditConnectionSheet(conn, el);
        break;
      }
      case "save-edit-connection": {
        const conn = connById(el.dataset.conn);
        const input = qs("#edit-alias");
        const val = input ? input.value.trim() : "";
        const err = qs("#edit-alias-error");
        if (!conn) break;
        if (val.length < 2) {
          if (err) {
            err.textContent = "请输入至少 2 个字符的连接别名";
            err.hidden = false;
          }
          if (input) focusEl(input);
          break;
        }
        conn.alias = val;
        conn.name = `${conn.provider} · ${val}`;
        closeActiveOverlay(true);
        rerenderSettingsDetail({ keepScroll: true });
        showToast("连接名称已更新（原型）");
        break;
      }
      case "open-delete-connection": {
        const conn = connById(el.dataset.conn);
        openDeleteConnectionAlert(conn, el);
        break;
      }
      case "confirm-delete-connection": {
        const conn = S.settings.connectionId ? connById(S.settings.connectionId) : null;
        if (conn) S.settings.connections = S.settings.connections.filter((c) => c.id !== conn.id);
        closeActiveOverlay(false);
        S.settings.connectionId = null;
        goBackTo({ screen: "settings", view: "models" });
        showToast("模型连接已删除（原型演示）");
        setTimeout(
          () =>
            focusEl(
              qs('[data-focus-key="settings-detail-back"]') ||
                qs(".mg-detail-back") ||
                qs(".mg-responsive-back"),
            ),
          60,
        );
        break;
      }
      case "select-theme": {
        const pref = el.dataset.themePref;
        const trigger = activeOverlay ? activeOverlay.returnFocus : null;
        applyThemePref(pref);
        if (activeOverlay) {
          qsa('[data-action="select-theme"]').forEach((btn) => {
            const on = btn.dataset.themePref === pref;
            btn.classList.toggle("is-selected", on);
            btn.setAttribute("aria-checked", String(on));
          });
          closeActiveOverlay(false);
          if (trigger) focusEl(trigger);
        } else if (S.screen === "settings" && S.settings.view === "appearance") {
          rerenderSettingsDetail({
            keepScroll: true,
            focus: `[data-theme-pref="${escapeSelector(pref)}"]`,
          });
        }
        break;
      }
      case "open-logout": {
        const trigger = el;
        openLogoutAlert(trigger);
        break;
      }
      case "confirm-logout": {
        const trigger = activeOverlay ? activeOverlay.returnFocus : null;
        closeActiveOverlay(false);
        if (trigger) focusEl(trigger);
        showToast("原型演示：退出登录入口已触发，未调用真实认证");
        break;
      }
      case "toggle-web-setting": {
        S.settings.webSwitch = !S.settings.webSwitch;
        const on = S.settings.webSwitch;
        el.setAttribute("aria-checked", String(on));
        const sw = el.querySelector(".switch");
        if (sw) sw.setAttribute("aria-checked", String(on));
        const small = el.querySelector("small");
        if (small) small.textContent = on ? "已配置 · 默认开启" : "已配置 · 默认关闭";
        break;
      }

      /* desktop sidebar / home / collab */
      case "toggle-nav": {
        if (S.screen === "home-desktop") {
          S.homeDesktop.userCollapsed = !desktopShouldCollapse(S.homeDesktop.userCollapsed)
            ? true
            : false;
          applyDesktopNavState();
        } else if (S.screen === "collab") {
          const m = getCollabMetrics();
          S.collab.navPref = m.navCollapsed ? "expanded" : "collapsed";
          applyCollabLayout();
        }
        syncToolbar();
        break;
      }
      case "new-chat":
      case "sidebar-new": {
        if (S.screen === "collab") {
          goScreen("home-desktop");
        } else {
          newChatOnHome();
        }
        break;
      }
      case "nav-search":
        showToast("原型演示：搜索面板未在本轮展开");
        break;
      case "nav-pending":
        showToast("原型演示：待处理入口请在移动端样例中查看");
        break;
      case "nav-automation":
        goScreen("automation", { from: "home-desktop" });
        break;
      case "nav-ops":
        goScreen("ops", { from: "home-desktop" });
        break;
      case "drawer-automation":
        closeActiveOverlay(false);
        goScreen("automation", { from: S.screen === "chat" ? "chat" : "home-mobile" });
        break;
      case "drawer-ops":
        closeActiveOverlay(false);
        goScreen("ops", { from: S.screen === "chat" ? "chat" : "home-mobile" });
        break;
      case "toggle-project": {
        const id = el.dataset.project;
        if (S.screen === "home-desktop") {
          S.homeDesktop.expanded[id] = !S.homeDesktop.expanded[id];
          syncSidebarProjects();
        } else {
          const nav = qs("#d-nav");
          const exp = nav
            ? nav.querySelector(`[data-project-expander="${escapeSelector(id)}"]`)
            : null;
          const open = exp ? exp.dataset.open !== "true" : false;
          if (exp) {
            exp.dataset.open = String(open);
            const inner = exp.querySelector(".expander-inner");
            if (inner) {
              if (open) {
                inner.removeAttribute("inert");
                inner.removeAttribute("aria-hidden");
              } else {
                inner.setAttribute("inert", "");
                inner.setAttribute("aria-hidden", "true");
              }
            }
          }
          el.classList.toggle("is-open", open);
          el.setAttribute("aria-expanded", String(open));
          const icon = el.querySelector(".d-project-ic");
          if (icon) icon.innerHTML = ic(open ? "folderOpen" : "folder");
        }
        break;
      }
      case "session-click": {
        if (el.dataset.session === "refactor-login") {
          goScreen("collab");
        } else {
          showToast("原型演示：仅「重构登录模块」为完整样例会话");
        }
        break;
      }
      case "toggle-focus": {
        S.collab.focus = !S.collab.focus;
        if (S.collab.focus) S.collab.wsExpanded = false;
        applyCollabLayout();
        syncToolbar();
        break;
      }
      case "toggle-ws-expanded": {
        S.collab.wsExpanded = !S.collab.wsExpanded;
        if (S.collab.wsExpanded) S.collab.focus = false;
        applyCollabLayout();
        syncToolbar();
        break;
      }
      case "select-panel":
        S.collab.panel = pickParam(
          el.dataset.panel,
          ["files", "git", "terminal", "preview"],
          "files",
        );
        syncCollabPanels();
        syncToolbar();
        break;
      case "select-file":
        if (el.closest(".sheet-list")) closeActiveOverlay(false);
        selectCollabFile(
          el.dataset.path,
          !el.classList.contains("tree-file") && !el.closest(".sheet-list"),
        );
        break;
      case "close-tab":
        closeCollabTab(el.dataset.path);
        break;
      case "close-tab-sheet":
        closeActiveOverlay(false);
        closeCollabTab(el.dataset.path);
        break;
      case "collab-save-close": {
        const p = el.dataset.path;
        closeActiveOverlay(false);
        doCloseCollabTab(p, true);
        showToast("已保存并关闭（原型）");
        break;
      }
      case "collab-discard-close": {
        const p = el.dataset.path;
        closeActiveOverlay(false);
        doCloseCollabTab(p, false);
        break;
      }
      case "collab-tree-toggle": {
        const m = getCollabMetrics();
        if (m.mode === "split") {
          S.collab.treePref = m.treeDocked ? "hidden" : "shown";
        } else {
          S.collab.treeFloating = !S.collab.treeFloating;
          if (S.collab.treeFloating && S.collab.panel !== "files") {
            S.collab.panel = "files";
            syncCollabPanels();
          }
        }
        applyCollabLayout();
        break;
      }
      case "collab-close-tree":
        S.collab.treeFloating = false;
        applyCollabLayout();
        focusEl(qs("#ws-tree-btn"));
        break;
      case "collab-show-workspace":
        S.collab.viewMode = "workspace";
        applyCollabLayout();
        requestAnimationFrame(() => focusEl(qs(".ws-tab.is-active")));
        break;
      case "collab-back-conv":
        S.collab.viewMode = "conversation";
        S.collab.userSplitRequested = false;
        S.collab.treeFloating = false;
        applyCollabLayout();
        requestAnimationFrame(() => focusEl(qs("#conv-pane .composer-input")));
        break;
      case "collab-narrow-split": {
        const m = getCollabMetrics();
        if (!m.canSplitNarrow) {
          showToast("当前可用宽度不足，无法并排显示对话与工作空间");
          break;
        }
        S.collab.userSplitRequested = !S.collab.userSplitRequested;
        applyCollabLayout();
        break;
      }
      case "collab-close-current":
        if (S.collab.activeFile) closeCollabTab(S.collab.activeFile);
        break;
      case "collab-tabs-overflow":
        openCollabTabsSheet(el);
        break;
      case "collab-file-edit":
        collabStartEdit();
        break;
      case "collab-file-save":
        collabSaveEdit();
        break;
      case "collab-file-cancel":
        collabCancelEdit();
        break;
      case "toggle-folder": {
        const id = el.dataset.folder;
        S.collab.treeOpen[id] = !S.collab.treeOpen[id];
        const open = S.collab.treeOpen[id];
        el.classList.toggle("is-open", open);
        el.setAttribute("aria-expanded", String(open));
        const children = el.parentElement.querySelector(".tree-children");
        if (children) children.hidden = !open;
        const icSpan = el.querySelector(".tree-folder-ic");
        if (icSpan) icSpan.outerHTML = ic(open ? "folderOpen" : "folder", "tree-folder-ic");
        break;
      }
      case "select-git-file": {
        S.collab.activeDiff = el.dataset.path;
        qsa(".git-file").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.path === el.dataset.path);
        });
        const pane = qs("#diff-pane");
        if (pane) pane.innerHTML = diffInner(el.dataset.path);
        break;
      }

      /* mobile workspace */
      case "mws-back":
        goScreen("chat");
        break;
      case "mws-open-views":
        openMwsViewsSheet(el);
        break;
      case "mws-open-view":
        closeActiveOverlay(false);
        S.workspace.tab = el.dataset.tab;
        S.workspace.sub = "";
        S.workspace.gitDiff = null;
        S.workspace.terminalKeyboard = false;
        S.workspace.terminalFullscreen = false;
        rerenderWorkspace({ focusTab: true });
        break;
      case "mws-tab": {
        const w = S.workspace;
        const body = qs("#mws-body");
        if (body) {
          const oldKey = `${w.tab}:${w.sub}:${w.tab === "files" ? w.dirPath : ""}:${w.tab === "files" ? wsActiveFilePath() : ""}:${w.tab === "git" ? w.gitSub : ""}`;
          w.scroll[oldKey] = body.scrollTop;
        }
        w.tab = el.dataset.tab;
        w.sub = "";
        w.gitDiff = null;
        w.terminalKeyboard = false;
        w.terminalFullscreen = false;
        w.previewFullscreen = false;
        w.activeTabFocus = true;
        rerenderWorkspace({ focusTab: true });
        w.activeTabFocus = null;
        break;
      }
      case "mws-open-folder":
        S.workspace.dirPath = el.dataset.path || "";
        S.workspace.sub = "";
        S.workspace.search = "";
        S.workspace.searchOpen = false;
        rerenderWorkspace();
        break;
      case "mws-toggle-search": {
        const w = S.workspace;
        w.searchOpen = !w.searchOpen;
        if (!w.searchOpen) w.search = "";
        rerenderWorkspace({ focus: w.searchOpen ? "#mws-search-input" : ".mws-search-toggle" });
        break;
      }
      case "mws-open-transfers":
        S.workspace.sub = "transfers";
        ensureTransferTicker();
        rerenderWorkspace();
        break;
      case "mws-files-back": {
        const w = S.workspace;
        if (w.sub === "transfers" || w.sub === "edit" || w.sub === "file") {
          w.sub = "";
          w.editDraftPath = null;
          w.editDraft = null;
          rerenderWorkspace({ focus: w.tab === "files" ? ".mws-file-row" : null });
        }
        break;
      }
      case "mws-open-file": {
        const w = S.workspace;
        if (el.closest(".sheet-list")) closeActiveOverlay(false);
        const path = el.dataset.path;
        wsOpenFile(path, { edit: false });
        break;
      }
      case "mws-toggle-edit": {
        const w = S.workspace;
        const path = wsActiveFilePath();
        if (!path) break;
        w.editDraftPath = path;
        w.editDraft =
          Object.prototype.hasOwnProperty.call(w.dirty, path) &&
          w.savedDrafts &&
          Object.prototype.hasOwnProperty.call(w.savedDrafts, path)
            ? w.savedDrafts[path]
            : wsReadFile(path);
        w.sub = "edit";
        rerenderWorkspace({ focus: "#mws-editor" });
        const ta = qs("#mws-editor");
        if (ta) {
          ta.focus();
          try {
            ta.setSelectionRange(ta.value.length, ta.value.length);
          } catch {}
        }
        break;
      }
      case "mws-save-file": {
        const w = S.workspace;
        const path = wsActiveFilePath();
        if (!path) break;
        const ta = qs("#mws-editor");
        const val = ta ? ta.value : w.editDraft;
        if (!w.savedDrafts) w.savedDrafts = {};
        w.savedDrafts[path] = val;
        w.savedOverrides[path] = val;
        delete w.dirty[path];
        w.editDraft = null;
        w.editDraftPath = null;
        w.sub = "file";
        rerenderWorkspace({ focus: ".mws-text-btn" });
        showToast("已保存（原型演示，不写入真实文件）");
        break;
      }
      case "mws-close-file": {
        wsCloseActiveFile();
        break;
      }
      case "mws-save-close-file": {
        const path = el.dataset.path;
        const w = S.workspace;
        const draft =
          w.editDraft != null
            ? w.editDraft
            : w.savedDrafts && w.savedDrafts[path] != null
              ? w.savedDrafts[path]
              : wsReadFile(path);
        if (!w.savedDrafts) w.savedDrafts = {};
        w.savedDrafts[path] = draft;
        w.savedOverrides[path] = draft;
        closeActiveOverlay(false);
        wsDoCloseFile(path, true);
        showToast("已保存并关闭（原型演示）");
        break;
      }
      case "mws-discard-close-file": {
        const path = el.dataset.path;
        closeActiveOverlay(false);
        wsDoCloseFile(path, false);
        break;
      }
      case "mws-download": {
        const w = S.workspace;
        const path = wsActiveFilePath();
        if (!path) break;
        const name = path.split("/").pop();
        const id = `down-${Date.now().toString(36).slice(-4)}`;
        w.transfers.push({
          id,
          kind: "download",
          name,
          target: "下载",
          size: "24 KB",
          progress: 4,
          status: "downloading",
        });
        ensureTransferTicker();
        showToast("已开始下载（原型演示）");
        break;
      }
      case "mws-upload-demo": {
        const w = S.workspace;
        const id = `up-${Date.now().toString(36).slice(-4)}`;
        w.transfers.push({
          id,
          kind: "upload",
          name: "new-login-notes.md",
          target: w.dirPath || "项目根目录",
          size: "3.1 KB",
          progress: 6,
          status: "uploading",
        });
        ensureTransferTicker();
        rerenderWorkspace({ keepScroll: true });
        showToast("已开始上传（原型演示）");
        break;
      }
      case "mws-download-demo": {
        const w = S.workspace;
        const id = `down-${Date.now().toString(36).slice(-4)}`;
        w.transfers.push({
          id,
          kind: "download",
          name: "login-refactor.diff",
          target: "下载",
          size: "86 KB",
          progress: 5,
          status: "downloading",
        });
        ensureTransferTicker();
        rerenderWorkspace({ keepScroll: true });
        showToast("已开始下载差异文件（原型演示）");
        break;
      }
      case "mws-transfer-pause": {
        const w = S.workspace;
        w.transferPaused = !w.transferPaused;
        w.transfers.forEach((t) => {
          if (t.status === "uploading" || t.status === "downloading") t.paused = w.transferPaused;
        });
        rerenderWorkspace({ keepScroll: true });
        break;
      }
      case "mws-git-sub":
        S.workspace.gitSub = el.dataset.sub;
        S.workspace.gitDiff = null;
        rerenderWorkspace();
        break;
      case "mws-open-diff":
        S.workspace.gitDiff = el.dataset.path;
        if (el.dataset.from) S.workspace.gitSub = el.dataset.from;
        rerenderWorkspace({ focus: ".mws-back-inline" });
        break;
      case "mws-git-back":
        S.workspace.gitDiff = null;
        rerenderWorkspace({ focus: ".mws-seg-btn.is-active" });
        break;
      case "mws-stage-file": {
        const w = S.workspace;
        const p = el.dataset.path;
        const idx = w.gitChanges.findIndex((f) => f.path === p);
        if (idx < 0) break;
        const [f] = w.gitChanges.splice(idx, 1);
        w.gitStaged.unshift(f);
        rerenderWorkspace({ keepScroll: true });
        showToast("已暂存 1 个文件（原型演示）");
        break;
      }
      case "mws-unstage-file": {
        const w = S.workspace;
        const p = el.dataset.path;
        const idx = w.gitStaged.findIndex((f) => f.path === p);
        if (idx < 0) break;
        const [f] = w.gitStaged.splice(idx, 1);
        w.gitChanges.unshift(f);
        rerenderWorkspace({ keepScroll: true });
        showToast("已取消暂存（原型演示）");
        break;
      }
      case "mws-open-commit": {
        const w = S.workspace;
        if (!w.gitStaged.length) break;
        openOverlay({
          kind: "sheet",
          html: sheetHTML({
            title: "提交暂存区更改",
            sub: `${w.gitStaged.length} 个文件 · 分支 ${D.scenario.branch}`,
            body: `<div class="mg-form mg-sheet-form" novalidate>
              <div class="mg-field"><label for="commit-msg">提交信息</label><textarea id="commit-msg" rows="3" placeholder="描述本次更改">refactor(auth): split login page and fix focus order</textarea><span class="mg-field-error" id="commit-msg-error" hidden></span></div>
              <div class="mg-form-actions"><button type="button" class="btn btn-graphite" data-action="mws-confirm-commit">提交</button><button type="button" class="btn btn-text" data-action="close-overlay">取消</button></div>
            </div>`,
          }),
          returnFocus: el,
          initialFocus: "#commit-msg",
        });
        break;
      }
      case "mws-confirm-commit": {
        const w = S.workspace;
        const input = qs("#commit-msg");
        const msg = input ? input.value.trim() : "";
        const err = qs("#commit-msg-error");
        if (!msg) {
          if (err) {
            err.textContent = "请输入提交信息";
            err.hidden = false;
          }
          if (input) focusEl(input);
          break;
        }
        const files = w.gitStaged.slice();
        const add = files.reduce((n, f) => n + f.add, 0);
        const del = files.reduce((n, f) => n + f.del, 0);
        w.gitHistory.unshift({
          hash: Math.random().toString(16).slice(2, 9),
          title: msg,
          author: "你",
          time: "刚刚",
          files: files.length,
          add,
          del,
          summary: "通过移动端 Git 面板提交的本地模拟提交。",
        });
        w.gitStaged = [];
        closeActiveOverlay(true);
        w.gitSub = "history";
        rerenderWorkspace();
        showToast("已提交（原型演示，不执行真实 Git 写操作）");
        break;
      }
      case "mws-open-commit-info": {
        const commit = S.workspace.gitHistory.find((c) => c.hash === el.dataset.hash);
        if (!commit) break;
        openOverlay({
          kind: "sheet",
          html: sheetHTML({
            title: commit.title,
            sub: `${commit.hash} · ${commit.author} · ${commit.time}`,
            body: `<div class="mg-detail-block"><p class="mg-run-summary">${esc(commit.summary)}</p><dl class="mg-kv"><div><dt>变更文件</dt><dd>${commit.files} 个</dd></div><div><dt>增删</dt><dd><span class="stat-add">+${commit.add}</span> <span class="stat-del">−${commit.del}</span></dd></div></dl></div>`,
          }),
          returnFocus: el,
          initialFocus: ".sheet-close",
        });
        break;
      }
      case "mws-term-select": {
        const w = S.workspace;
        w.terminalId = el.dataset.term;
        w.terminalDisconnected = false;
        w.terminalExited = false;
        w.terminalFullscreen = false;
        w.terminalLandscape = false;
        rerenderWorkspace();
        requestAnimationFrame(() => {
          const out = qs("#mws-term-output");
          if (out) out.scrollTop = out.scrollHeight;
        });
        break;
      }
      case "mws-term-new": {
        const w = S.workspace;
        wsInitRefs();
        w.extraTerminals = (w.extraTerminals || 1) + 1;
        const id = `t-new-${w.extraTerminals}`;
        const term = {
          id,
          name: `zsh ${w.extraTerminals}`,
          title: "新终端",
          status: "connected",
          owner: "此设备",
          cwd: "~/Projects/Larness",
          lines: [{ tone: "dim", text: "新终端会话已创建（原型模拟）" }],
        };
        w.terminals.push(term);
        w.terminalLogs[id] = term.lines;
        w.terminalId = id;
        rerenderWorkspace();
        requestAnimationFrame(() => focusEl(qs("#mws-term-input")));
        break;
      }
      case "mws-term-fullscreen": {
        const w = S.workspace;
        w.terminalFullscreen = !w.terminalFullscreen;
        w.terminalLandscape = false;
        rerenderWorkspace();
        requestAnimationFrame(() => focusEl(qs('[data-action="mws-term-fullscreen"]')));
        break;
      }
      case "mws-term-keyboard-toggle": {
        const w = S.workspace;
        w.terminalKeyboard = !w.terminalKeyboard;
        w.terminalLandscape = false;
        rerenderWorkspace();
        requestAnimationFrame(() => {
          if (w.terminalKeyboard) focusEl(qs("#mws-term-input"));
          else focusEl(qs('[data-action="mws-term-keyboard-toggle"]'));
        });
        break;
      }
      case "mws-term-landscape": {
        const w = S.workspace;
        w.terminalLandscape = !w.terminalLandscape;
        w.terminalKeyboard = false;
        w.terminalFullscreen = false;
        rerenderWorkspace();
        requestAnimationFrame(() => {
          const btn = qs('[data-action="mws-term-landscape"]');
          if (btn && w.terminalLandscape) focusEl(qs("#mws-term-input"));
          else focusEl(btn);
        });
        break;
      }
      case "mws-term-terminate": {
        const term = wsActiveTerminal();
        openTerminateConfirm(term, el);
        break;
      }
      case "mws-confirm-term-terminate": {
        wsInitRefs();
        const w = S.workspace;
        w.terminalDisconnected = false;
        w.terminalExited = false;
        const term = wsActiveTerminal();
        const t = w.terminals.find((x) => x.id === term.id);
        if (t) {
          t.status = "exited";
          t.exitCode = 143;
          appendTerminalOutput(t.id, [
            { tone: "warn", text: "^C · SIGTERM 已发送" },
            { tone: "dim", text: "进程已退出 · code 143" },
          ]);
        }
        closeActiveOverlay(true);
        rerenderWorkspace();
        showToast("终端及其受管进程已终止（原型演示）");
        break;
      }
      case "mws-term-reconnect": {
        const w = S.workspace;
        w.terminalDisconnected = false;
        const term = wsActiveTerminal();
        const t = w.terminals.find((x) => x.id === term.id);
        if (t) t.status = "connected";
        rerenderWorkspace();
        showToast("已重新连接终端（原型模拟）");
        break;
      }
      case "mws-term-restart": {
        const w = S.workspace;
        const term = wsActiveTerminal();
        const t = w.terminals.find((x) => x.id === term.id);
        if (t) {
          t.status = "connected";
          t.exitCode = undefined;
          appendTerminalOutput(t.id, [{ tone: "dim", text: "新会话已启动 · 原型模拟" }]);
        }
        w.terminalExited = false;
        rerenderWorkspace();
        requestAnimationFrame(() => focusEl(qs("#mws-term-input")));
        break;
      }
      case "mws-term-send":
        wsSendTerminalCommand();
        break;
      case "mws-term-key": {
        const key = el.dataset.key;
        if (key === "Ctrl" || key === "Alt") {
          openTermModMenu(el, key);
          break;
        }
        const w = S.workspace;
        const input = qs("#mws-term-input");
        if (!input || input.disabled) break;
        if (key === "Esc") {
          input.value = "";
          w.terminalInput = "";
          showToast("已发送 Esc（原型）");
        } else if (key === "Tab") {
          input.value = `${input.value}  `;
          w.terminalInput = input.value;
        } else if (key === "Up" || key === "Down") {
          const hist = ["pnpm test -- auth", "pnpm lint && pnpm typecheck", "pnpm build"];
          w.terminalHistoryIdx =
            key === "Up"
              ? Math.min(
                  hist.length - 1,
                  (w.terminalHistoryIdx < 0 ? -1 : w.terminalHistoryIdx) + 1,
                )
              : Math.max(-1, (w.terminalHistoryIdx || 0) - 1);
          input.value = w.terminalHistoryIdx >= 0 ? hist[w.terminalHistoryIdx] : "";
          w.terminalInput = input.value;
        } else if (key === "Left" || key === "Right") {
          const start = input.selectionStart || 0;
          const next = Math.max(0, Math.min(input.value.length, start + (key === "Left" ? -1 : 1)));
          try {
            input.setSelectionRange(next, next);
          } catch {}
        }
        focusEl(input);
        break;
      }
      case "mws-term-mod": {
        const mod = el.dataset.mod;
        const w = S.workspace;
        const term = wsActiveTerminal();
        closeActiveOverlay(false);
        if (mod === "ctrl-c") {
          appendTerminalOutput(term.id, [{ tone: "warn", text: "^C" }]);
          const out = qs("#mws-term-output");
          if (out) {
            out.innerHTML = `${wsTerminalOutputHTML(term)}<div class="term-line is-prompt"><span class="term-prompt">larness@studio</span> <span class="term-dim">${esc(term.cwd)} %</span> <span class="term-cursor" aria-hidden="true"></span></div>`;
            out.scrollTop = out.scrollHeight;
          }
          showToast("已发送 Ctrl+C 中断信号（原型）");
        } else if (mod === "ctrl-d") {
          appendTerminalOutput(term.id, [{ tone: "dim", text: "^D" }]);
          const out = qs("#mws-term-output");
          if (out) {
            out.innerHTML = `${wsTerminalOutputHTML(term)}<div class="term-line is-prompt"><span class="term-prompt">larness@studio</span> <span class="term-dim">${esc(term.cwd)} %</span> <span class="term-cursor" aria-hidden="true"></span></div>`;
            out.scrollTop = out.scrollHeight;
          }
          showToast("已发送 Ctrl+D（EOF，原型）");
        } else if (mod === "ctrl-l") {
          w.terminalLogs[term.id] = [];
          const out = qs("#mws-term-output");
          if (out)
            out.innerHTML = `<div class="term-line is-prompt"><span class="term-prompt">larness@studio</span> <span class="term-dim">${esc(term.cwd)} %</span> <span class="term-cursor" aria-hidden="true"></span></div>`;
          showToast("已清屏（Ctrl+L，原型）");
        } else {
          showToast(mod === "alt-left" ? "光标已按词左移（原型）" : "光标已按词右移（原型）");
        }
        break;
      }
      case "mws-term-copy": {
        const term = wsActiveTerminal();
        const text = (S.workspace.terminalLogs[term.id] || []).map((l) => l.text).join("\n");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(
            () => showToast("已复制终端输出"),
            () => showToast("原型演示：已触发复制（未写入系统剪贴板）"),
          );
        } else showToast("原型演示：已触发复制（未写入系统剪贴板）");
        break;
      }
      case "mws-term-paste": {
        const w = S.workspace;
        const input = qs("#mws-term-input");
        if (!input || input.disabled) break;
        const sample = "pnpm test -- auth";
        input.value = `${input.value}${sample}`;
        w.terminalInput = input.value;
        focusEl(input);
        showToast("已粘贴示例命令（原型演示）");
        break;
      }
      case "mws-preview-open": {
        const w = S.workspace;
        wsInitRefs();
        const svc = w.services.find((s) => s.id === el.dataset.service) || w.services[0];
        w.previewServiceId = svc.id;
        w.previewUnavailable = svc.status === "unavailable" || !svc.registered;
        w.previewFullscreen = false;
        w.tab = "preview";
        w.sub = w.previewUnavailable ? "preview-unavailable" : "preview-page";
        rerenderWorkspace();
        break;
      }
      case "mws-preview-back":
        S.workspace.sub = "";
        S.workspace.previewFullscreen = false;
        rerenderWorkspace({ focus: ".mws-tab.is-active" });
        break;
      case "mws-preview-refresh": {
        const w = S.workspace;
        if (w.previewLoading) break;
        w.previewLoading = true;
        const stage = qs("#mws-preview-stage");
        if (stage) stage.classList.add("is-loading");
        setTimeout(() => {
          w.previewLoading = false;
          const st = qs("#mws-preview-stage");
          if (st) st.classList.remove("is-loading");
          showToast("预览已刷新（原型模拟）");
        }, 520);
        break;
      }
      case "mws-preview-external":
        showToast("原型演示：外部打开仅模拟，不会访问真实服务地址");
        break;
      case "mws-preview-fullscreen":
        S.workspace.previewFullscreen = !S.workspace.previewFullscreen;
        rerenderWorkspace();
        break;
      case "mws-preview-copy": {
        const svc = S.workspace.services.find((s) => s.id === S.workspace.previewServiceId);
        const url = svc ? svc.url : "larness.local:6006";
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(
            () => showToast("已复制本机地址"),
            () => showToast(`本机地址：${url}（原型未写入剪贴板）`),
          );
        } else showToast(`本机地址：${url}（原型未写入剪贴板）`);
        break;
      }
      case "mws-service-detail": {
        wsInitRefs();
        S.workspace.serviceId = el.dataset.service;
        S.workspace.sub = "detail";
        S.workspace.logFollow = true;
        rerenderWorkspace();
        break;
      }
      case "mws-services-list":
        S.workspace.sub = "";
        rerenderWorkspace({ focus: ".mws-tab.is-active" });
        break;
      case "mws-service-logs":
        S.workspace.serviceId = el.dataset.service;
        S.workspace.sub = "logs";
        rerenderWorkspace();
        break;
      case "mws-service-follow": {
        const w = S.workspace;
        w.logFollow = !w.logFollow;
        const btn = el.closest(".mws-follow-switch") || el;
        if (btn.classList.contains("mws-follow-switch")) {
          btn.setAttribute("aria-checked", String(w.logFollow));
          btn.innerHTML = `${w.logFollow ? "跟随中" : "已暂停"}<span class="switch" aria-checked="${w.logFollow}" aria-hidden="true"></span>`;
        }
        rerenderWorkspace({ keepScroll: true });
        break;
      }
      case "mws-service-bottom": {
        const view = qs("#mws-log-view");
        if (view) view.scrollTop = view.scrollHeight;
        showToast("已回到最新日志");
        break;
      }
      case "mws-service-stop": {
        const svc = S.workspace.services.find((s) => s.id === el.dataset.service);
        if (svc) openServiceStopConfirm(svc, el);
        break;
      }
      case "mws-confirm-service-stop": {
        const svc = S.workspace.services.find((s) => s.id === S.workspace.serviceId);
        closeActiveOverlay(true);
        if (!svc) break;
        S.ops.busy = true;
        rerenderWorkspace({ keepScroll: true });
        setTimeout(() => {
          S.ops.busy = false;
          svc.status = "stopped";
          svc.pid = null;
          svc.uptime = "—";
          svc.memory = "—";
          svc.logs = svc.logs.concat([
            { tone: "dim", text: "SIGTERM received, process exited with code 0" },
          ]);
          if (S.screen === "workspace" && S.workspace.tab === "services")
            rerenderWorkspace({ keepScroll: true });
          showToast(`已停止「${svc.name}」（原型演示）`);
        }, 620);
        break;
      }
      case "mws-service-start": {
        if (S.ops.busy) break;
        const svc = S.workspace.services.find((s) => s.id === el.dataset.service);
        if (!svc) break;
        S.ops.busy = true;
        rerenderWorkspace({ keepScroll: true });
        setTimeout(() => {
          S.ops.busy = false;
          svc.status = "running";
          svc.pid = 48000 + Math.floor(Math.random() * 900);
          svc.uptime = "刚刚启动";
          svc.memory = "182 MB";
          svc.logs = svc.logs.concat([
            { tone: "dim", text: "server listening on 127.0.0.1:" + svc.port },
          ]);
          if (S.screen === "workspace" && S.workspace.tab === "services")
            rerenderWorkspace({ keepScroll: true });
          showToast(`已启动「${svc.name}」（原型演示）`);
        }, 620);
        break;
      }
      case "open-ops-from-ws":
        S.workspace.tab = "services";
        goScreen("ops", { from: "workspace" });
        break;
      case "workspace-sheet-item": {
        const tab = el.dataset.tab;
        closeActiveOverlay(false);
        goScreen("workspace", {
          tab,
          state: tab === "services" ? "services" : tab === "preview" ? "preview-page" : undefined,
        });
        break;
      }

      /* automation */
      case "auto-create":
        S.automation.editError = null;
        S.automation.draft = newAutomationCreateDraft(true);
        navigateToRoute({
          screen: "automation",
          view: "create",
          task: S.automation.activeId || undefined,
        });
        requestAnimationFrame(() => focusEl(qs("#auto-name")));
        break;
      case "auto-open": {
        const id = el.dataset.id;
        const runId = el.dataset.run || null;
        const alreadyDetail = S.screen === "automation" && S.automation.view === "detail";
        navigateToRoute(
          { screen: "automation", view: "detail", task: id, run: runId || undefined },
          { replace: alreadyDetail },
        );
        if (runId)
          requestAnimationFrame(() => {
            const d = qs("#auto-run-detail");
            if (d) d.scrollIntoView({ block: "nearest" });
          });
        break;
      }
      case "auto-edit": {
        const task = automationById(el.dataset.id || S.automation.activeId);
        if (!task) {
          showToast("任务不存在或已被删除（原型）");
          break;
        }
        S.automation.editError = null;
        S.automation.draft = newAutomationEditDraft(task);
        navigateToRoute({ screen: "automation", view: "edit", task: task.id });
        requestAnimationFrame(() => focusEl(qs("#auto-name")));
        break;
      }
      case "auto-back": {
        const wasEdit = S.automation.view === "edit";
        const missing = S.automation.editError && S.automation.editError.reason === "missing";
        const task = wasEdit && !missing ? automationById(S.automation.activeId) : null;
        const fallback =
          wasEdit && task
            ? { screen: "automation", view: "detail", task: task.id }
            : { screen: "automation", view: "list", task: S.automation.activeId || undefined };
        S.automation.draft = null;
        S.automation.editError = null;
        goBackTo(fallback);
        break;
      }
      case "auto-go-list":
        S.automation.draft = null;
        S.automation.editError = null;
        navigateToRoute({ screen: "automation", view: "list" }, { replace: true, force: true });
        break;
      case "auto-list":
        S.automation.draft = null;
        S.automation.editError = null;
        goBackTo({ screen: "automation", view: "list", task: S.automation.activeId || undefined });
        break;
      case "auto-list-detail":
        navigateToRoute(
          {
            screen: "automation",
            view: "detail",
            task: el.dataset.id || S.automation.activeId || undefined,
          },
          { replace: true },
        );
        break;
      case "auto-toggle-draft": {
        const a = S.automation;
        if (a.view === "create") {
          if (!automationDraftBinding(a.draft, "create", null)) break;
        } else if (a.view === "edit") {
          if (!automationDraftBinding(a.draft, "edit", a.activeId)) break;
        } else break;
        a.draft.enabled = a.draft.enabled === false;
        a.draft.dirty = true;
        const on = a.draft.enabled !== false;
        el.setAttribute("aria-checked", String(on));
        const sw = el.querySelector(".switch");
        if (sw) sw.setAttribute("aria-checked", String(on));
        break;
      }
      case "auto-save": {
        const a = S.automation;
        const mode = a.view;
        const routeNow = snapshotRoute();
        // 1. Current route mode must still be an automation create/edit form.
        if (
          !["create", "edit"].includes(mode) ||
          routeNow.screen !== "automation" ||
          routeNow.view !== mode
        ) {
          autoFormError("当前页面状态已变化，无法保存。请返回任务列表后重试。");
          break;
        }
        const form = qs("#auto-form");
        if (!form || form.dataset.mode !== mode) {
          autoFormError("表单上下文已变化，已阻止保存。请返回任务列表后重试。");
          break;
        }
        const draft = a.draft;
        let targetTask = null;
        if (mode === "edit") {
          // 2. Target task must exist exactly (never fall back to another task).
          const taskId = a.activeId;
          targetTask = automationById(taskId);
          if (!targetTask) {
            a.draft = null;
            a.editError = { reason: "missing", taskId: taskId || "" };
            mountManage({ keepScroll: true });
            break;
          }
          // 3. Draft and rendered form must belong to the current routed task.
          if (
            !draft ||
            draft.mode !== "edit" ||
            draft.taskId !== taskId ||
            draft.taskId !== targetTask.id ||
            form.dataset.taskId !== taskId
          ) {
            autoFormError(
              "草稿所属任务与当前编辑任务不一致，已阻止保存。请返回任务列表后重新进入。",
            );
            break;
          }
        } else {
          if (!draft || draft.mode !== "create" || draft.taskId != null || form.dataset.taskId) {
            autoFormError("新建草稿上下文无效，已阻止保存。请返回任务列表后重试。");
            break;
          }
        }
        clearAutoFormErrors();
        const nameEl = qs("#auto-name");
        const schedEl = qs("#auto-schedule");
        const cmdEl = qs("#auto-cmd");
        const name = (nameEl ? nameEl.value : draft.name || "").trim();
        const schedule = (schedEl ? schedEl.value : draft.schedule || "")
          .trim()
          .replace(/\s+/g, " ");
        const command = (cmdEl ? cmdEl.value : draft.command || "").trim();
        const scheduleCheck = classifyAutomationSchedule(schedule);
        const scheduleOk =
          scheduleCheck.status === "valid" || scheduleCheck.status === "unsupported";
        const problems = [];
        if (!name) problems.push(["任务名称", nameEl]);
        if (!command) problems.push(["执行命令或提示", cmdEl]);
        if (!scheduleOk) autoScheduleFieldError(scheduleCheck.message);
        if (problems.length) {
          autoFormError(`请填写${problems.map((p) => p[0]).join("、")}`);
          focusEl(problems[0][1]);
          break;
        }
        if (!scheduleOk) {
          focusEl(schedEl);
          break;
        }
        draft.name = name;
        draft.schedule = schedule;
        draft.command = command;
        if (mode === "create") {
          const task = {
            ...D.management.newAutomation,
            id: `task-${Date.now().toString(36).slice(-4)}`,
            name,
            schedule,
            command,
            enabled: draft.enabled !== false,
            lastResult: null,
            nextRun: null,
            runs: [],
          };
          syncAutomationTask(task);
          D.management.automations.push(task);
          a.activeId = task.id;
          a.draft = null;
          a.editError = null;
          navigateToRoute(
            { screen: "automation", view: "detail", task: task.id },
            { replace: true },
          );
          showToast("自动化任务已创建（原型演示）");
        } else {
          const task = automationById(a.activeId);
          if (!task || task.id !== targetTask.id) {
            autoFormError("目标任务已不存在，已阻止保存。请返回任务列表后重试。");
            break;
          }
          task.name = name;
          task.schedule = schedule;
          task.command = command;
          task.enabled = draft.enabled !== false;
          syncAutomationTask(task);
          a.draft = null;
          a.editError = null;
          goBackTo({ screen: "automation", view: "detail", task: task.id });
          if (navStack.length <= 1)
            requestAnimationFrame(() => focusEl(qs("#auto-name") || qs(".mg-detail-head h1")));
          showToast("任务已保存（原型演示）");
        }
        break;
      }
      case "auto-toggle": {
        const task = automationBy(el.dataset.id);
        task.enabled = !task.enabled;
        syncAutomationTask(task);
        const inDetail = Boolean(el.closest(".mg-detail-content"));
        const focusSel = inDetail
          ? `.mg-detail-content [data-action="auto-toggle"][data-id="${escapeSelector(task.id)}"]`
          : `.mg-list [data-action="auto-toggle"][data-id="${escapeSelector(task.id)}"]`;
        rerenderAutomationDetail();
        requestAnimationFrame(() => focusEl(qs(focusSel)));
        showToast(
          task.enabled ? `已启用「${task.name}」（原型）` : `已暂停「${task.name}」（原型）`,
        );
        break;
      }
      case "auto-open-run": {
        const taskId = el.dataset.id || S.automation.activeId;
        const runId = el.dataset.run;
        const alreadyDetail =
          S.screen === "automation" &&
          S.automation.view === "detail" &&
          S.automation.activeId === taskId;
        navigateToRoute(
          { screen: "automation", view: "detail", task: taskId, run: runId || undefined },
          { replace: alreadyDetail },
        );
        requestAnimationFrame(() => {
          const d = qs("#auto-run-detail");
          if (d) d.scrollIntoView({ block: "nearest" });
        });
        break;
      }
      case "auto-run-now": {
        if (S.automation.busy) break;
        const task = automationBy(S.automation.activeId || el.dataset.id);
        if (!task) break;
        S.automation.busy = true;
        rerenderAutomationDetail();
        setTimeout(() => {
          S.automation.busy = false;
          const run = {
            id: `run-${Date.now().toString(36).slice(-4)}`,
            status: "success",
            startedAt: "刚刚",
            duration: "11 秒",
            trigger: "手动重试",
            summary: "重新运行成功，全部检查通过。",
            logs: ["运行 " + task.command, "全部检查通过", "完成 · 退出码 0"],
          };
          task.runs.unshift(run);
          task.lastResult = { status: "success", label: "成功", time: "刚刚", duration: "11 秒" };
          syncAutomationTask(task);
          S.automation.runId = run.id;
          if (S.screen === "automation") rerenderAutomationDetail();
          syncCurrentHistoryRoute();
          showToast("已重新运行任务并成功（原型演示）");
        }, 640);
        break;
      }

      /* ops */
      case "ops-detail": {
        const id = el.dataset.app || el.dataset.id;
        if (S.screen === "ops" && S.ops.view === "logs") {
          goBackTo({ screen: "ops", view: "detail", app: S.ops.activeId || id });
          break;
        }
        const alreadyDetail = S.screen === "ops" && S.ops.view === "detail";
        navigateToRoute({ screen: "ops", view: "detail", app: id }, { replace: alreadyDetail });
        break;
      }
      case "ops-list":
        goBackTo({ screen: "ops", view: "list", app: S.ops.activeId || undefined });
        break;
      case "ops-logs": {
        const id = el.dataset.app || S.ops.activeId;
        S.ops.follow = true;
        navigateToRoute({ screen: "ops", view: "logs", app: id });
        break;
      }
      case "ops-follow": {
        S.ops.follow = !S.ops.follow;
        rerenderOpsDetail();
        requestAnimationFrame(() => focusEl(qs(".mg-follow-btn")));
        break;
      }
      case "ops-log-bottom": {
        const pre = qs("#ops-log-full");
        if (pre) pre.scrollTop = pre.scrollHeight;
        showToast("已回到最新日志");
        break;
      }
      case "ops-start": {
        if (S.ops.busy) break;
        const app = opsAppBy(el.dataset.app);
        S.ops.busy = true;
        S.ops.activeId = app.id;
        rerenderOpsDetail();
        setTimeout(() => {
          S.ops.busy = false;
          app.status = "online";
          app.pid = 5200 + Math.floor(Math.random() * 800);
          app.uptime = "刚刚启动";
          app.restarts += 1;
          app.lastError = "";
          app.memory = "152 MB";
          app.cpu = "0.8%";
          app.logs = app.logs.concat([
            { tone: "dim", text: "PM2 start · 进程已启动" },
            { tone: "dim", text: `HTTP 服务监听 127.0.0.1:${app.port}` },
          ]);
          if (S.screen === "ops") rerenderOpsDetail();
          syncCurrentHistoryRoute();
          showToast(`已启动「${app.name}」（原型演示）`);
        }, 640);
        break;
      }
      case "ops-stop": {
        const app = opsAppBy(el.dataset.app);
        openOpsConfirm("stop", app, el);
        break;
      }
      case "ops-restart": {
        const app = opsAppBy(el.dataset.app);
        openOpsConfirm("restart", app, el);
        break;
      }
      case "confirm-ops-action": {
        const pending = S.ops.confirm;
        if (!pending || S.ops.busy) break;
        const app = opsAppBy(pending.id);
        const trigger = activeOverlay ? activeOverlay.returnFocus : null;
        closeActiveOverlay(false);
        S.ops.busy = true;
        S.ops.activeId = app.id;
        rerenderOpsDetail();
        setTimeout(() => {
          S.ops.busy = false;
          if (pending.action === "stop") {
            app.status = "stopped";
            app.pid = null;
            app.uptime = "—";
            app.memory = "—";
            app.cpu = "—";
            app.logs = app.logs.concat([
              { tone: "dim", text: "SIGTERM received · PM2 stop · process exited with code 0" },
            ]);
          } else {
            app.status = "online";
            app.pid = 5200 + Math.floor(Math.random() * 800);
            app.uptime = "刚刚重启";
            app.restarts += 1;
            app.lastError = "";
            app.memory = "150 MB";
            app.cpu = "1.0%";
            app.logs = app.logs.concat([{ tone: "dim", text: "PM2 restart · 进程已重新启动" }]);
          }
          S.ops.confirm = null;
          if (S.screen === "ops") rerenderOpsDetail();
          syncCurrentHistoryRoute();
          showToast(
            pending.action === "stop"
              ? `已停止「${app.name}」（原型演示）`
              : `已重启「${app.name}」（原型演示）`,
          );
          if (trigger) requestAnimationFrame(() => focusEl(qs(".mg-detail-content") || null));
        }, 640);
        break;
      }
      case "more-sheet-item": {
        closeActiveOverlay(true);
        showToast("原型演示：该会话操作不会修改数据");
        break;
      }
      default:
        break;
    }
  });

  /* ---------------- Toolbar ---------------- */

  function toolbarStatesFor(screen) {
    if (screen === "login")
      return [
        ["", "默认"],
        ["help", "帮助展开"],
      ];
    if (screen === "home-mobile")
      return [
        ["", "默认"],
        ["composing", "聚焦"],
        ["keyboard", "键盘模拟"],
      ];
    if (screen === "chat")
      return [
        ["running", "运行中"],
        ["question", "待回答"],
        ["deferred", "已暂后"],
        ["approval", "待批准"],
        ["failed", "失败"],
        ["stopped-approval", "已停止"],
        ["stopped-question", "停止·待回答"],
        ["stopped-failed", "停止·失败"],
        ["stopped-running", "停止·运行中"],
        ["completed", "已完成"],
        ["reconnecting", "断线"],
        ["keyboard", "键盘"],
      ];
    if (screen === "home-desktop")
      return [
        ["", "默认"],
        ["collapsed", "导航收起"],
      ];
    if (screen === "collab")
      return [
        ["files", "文件"],
        ["git", "Git"],
        ["terminal", "终端"],
        ["preview", "预览"],
        ["focus", "隐藏工作空间"],
        ["expand", "全宽工作空间"],
        ["view-workspace", "窄屏工作空间"],
        ["tree", "文件树浮层"],
        ["nav-collapsed", "导航收起"],
      ];
    if (screen === "workspace")
      return [
        ["files", "文件"],
        ["search", "搜索"],
        ["transfers", "传输"],
        ["file", "文件查看"],
        ["edit", "文件编辑"],
        ["git", "Git"],
        ["diff", "Diff"],
        ["history", "历史"],
        ["terminal", "终端"],
        ["terminal-fullscreen", "终端全屏"],
        ["terminal-keyboard", "终端键盘"],
        ["terminal-disconnected", "终端断线"],
        ["terminal-exited", "进程退出"],
        ["preview", "预览列表"],
        ["preview-page", "预览页面"],
        ["preview-unavailable", "预览不可用"],
        ["services", "服务"],
        ["service-detail", "服务详情"],
        ["service-logs", "服务日志"],
      ];
    if (screen === "automation")
      return [
        ["list", "任务列表"],
        ["detail", "任务详情"],
        ["edit", "编辑任务"],
        ["create", "新建任务"],
        ["failed", "失败记录"],
      ];
    if (screen === "ops")
      return [
        ["list", "应用列表"],
        ["detail", "应用详情"],
        ["logs", "日志"],
        ["confirm", "停止确认"],
      ];
    return [
      ["root", "首页"],
      ["models", "模型与凭据"],
      ["connection", "连接详情"],
      ["add-model", "添加连接"],
      ["replace-key", "更换凭据"],
      ["edit-connection", "编辑连接"],
      ["delete-connection", "删除连接"],
      ["models-empty", "未配置空态"],
      ["appearance", "外观"],
      ["web", "联网搜索"],
      ["memory", "记忆与偏好"],
      ["session", "当前登录"],
      ["about", "关于"],
      ["logout", "退出登录"],
    ];
  }

  function toolbarStatesActive(screen) {
    if (screen === "login") return [S.login.help ? "help" : ""];
    if (screen === "home-mobile")
      return [S.homeMobile.keyboard ? "keyboard" : S.homeMobile.composing ? "composing" : ""];
    if (screen === "chat") {
      if (S.chat.keyboard) return ["keyboard"];
      if (S.chat.phase === "stopped") return [`stopped-${S.chat.stoppedFrom}`];
      return [S.chat.phase];
    }
    if (screen === "home-desktop") return [S.homeDesktop.userCollapsed ? "collapsed" : ""];
    if (screen === "collab") {
      const active = [S.collab.panel];
      if (S.collab.focus) active.push("focus");
      if (S.collab.wsExpanded) active.push("expand");
      if (S.collab.viewMode === "workspace") active.push("view-workspace");
      if (S.collab.treeFloating) active.push("tree");
      if (S.collab.navPref === "collapsed") active.push("nav-collapsed");
      return active;
    }
    if (screen === "workspace") {
      const w = S.workspace;
      if (w.tab === "terminal") {
        if (w.terminalFullscreen) return ["terminal-fullscreen"];
        if (w.terminalKeyboard) return ["terminal-keyboard"];
        if (w.terminalDisconnected || wsTermStatus(wsActiveTerminal()) === "disconnected")
          return ["terminal-disconnected"];
        if (wsTermStatus(wsActiveTerminal()) === "exited") return ["terminal-exited"];
        return ["terminal"];
      }
      if (w.tab === "preview") {
        if (w.sub === "preview-page" || w.sub === "preview-unavailable") return [w.sub];
        return ["preview"];
      }
      if (w.tab === "services") {
        if (w.sub === "detail") return ["service-detail"];
        if (w.sub === "logs") return ["service-logs"];
        return ["services"];
      }
      if (w.tab === "git") {
        if (w.gitDiff) return ["diff"];
        if (w.gitSub === "history") return ["history"];
        return ["git"];
      }
      if (w.tab === "files") {
        if (w.sub === "transfers") return ["transfers"];
        if (w.sub === "edit") return ["edit"];
        if (w.sub === "file") return ["file"];
        if (w.searchOpen || w.search) return ["search"];
        return ["files"];
      }
      return [w.tab];
    }
    if (screen === "automation") {
      if (
        initialState === "failed" ||
        (S.automation.activeId === "nightly-test" &&
          S.automation.runId === "r3" &&
          S.automation.view !== "list")
      )
        return ["failed"];
      return [S.automation.view];
    }
    if (screen === "ops") {
      return [S.ops.view === "detail" ? "detail" : S.ops.view];
    }
    if (S.settings.view !== "root") return [S.settings.view];
    return ["root"];
  }

  function buildProtoBar() {
    const screens = [
      ["login", "登录"],
      ["home-mobile", "新对话"],
      ["chat", "长对话"],
      ["home-desktop", "桌面首页"],
      ["collab", "协作"],
      ["workspace", "工作空间"],
      ["settings", "设置"],
      ["automation", "自动化"],
      ["ops", "运维"],
    ];
    const stateButtons = toolbarStatesFor(S.screen)
      .map(
        ([id, label]) =>
          `<button type="button" class="pb-btn" data-pb-state="${id}">${label}</button>`,
      )
      .join("");
    protoBar.innerHTML = `<a class="pb-back" href="index.html">← 总览</a>
      <span class="pb-name">Larness V3.2.1</span>
      <span class="pb-sep"></span>
      <span class="pb-group"><span class="pb-label">页面</span>${screens
        .map(
          ([id, label]) =>
            `<a class="pb-link pb-screen-link ${S.screen === id ? "is-active" : ""}" data-screen-link="${id}" href="${protoUrl(id, { theme: S.theme })}">${label}</a>`,
        )
        .join("")}</span>
      <span class="pb-sep"></span>
      <span class="pb-group"><span class="pb-label">状态</span>${stateButtons}</span>
      <span class="pb-sep"></span>
      <span class="pb-group"><span class="pb-label">画布</span><button type="button" class="pb-btn" data-pb-theme="light">浅色</button><button type="button" class="pb-btn" data-pb-theme="dark">深色</button><button type="button" class="pb-btn" data-pb-reset="1">重置</button></span>`;
  }

  function syncToolbar() {
    if (!protoBar || embed) return;
    qsa(".pb-screen-link", protoBar).forEach((a) => {
      a.classList.toggle("is-active", a.dataset.screenLink === S.screen);
      a.setAttribute("href", protoUrl(a.dataset.screenLink, { theme: S.theme }));
    });
    const activeStates = toolbarStatesActive(S.screen);
    qsa("[data-pb-state]", protoBar).forEach((b) => {
      b.classList.toggle("is-active", activeStates.includes(b.dataset.pbState));
    });
    qsa("[data-pb-theme]", protoBar).forEach((b) => {
      b.classList.toggle("is-active", b.dataset.pbTheme === S.theme);
    });
  }

  protoBar.addEventListener("click", (e) => {
    const tb = e.target.closest("[data-pb-state], [data-pb-theme], [data-pb-reset]");
    if (!tb) return;
    if (tb.dataset.pbReset) {
      location.reload();
      return;
    }
    if (tb.dataset.pbTheme) {
      S.theme = tb.dataset.pbTheme === "dark" ? "dark" : "light";
      html.dataset.theme = S.theme;
      syncToolbar();
      return;
    }
    const id = tb.dataset.pbState;
    applyToolbarState(id);
  });

  function applyToolbarState(id) {
    if (S.screen === "login") {
      S.login.help = id === "help";
      const exp = qs("#login-help");
      const inner = exp ? exp.querySelector(".expander-inner") : null;
      const btn = qs(".help-toggle");
      if (btn) btn.setAttribute("aria-expanded", String(S.login.help));
      if (exp) exp.dataset.open = String(S.login.help);
      if (inner) {
        if (S.login.help) {
          inner.removeAttribute("inert");
          inner.removeAttribute("aria-hidden");
        } else {
          inner.setAttribute("inert", "");
          inner.setAttribute("aria-hidden", "true");
        }
      }
    } else if (S.screen === "home-mobile") {
      if (id === "keyboard") {
        setHomeMobileKeyboard(true);
      } else if (id === "composing") {
        if (S.homeMobile.keyboard) setHomeMobileKeyboard(false);
        const screen = qs("#screen-home-mobile");
        S.homeMobile.composing = true;
        if (screen) screen.classList.add("is-composing");
        const ta = qs(".composer-input");
        if (ta) focusEl(ta);
        requestAnimationFrame(() => layoutHomeMobile());
      } else {
        if (S.homeMobile.keyboard) setHomeMobileKeyboard(false);
        const screen = qs("#screen-home-mobile");
        S.homeMobile.composing = false;
        if (screen) screen.classList.remove("is-composing");
        requestAnimationFrame(() => layoutHomeMobile());
      }
    } else if (S.screen === "chat") {
      applyChatToolbarState(id);
      return;
    } else if (S.screen === "home-desktop") {
      S.homeDesktop.userCollapsed = id === "collapsed";
      applyDesktopNavState();
    } else if (S.screen === "collab") {
      applyCollabToolbarState(id);
      return;
    } else if (S.screen === "settings") {
      applySettingsToolbarState(id);
    } else if (["workspace", "automation", "ops"].includes(S.screen)) {
      navigateToRoute(routeFromLegacy(S.screen, { state: id }), { replace: true, force: true });
      return;
    }
    syncToolbar();
  }

  function applyChatToolbarState(id) {
    cancelStop();
    removeReconnectBanner();
    S.chat.openSteps.clear();
    S.chat.openResolved = false;
    S.chat.openFailure = false;
    S.chat.openChecks = false;
    S.chat.openOutcomeFiles = false;
    S.chat.stopping = false;
    S.chat.actionBusy = false;
    if (id === "keyboard") {
      S.chat.phase = "running";
      S.chat.answered = true;
      S.chat.answerId = S.chat.answerId || "keep";
      S.chat.stoppedFrom = "approval";
      if (S.chat.selection == null) S.chat.selection = 0;
      refreshChatEverything({ scroll: "bottom", smooth: false });
      syncChatKeyboard(true);
      syncToolbar();
      return;
    }
    if (S.chat.keyboard) syncChatKeyboard(false);
    S.chat.keyboard = false;
    if (CHAT_STATE_MAP[id]) {
      S.chat.phase = CHAT_STATE_MAP[id][0];
      S.chat.stoppedFrom = CHAT_STATE_MAP[id][1];
    } else {
      S.chat.phase = pickParam(id === "recovered" ? "completed" : id, CHAT_PHASES, "running");
      S.chat.stoppedFrom = "approval";
    }
    if (S.chat.phase === "question") {
      S.chat.selection = null;
      S.chat.deferredSelection = null;
      S.chat.answered = false;
      S.chat.answerId = null;
    } else if (S.chat.phase === "deferred") {
      S.chat.selection = null;
      S.chat.deferredSelection = null;
      S.chat.answered = false;
      S.chat.answerId = null;
    } else {
      S.chat.answered = true;
      S.chat.answerId = S.chat.answerId || "keep";
    }
    refreshChatEverything({
      scroll: S.chat.phase === "failed" ? "failed" : "bottom",
      smooth: false,
    });
    syncToolbar();
  }

  function applySettingsToolbarState(id) {
    if (activeOverlay) closeActiveOverlay(false);
    if (id === "appearance" && window.innerWidth >= 900) {
      S.settings.returnRow = "appearance";
      navigateToRoute({ screen: "settings", view: "appearance" }, { replace: true, force: true });
      return;
    }
    if (["appearance", "logout", "models-empty"].includes(id)) {
      if (S.settings.view !== "root") {
        S.settings.rootScroll = 0;
        settingsBack();
        if (S.settings.view !== "root") settingsBack();
      }
      if (id === "appearance") {
        S.settings.returnRow = "appearance";
        openAppearanceSheet(qs('[data-focus-key="row-appearance"]') || null);
      } else if (id === "logout") {
        openLogoutAlert(qs('[data-focus-key="logout-btn"]') || null);
      } else {
        S.settings.connections = [];
        S.settings.returnRow = "models";
        openSettingsDetailNew("models");
      }
      return;
    }
    if (id === "root") {
      if (S.settings.view !== "root") settingsBack();
      return;
    }
    if (id === "models") {
      S.settings.returnRow = "models";
      openSettingsDetailNew("models");
      return;
    }
    if (
      id === "connection" ||
      id === "replace-key" ||
      id === "edit-connection" ||
      id === "delete-connection"
    ) {
      S.settings.connectionId =
        id === "connection"
          ? q.get("connection") || "deepseek-team"
          : id === "replace-key"
            ? "deepseek-team"
            : "openai-backup";
      S.settings.view = "models";
      openSettingsDetailNew("connection");
      if (id === "replace-key") openReplaceKeySheet(connById("deepseek-team"), null);
      if (id === "edit-connection") openEditConnectionSheet(connById("deepseek-personal"), null);
      if (id === "delete-connection") openDeleteConnectionAlert(connById("openai-backup"), null);
      return;
    }
    if (id === "add-model") {
      openAddConnection();
      return;
    }
    S.settings.returnRow = id;
    openSettingsDetailNew(id);
  }

  /* ---------------- Init ---------------- */

  function applyRootAttrs() {
    html.dataset.theme = S.theme;
    html.dataset.embed = embed ? "1" : "0";
    const mobile = ["login", "home-mobile", "chat", "workspace"].includes(S.screen);
    html.dataset.mobile = mobile ? "1" : "0";
    html.dataset.screen = S.screen;
    html.dataset.modality = "pointer";
    html.classList.toggle("sim-safe", simSafe);
  }

  function injectMobileHeroDecor() {}
  function mountScreen() {
    if (S.screen === "login") mountLogin();
    else if (S.screen === "home-mobile") mountHomeMobile();
    else if (S.screen === "chat") mountChat();
    else if (S.screen === "home-desktop") mountHomeDesktop();
    else if (S.screen === "collab") mountCollab();
    else if (S.screen === "workspace") mountWorkspace();
    else if (S.screen === "automation") mountAutomation();
    else if (S.screen === "ops") mountOps();
    else mountSettings();
  }

  function routeFromLocation() {
    const u = new URLSearchParams(location.search);
    const raw = u.get("screen") || "chat";
    const screen = pickParam(ALIASES[raw] || raw, SCREENS, "chat");
    return routeFromLegacy(screen, {
      state: u.get("state") || "",
      tab: u.get("tab") || "",
      from: u.get("from") || "",
      task: u.get("task") || undefined,
      run: u.get("run") || undefined,
      app: u.get("app") || undefined,
      connection: u.get("connection") || undefined,
      panel: u.get("panel") || undefined,
    });
  }

  window.addEventListener("popstate", (e) => {
    const st = e.state;
    if (st && st.__larness && st.route) {
      navStack =
        Array.isArray(st.stack) && st.stack.length
          ? st.stack.map((r) => ({ ...r }))
          : [{ ...st.route }];
      applyRoute(st.route, { pop: true });
      saveNavState();
    } else {
      const route = routeFromLocation();
      navStack = [route];
      applyRoute(route, { initial: true });
    }
  });
  window.addEventListener("pagehide", () => saveNavState());

  currentRoute = snapshotRoute();
  navStack = [currentRoute];
  if (S.screen === "automation") ensureAutomationRouteContext(currentRoute);
  try {
    history.replaceState(
      { __larness: true, route: currentRoute, stack: navStack },
      "",
      location.href,
    );
  } catch {}
  applyRootAttrs();
  if (!embed) buildProtoBar();
  mountScreen();
  if (["settings", "automation", "ops"].includes(S.screen)) {
    const sc = qs("#manage-scroll");
    if (sc && S.routeScroll[routeKey(currentRoute)])
      sc.scrollTop = S.routeScroll[routeKey(currentRoute)];
  }
  syncToolbar();
  window.addEventListener("resize", () => {
    if (S.screen === "home-mobile") layoutHomeMobile();
  });

  window.__LARNESS_V31__ = {
    state: S,
    data: D,
    refreshComposer,
    layoutHomeMobile,
    saveNavState,
    navigateToRoute,
    snapshotRoute,
  };
  window.__LARNESS_V3__ = window.__LARNESS_V31__;
})();
