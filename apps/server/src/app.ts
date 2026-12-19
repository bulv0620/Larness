import cookie from "@fastify/cookie";
import { type AppConfig, IDLE_TTL_MINUTES, type WebAuthnRuntime } from "@larness/shared";
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from "fastify";
import { registerApprovalRoutes } from "./api/approvals.js";
import { registerAuthRoutes } from "./api/auth.js";
import { registerBootstrapRoutes } from "./api/bootstrap.js";
import { registerCommandRoutes } from "./api/commands.js";
import { registerFileRoutes } from "./api/files.js";
import { registerFsRoutes } from "./api/fs.js";
import { registerGitRoutes } from "./api/git.js";
import { registerHealthRoute } from "./api/health.js";
import { registerInputRequestRoutes } from "./api/input-requests.js";
import { registerJobRoutes } from "./api/jobs.js";
import { registerMemoryRoutes } from "./api/memories.js";
import { registerModelRoutes } from "./api/models.js";
import { registerPairingRoutes } from "./api/pairing.js";
import { registerPreviewRoutes } from "./api/previews.js";
import { registerProcessRoutes } from "./api/processes.js";
import { registerProjectRoutes } from "./api/projects.js";
import { registerResourceActionRoutes } from "./api/resource-actions.js";
import { registerResourceEventRoutes } from "./api/resource-events.js";
import { registerServiceOpsRoutes } from "./api/service-ops.js";
import { registerServiceRoutes } from "./api/services.js";
import { registerSessionRoutes, type TurnControls } from "./api/sessions.js";
import { registerStaticRoutes } from "./api/static.js";
import { registerSystemRoutes } from "./api/system.js";
import { registerTerminalRoutes } from "./api/terminals.js";
import { registerWebAuthnRoutes } from "./api/webauthn.js";
import { registerWebSearchRoutes } from "./api/webSearch.js";
import { resolveActiveSession } from "./auth/sessions.js";
import type { Database } from "./db/client.js";
import { getAccessBinding } from "./db/repositories/access-binding.js";
import { appendAudit } from "./db/repositories/audit.js";
import { type DevWebOptions, registerDevWeb } from "./dev-web/routes.js";
import { registerErrorHandler } from "./errors.js";
import type { AttachmentService } from "./modules/attachments/service.js";
import { CommandManager } from "./modules/commands/manager.js";
import { knownCredentialGuard } from "./modules/files/credentials.js";
import { FileWatchManager } from "./modules/files/watcher.js";
import { GitManager } from "./modules/git/manager.js";
import type { JobService } from "./modules/jobs/service.js";
import type { MemoryService } from "./modules/memory/service.js";
import type { DeepSeekCatalogFetcher } from "./modules/models/catalog.js";
import type { ModelProbeResolver } from "./modules/models/probe.js";
import type { PreviewRegistry } from "./modules/previews/registry.js";
import type { ProcessManager } from "./modules/processes/manager.js";
import { ResourceEventBus } from "./modules/resources/events.js";
import type { DeploymentAuthorizationService } from "./modules/service-ops/authorization.js";
import { DeploymentManager } from "./modules/service-ops/deployments.js";
import type { ServiceActionAuthorizationService } from "./modules/service-ops/serviceActions.js";
import type { ServiceOpsRuntime } from "./modules/service-ops/serviceOps.js";
import { ServiceManager } from "./modules/services/manager.js";
import { createHostMetricsService } from "./modules/system/metrics.js";
import { TerminalManager } from "./modules/terminals/manager.js";
import type { WebSearchService } from "./modules/web-search/service.js";
import { resolveRequestId } from "./request-id.js";
import { auditAccessDenied } from "./security/access-audit.js";
import { installSecurityGuard } from "./security/guard.js";
import { RateLimiter } from "./security/rate-limit.js";
import type { SecretStore } from "./security/secretStore.js";
import { registerWsRoutes } from "./ws/server.js";

export interface AppServices {
  db: Database;
  attachments?: AttachmentService;
  dataDir: string;
  config: AppConfig;
  webAuthn: WebAuthnRuntime;
  csrfKey: Buffer;
  secretStore?: SecretStore;
  catalogFetcher?: DeepSeekCatalogFetcher;
  modelProbeResolver?: ModelProbeResolver;
  turnControls?: TurnControls;
  commands?: CommandManager;
  terminals?: TerminalManager;
  processes?: ProcessManager;
  git?: GitManager;
  services?: ServiceManager;
  deployments?: DeploymentManager;
  deploymentAuthorizations?: DeploymentAuthorizationService;
  serviceActionAuthorizations?: ServiceActionAuthorizationService;
  serviceOps?: ServiceOpsRuntime;
  jobs?: JobService;
  memory?: MemoryService;
  webSearchService?: WebSearchService;
  previews?: PreviewRegistry | null;
  resourceEvents?: ResourceEventBus;
}

export interface CreateAppOptions {
  startedAt?: number;
  logger?: FastifyBaseLogger;
  /** Test fixtures may raise limits; production uses the default limiter. */
  rateLimiter?: RateLimiter;
  services?: AppServices;
  webDistDir?: string;
  devWeb?: Pick<DevWebOptions, "target" | "webRoot" | "roots">;
}

export function createApp(options: CreateAppOptions = {}): FastifyInstance {
  const startedAt = options.startedAt ?? Date.now();

  const app = Fastify({
    ...(options.logger ? { loggerInstance: options.logger } : { logger: false }),
    requestIdHeader: false,
    // Entry classification must use the raw socket peer/local addresses. Never
    // let Fastify rewrite request.ip from client-controlled forwarding headers.
    trustProxy: false,
    genReqId: (request) => resolveRequestId(request.headers["x-request-id"]),
  });

  if (options.services) {
    const { host, port } = options.services.config.server;
    const injectHost =
      host === "0.0.0.0" ||
      host === "::" ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "[::1]"
        ? `localhost:${port}`
        : host.includes(":")
          ? `[${host}]:${port}`
          : `${host}:${port}`;
    const originalInject = app.inject.bind(app);
    const wrappedInject = ((opts: unknown, callback?: unknown): unknown => {
      let next = opts;
      if (typeof opts === "string") {
        next = { url: opts, headers: { host: injectHost } };
      } else if (typeof opts === "object" && opts !== null) {
        const headers = {
          ...((opts as { headers?: Record<string, string | string[] | undefined> }).headers ?? {}),
        };
        if (headers.host === undefined && headers.Host === undefined) {
          headers.host = injectHost;
        }
        next = { ...(opts as Record<string, unknown>), headers };
      }
      if (callback === undefined) {
        return (originalInject as (input: unknown) => unknown)(next);
      }
      return (originalInject as (input: unknown, cb: unknown) => unknown)(next, callback);
    }) as typeof app.inject;
    app.inject = wrappedInject;
  }

  app.addHook("onSend", async (request, reply, payload) => {
    reply.header("x-request-id", request.id);

    if (request.url.startsWith("/api/")) {
      reply.header("cache-control", "no-store");
    }

    return payload;
  });

  app.register(cookie);

  registerErrorHandler(app);
  registerHealthRoute(app, startedAt);

  if (options.services) {
    installSecurityGuard(app, {
      ...options.services,
      limiter: options.rateLimiter ?? new RateLimiter(),
      devWeb: options.devWeb !== undefined,
    });
    registerBootstrapRoutes(app, options.services);
    registerSystemRoutes(app, {
      db: options.services.db,
      dataDir: options.services.dataDir,
      metrics: createHostMetricsService(options.services.dataDir, {
        onDiskError: (error) => app.log.warn({ err: error }, "host disk metrics unavailable"),
      }),
    });
  }

  if (options.services) {
    const resourceEvents = options.services.resourceEvents ?? new ResourceEventBus();
    const commands =
      options.services.commands ??
      new CommandManager({
        db: options.services.db,
        dataDir: options.services.dataDir,
        events: resourceEvents,
        secretStore: options.services.secretStore,
        idleTtlMinutes: IDLE_TTL_MINUTES,
      });
    const git = options.services.git ?? new GitManager({ db: options.services.db });
    const serviceManager =
      options.services.services ??
      new ServiceManager({ db: options.services.db, events: resourceEvents });
    const deployments =
      options.services.deployments ??
      new DeploymentManager({ db: options.services.db, dataDir: options.services.dataDir });
    const terminals =
      options.services.terminals ??
      new TerminalManager({
        db: options.services.db,
        dataDir: options.services.dataDir,
        events: resourceEvents,
        secretStore: options.services.secretStore,
        idleTtlMinutes: IDLE_TTL_MINUTES,
      });
    const fileWatches = new FileWatchManager({
      db: options.services.db,
      dataDir: options.services.dataDir,
      events: resourceEvents,
      checkMetadata: knownCredentialGuard(options.services.db, options.services.secretStore),
    });
    app.addHook("onClose", async () => {
      await terminals.close();
      await commands.close();
      await fileWatches.close();
      await deployments.close();
    });
    registerAuthRoutes(app, options.services);
    if (options.services.secretStore !== undefined) {
      registerModelRoutes(app, {
        db: options.services.db,
        secretStore: options.services.secretStore,
        catalogFetcher: options.services.catalogFetcher,
        modelProbeResolver: options.services.modelProbeResolver,
      });
      registerWebSearchRoutes(app, {
        db: options.services.db,
        secretStore: options.services.secretStore,
        ...(options.services.webSearchService === undefined
          ? {}
          : { service: options.services.webSearchService }),
      });
    }
    registerApprovalRoutes(app, { db: options.services.db });
    registerInputRequestRoutes(app, { db: options.services.db });
    registerFsRoutes(app);
    registerCommandRoutes(app, options.services, commands);
    registerTerminalRoutes(app, options.services, terminals);
    if (options.services.processes !== undefined) {
      registerProcessRoutes(app, options.services, options.services.processes);
    }
    registerFileRoutes(app, options.services, resourceEvents);
    registerGitRoutes(app, options.services, git);
    registerServiceRoutes(app, options.services, serviceManager);
    if (
      options.services.serviceOps &&
      options.services.deploymentAuthorizations &&
      options.services.serviceActionAuthorizations
    ) {
      registerServiceOpsRoutes(app, {
        db: options.services.db,
        idleTtlMinutes: IDLE_TTL_MINUTES,
        deployments,
        authorizations: options.services.deploymentAuthorizations,
        serviceOps: options.services.serviceOps,
        serviceActions: options.services.serviceActionAuthorizations,
        ...(options.services.turnControls === undefined
          ? {}
          : { turnControls: options.services.turnControls }),
      });
    }
    registerResourceActionRoutes(app, options.services, { git, services: serviceManager });
    registerPreviewRoutes(app, options.services, options.services.previews ?? null);
    registerResourceEventRoutes(app, options.services);
    if (options.services.jobs !== undefined) {
      registerJobRoutes(app, { service: options.services.jobs });
    }
    registerProjectRoutes(app, { db: options.services.db, dataDir: options.services.dataDir });
    if (options.services.memory !== undefined) {
      registerMemoryRoutes(app, { db: options.services.db, memory: options.services.memory });
    }
    registerSessionRoutes(app, {
      db: options.services.db,
      dataDir: options.services.dataDir,
      ...(options.services.turnControls === undefined
        ? {}
        : { turnControls: options.services.turnControls }),
      ...(options.services.attachments === undefined
        ? {}
        : { attachments: options.services.attachments }),
    });
    registerPairingRoutes(app, options.services);
    registerWebAuthnRoutes(app, options.services);
    registerWsRoutes(app, { ...options.services, resourceEvents, fileWatches, terminals });
  }

  if (options.devWeb) {
    const services = options.services;
    if (!services) throw new Error("开发页面需要后端授权服务");
    let lastDevWebAuditAt = 0;
    registerDevWeb(app, {
      ...options.devWeb,
      config: services.config,
      confirmedExternalOrigin: () => getAccessBinding(services.db).externalOrigin,
      resolveSession: (request, origin) =>
        resolveActiveSession(services.db, request.cookies.larness_session ?? "", {
          idleTtlMinutes: IDLE_TTL_MINUTES,
          origin,
        }),
      auditReject: (info) => {
        if (info.handshake) {
          auditAccessDenied(services.db, {
            requestId: info.requestId,
            method: info.method,
            code: info.code,
            reason: info.reason,
          });
          return;
        }
        const now = Date.now();
        // Page/asset polling can produce repeated rejections; keep the first
        // per minute, while handshake rejections stay individually correlated.
        if (now - lastDevWebAuditAt < 60_000) return;
        lastDevWebAuditAt = now;
        appendAudit(services.db, {
          action: "dev-web.rejected",
          decision: "deny",
          details: {
            code: info.code,
            reason: info.reason,
            requestId: info.requestId,
            aggregated: true,
          },
          now,
        });
      },
    });
  }
  if (!options.devWeb && options.webDistDir !== undefined) {
    registerStaticRoutes(app, { webDistDir: options.webDistDir });
  }

  return app;
}
