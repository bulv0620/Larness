import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createCompatibleProvider,
  createDeepSeekProvider,
  createFileToolRegistry,
  createGlmProvider,
  ProviderError,
} from "@larness/agent";
import { type AppConfig, IDLE_TTL_MINUTES, type WebAuthnRuntime } from "@larness/shared";
import type { FastifyInstance } from "fastify";
import type { DestinationStream, Logger } from "pino";
import { createApp } from "../app.js";
import { loadOrCreateCsrfKey } from "../auth/csrf.js";
import { backupDatabase } from "../db/backup.js";
import { type CleanupScheduler, startCleanupScheduler } from "../db/cleanup.js";
import { type Database, type OpenedDatabase, openDatabase } from "../db/client.js";
import {
  appliedMigrationCount,
  expectedMigrationCount,
  findServerRoot,
  runMigrations,
} from "../db/migrate.js";
import { assertSchemaCompatible, backupBeforeMigrations } from "../db/preUpgradeBackup.js";
import { appendAudit } from "../db/repositories/audit.js";
import { ensureInstanceId } from "../db/repositories/meta.js";
import { MODEL_PROVIDER_IDS, type ModelProviderId } from "../db/schema.js";
import { type DevWebTarget, DevWebTargetSchema } from "../dev-web/control.js";
import { managedWebFiles } from "../dev-web/managed.js";
import { recoverInitialization } from "../init/recovery.js";
import { createIpcHandler } from "../ipc/handlers.js";
import { type IpcServer, startIpcServer } from "../ipc/server.js";
import { createAskUserTool } from "../modules/agent/askUserTool.js";
import { createCommandTool, createShellTool } from "../modules/agent/commandTool.js";
import { appendAgentEvent, toServerEvent } from "../modules/agent/events.js";
import { expirePendingInputRequests } from "../modules/agent/inputService.js";
import { createMemoryTools } from "../modules/agent/memoryTool.js";
import { createObservationTool } from "../modules/agent/observationTool.js";
import { createPlanTool } from "../modules/agent/planTool.js";
import { createProcessTools } from "../modules/agent/processTool.js";
import { TurnQueue } from "../modules/agent/queue.js";
import { continueBudgetedTurn } from "../modules/agent/recovery/continue.js";
import { repairInterruptedTurns } from "../modules/agent/repair.js";
import { createServiceOpsTools } from "../modules/agent/serviceOpsTool.js";
import { summarizeSessionTitle } from "../modules/agent/titleSummarizer.js";
import { type ProviderResolver, TurnRunner } from "../modules/agent/turnRunner.js";
import { createWebTools } from "../modules/agent/webTool.js";
import { failPendingAttachments } from "../modules/attachments/repository.js";
import { AttachmentService } from "../modules/attachments/service.js";
import { AttachmentStorage } from "../modules/attachments/storage.js";
import { createAttachmentTools } from "../modules/attachments/tools.js";
import { CommandManager } from "../modules/commands/manager.js";
import { reconcileFileActions } from "../modules/files/actions.js";
import { reconcileFileOperations } from "../modules/files/service.js";
import { GitManager } from "../modules/git/manager.js";
import { AgentJobExecutor } from "../modules/jobs/agentRunner.js";
import { JobRuntime } from "../modules/jobs/runtime.js";
import { JobService } from "../modules/jobs/service.js";
import {
  retainedCount,
  type SettlementReport,
  settleWriteBarriers,
} from "../modules/locks/settlement.js";
import { MemoryService } from "../modules/memory/service.js";
import { type DeepSeekCatalogFetcher, resolveCatalogProvider } from "../modules/models/catalog.js";
import { assertSafeEndpoint } from "../modules/models/endpoint.js";
import { presetForCredential } from "../modules/models/presets.js";
import type { ModelProbeResolver } from "../modules/models/probe.js";
import { ensureDefaultModelProfiles, listEncryptedSecrets } from "../modules/models/repository.js";
import { ModelError, resolveModel } from "../modules/models/service.js";
import { PreviewRegistry } from "../modules/previews/registry.js";
import { ProcessManager } from "../modules/processes/manager.js";
import { ResourceEventBus } from "../modules/resources/events.js";
import { markOperationsInterrupted } from "../modules/resources/recovery.js";
import { DeploymentAuthorizationService } from "../modules/service-ops/authorization.js";
import { pm2CommandContext, pm2CommandEnvironment } from "../modules/service-ops/commandContext.js";
import { DeploymentManager } from "../modules/service-ops/deployments.js";
import {
  ensureGlobalPm2,
  inspectGlobalPm2,
  Pm2Adapter,
  type Pm2Global,
} from "../modules/service-ops/pm2.js";
import { ServiceActionAuthorizationService } from "../modules/service-ops/serviceActions.js";
import { ServiceOpsRuntime } from "../modules/service-ops/serviceOps.js";
import { ServiceManager } from "../modules/services/manager.js";
import { getSessionById } from "../modules/sessions/repository.js";
import { TerminalManager } from "../modules/terminals/manager.js";
import { createWebSearchRuntime, type WebSearchRuntime } from "../modules/web-search/runtime.js";
import type { WebSearchService } from "../modules/web-search/service.js";
import { ensureDataDirs, resolveDataDir } from "../platform/paths.js";
import type { RateLimiter } from "../security/rate-limit.js";
import { SecretStore } from "../security/secretStore.js";
import { SERVER_VERSION } from "../version.js";
import { publishAgentEvent, publishMemoryChanged } from "../ws/publisher.js";
import { type LoadedConfig, loadConfig } from "./config.js";
import { acquireInstanceLock, type InstanceLock, releaseInstanceLock } from "./lock.js";
import { pruneExpiredLogs, startLogRetention } from "./log-retention.js";
import { createLogger, flushLogger } from "./logger.js";
import { createShutdown, type Shutdown } from "./shutdown.js";

export interface StartServerOptions {
  env?: NodeJS.ProcessEnv;
  devWeb?: DevWebTarget;
  logDestination?: DestinationStream;
  shutdownTimeoutMs?: number;
  onShutdownTimeout?: () => void;
  version?: string;
  turnRunner?: boolean;
  /** E2E fixtures can disable the extra title-summary model call. */
  titleSummarizer?: boolean;
  providerResolver?: ProviderResolver;
  catalogFetcher?: DeepSeekCatalogFetcher;
  webSearchService?: WebSearchService;
  webSearchRuntime?: WebSearchRuntime;
  pm2Global?: Pm2Global;
  pm2?: Pm2Adapter | null;
  /** E2E fixtures can raise pairing limits without changing production rules. */
  rateLimiter?: RateLimiter;
}

export interface RunningServer {
  app: FastifyInstance;
  config: AppConfig;
  webAuthn: WebAuthnRuntime;
  dataDir: string;
  db: Database;
  sqlite: OpenedDatabase["sqlite"];
  dbPath: string;
  schemaVersion: number;
  ipc: IpcServer;
  lock: InstanceLock;
  logger: Logger;
  shutdown: Shutdown;
  turnQueue: TurnQueue | null;
  jobRuntime: JobRuntime;
  commands: CommandManager;
  git: GitManager;
  terminals: TerminalManager;
  processes: ProcessManager;
  services: ServiceManager;
  deployments: DeploymentManager;
  deploymentAuthorizations: DeploymentAuthorizationService;
  serviceActionAuthorizations: ServiceActionAuthorizationService;
  serviceOps: ServiceOpsRuntime;
  pm2Global: Pm2Global;
  previews: PreviewRegistry | null;
  resourceEvents: ResourceEventBus;
  settlement: SettlementReport;
}

export function createDefaultProviderResolver(
  db: Database,
  secretStore: SecretStore,
): ModelProbeResolver {
  return async (session, turn) => {
    if (turn.model !== null && turn.model.length > 0) {
      try {
        let snapshot: Parameters<typeof resolveCatalogProvider>[1]["snapshot"];
        if (turn.connectionRevision != null) {
          const { provider, connectionSecretRef, connectionEndpoint, contextWindow } = turn;
          if (
            !MODEL_PROVIDER_IDS.some((id) => id === provider) ||
            connectionSecretRef === null ||
            contextWindow === null
          ) {
            throw new ModelError("MODEL_UNSUPPORTED", "connection snapshot is incomplete");
          }
          snapshot = {
            provider: provider as ModelProviderId,
            endpoint: connectionEndpoint,
            secretRef: connectionSecretRef,
            contextWindow,
          };
        }
        const resolved = resolveCatalogProvider(
          { db, secretStore },
          {
            model: turn.model,
            thinking: turn.thinking,
            credentialProfileId: turn.credentialProfileId,
            snapshot,
          },
        );

        if (resolved.provider === "openai-compatible") {
          if (resolved.endpoint === undefined) {
            throw new ModelError("MODEL_UNSUPPORTED", "compatible endpoint is missing");
          }

          try {
            await assertSafeEndpoint(resolved.endpoint);
          } catch {
            throw new ModelError("MODEL_UNSUPPORTED", "compatible endpoint is not allowed");
          }
        }

        if (!presetForCredential(resolved.provider, resolved.endpoint ?? null)) {
          throw new ModelError("MODEL_UNSUPPORTED", "unsupported model connection");
        }
        const adapter =
          resolved.provider === "deepseek"
            ? createDeepSeekProvider()
            : resolved.provider === "glm"
              ? createGlmProvider()
              : createCompatibleProvider({
                  id: resolved.provider,
                  name:
                    resolved.provider === "openai-compatible" ? "compatible" : resolved.provider,
                  baseURL: resolved.endpoint ?? "",
                  ...(resolved.provider === "kimi"
                    ? { headers: { "user-agent": `Larness/${SERVER_VERSION}` } }
                    : {}),
                  ...(resolved.provider === "opencode-go"
                    ? {
                        headers: {
                          "user-agent": `Larness/${SERVER_VERSION}`,
                          "x-opencode-session": `ses_${createHash("sha256")
                            .update(JSON.stringify([session.id, turn.credentialProfileId]))
                            .digest("hex")}`,
                        },
                      }
                    : {}),
                });

        return {
          adapter,
          model: resolved.model,
          apiKey: resolved.apiKey,
          ...(resolved.endpoint === undefined ? {} : { endpoint: resolved.endpoint }),
          contextWindow: resolved.contextWindow,
          maxInputTokens: turn.maxInputTokens ?? undefined,
          maxOutputTokens: turn.maxOutputTokens ?? undefined,
          thinking: resolved.thinking,
        };
      } catch (error) {
        if (error instanceof ModelError) {
          throw new ProviderError(
            error.code === "MODEL_UNSUPPORTED" ? "PROVIDER_UNKNOWN" : "PROVIDER_AUTH_FAILED",
            error.message,
          );
        }

        throw error;
      }
    }

    let resolved: ReturnType<typeof resolveModel>;

    try {
      resolved = resolveModel({ db, secretStore }, turn.modelProfileId ?? session.modelProfileId);
    } catch (error) {
      if (error instanceof ModelError) {
        throw new ProviderError("PROVIDER_AUTH_FAILED", error.message);
      }

      throw error;
    }

    if (resolved === null) {
      throw new ProviderError("PROVIDER_AUTH_FAILED", "model profile not found");
    }

    const profile = resolved.profile;

    if (profile.provider !== "deepseek") {
      throw new ProviderError("PROVIDER_UNKNOWN", "unsupported model provider");
    }

    return {
      adapter: createDeepSeekProvider(),
      model: profile.model,
      ...(resolved.apiKey === null ? {} : { apiKey: resolved.apiKey }),
      ...(profile.endpoint === null ? {} : { endpoint: profile.endpoint }),
    };
  };
}

export async function startServer(options: StartServerOptions = {}): Promise<RunningServer> {
  const env = options.env ?? process.env;
  const version = options.version ?? SERVER_VERSION;
  const dataDir = resolveDataDir(env);

  await ensureDataDirs(dataDir);

  const serverRoot = findServerRoot(fileURLToPath(new URL(".", import.meta.url)));
  const serveWeb = env.LARNESS_SERVE_WEB !== "0";
  const webDistCandidate = env.LARNESS_WEB_DIST ?? path.resolve(serverRoot, "../../apps/web/dist");
  const webDistDir =
    serveWeb && existsSync(path.join(webDistCandidate, "index.html"))
      ? webDistCandidate
      : undefined;

  let lock: InstanceLock | null = null;
  let database: OpenedDatabase | null = null;
  let logger: Logger | null = null;
  let logRetention: ReturnType<typeof startLogRetention> | null = null;
  let cleanup: CleanupScheduler | null = null;
  let ipc: IpcServer | null = null;
  let app: FastifyInstance | null = null;
  let turnQueue: TurnQueue | null = null;
  let jobRuntime: JobRuntime | null = null;
  let commandManager: CommandManager | null = null;
  let terminalManager: TerminalManager | null = null;
  let processManager: ProcessManager | null = null;
  let deploymentManager: DeploymentManager | null = null;
  let previews: PreviewRegistry | null = null;
  let requestShutdown: ((reason: string) => void) | null = null;
  let preUpgradeBackupPath: string | null = null;

  try {
    const lifecycleMode =
      env.LARNESS_LIFECYCLE_MODE === "background"
        ? "background"
        : env.LARNESS_LIFECYCLE_MODE === "foreground"
          ? "foreground"
          : undefined;
    lock = await acquireInstanceLock(dataDir, {
      version,
      ...(lifecycleMode === undefined ? {} : { mode: lifecycleMode }),
      ...(env.LARNESS_RUNTIME_DEV === "1" ? { dev: true } : {}),
    });

    const dbPath = path.join(dataDir, "larness.db");
    const opened = openDatabase(dbPath);
    database = opened;
    const applied = appliedMigrationCount(opened.sqlite);
    const expected = expectedMigrationCount();
    assertSchemaCompatible(applied, expected);
    if (applied > 0 && expected > applied) {
      preUpgradeBackupPath = backupBeforeMigrations(opened.sqlite, dataDir, {
        from: applied,
        to: expected,
      });
    }
    runMigrations(opened.db);
    recoverInitialization(opened.db, dataDir);
    const loaded: LoadedConfig = await loadConfig({ dataDir, env });
    let retentionError: unknown;
    try {
      await pruneExpiredLogs(dataDir, loaded.config.logging.retentionDays);
    } catch (error) {
      retentionError = error;
    }
    const activeLogger = createLogger({
      dataDir,
      level: loaded.config.logging.level,
      retentionDays: loaded.config.logging.retentionDays,
      stderr: env.LARNESS_LOG_STDERR !== "0",
      destination: options.logDestination,
    });
    logger = activeLogger;
    if (preUpgradeBackupPath !== null) {
      activeLogger.info(
        { backup: preUpgradeBackupPath, from: applied, to: expected },
        "created pre-upgrade database backup",
      );
    }
    if (retentionError !== undefined)
      activeLogger.warn({ err: retentionError }, "log retention failed");
    const retention = startLogRetention(
      dataDir,
      loaded.config.logging.retentionDays,
      activeLogger,
      { initialRun: false },
    );
    logRetention = retention;

    const schemaVersion = appliedMigrationCount(opened.sqlite);
    ensureInstanceId(opened.db);

    const expiredInputs = expirePendingInputRequests({ db: opened.db });
    if (expiredInputs > 0) {
      activeLogger.warn({ expiredInputs }, "expired pending user input requests");
    }

    const repairedTurns = repairInterruptedTurns({ db: opened.db });

    if (repairedTurns > 0) {
      activeLogger.warn({ repairedTurns }, "marked interrupted turns");
    }

    const secretStore = await SecretStore.open(dataDir, listEncryptedSecrets(opened.db));
    await reconcileFileOperations({ db: opened.db, dataDir });
    await reconcileFileActions({ db: opened.db, dataDir });
    const resourceEvents = new ResourceEventBus();
    let pm2Global: Pm2Global = { status: "missing" };
    const commands = new CommandManager({
      db: opened.db,
      dataDir,
      events: resourceEvents,
      secretStore,
      idleTtlMinutes: IDLE_TTL_MINUTES,
      environment: () => pm2CommandEnvironment(pm2Global, dataDir),
    });
    commandManager = commands;
    await commands.recover();
    const git = new GitManager({ db: opened.db });
    const services = new ServiceManager({ db: opened.db, events: resourceEvents });
    services.start();
    const publishLifecycleEvent = (event: {
      type: string;
      sessionId: string;
      turnId: string;
      payload: Record<string, unknown>;
    }) => {
      const session = getSessionById(opened.db, event.sessionId);
      if (session === null) return;
      const row = appendAgentEvent(opened.db, {
        sessionId: event.sessionId,
        turnId: event.turnId,
        type: event.type,
        payload: event.payload,
        now: Date.now(),
      });
      publishAgentEvent(toServerEvent(row, session));
    };
    const processes = new ProcessManager({
      db: opened.db,
      dataDir,
      secretStore,
      idleTtlMinutes: IDLE_TTL_MINUTES,
      onEvent: publishLifecycleEvent,
    });
    processManager = processes;

    if (loaded.config.preview.enabled) {
      try {
        previews = new PreviewRegistry({
          db: opened.db,
          services,
          processes,
          events: resourceEvents,
          idleTtlMinutes: IDLE_TTL_MINUTES,
          port: loaded.config.preview.port,
        });
        await previews.start();
      } catch (error) {
        activeLogger.warn({ err: error }, "preview gateway unavailable");
        previews = null;
      }
    }
    const terminals = new TerminalManager({
      db: opened.db,
      dataDir,
      events: resourceEvents,
      secretStore,
      idleTtlMinutes: IDLE_TTL_MINUTES,
    });
    terminalManager = terminals;
    await terminals.recover();
    services.recover();
    const deploymentSecrets = () =>
      listEncryptedSecrets(opened.db)
        .map((secret) => secretStore.decrypt(secret))
        .filter((value) => value.length > 0);
    const deployments = new DeploymentManager({
      db: opened.db,
      dataDir,
      secrets: deploymentSecrets,
    });
    deploymentManager = deployments;
    deployments.recover();
    const deploymentAuthorizations = new DeploymentAuthorizationService({
      db: opened.db,
      deployments,
    });
    deploymentAuthorizations.recoverExpired();
    const serviceActionAuthorizations = new ServiceActionAuthorizationService({
      db: opened.db,
    });
    serviceActionAuthorizations.recoverExpired();
    // Settle write barriers after resource recovery has recorded any process
    // outcome it could not prove, and before the server accepts work.
    const settlement = await settleWriteBarriers({
      db: opened.db,
      mode: "startup",
      logger: activeLogger,
    });
    if (settlement.finalizedOperations > 0 || settlement.releasedLocks > 0) {
      activeLogger.warn(
        {
          finalizedOperations: settlement.finalizedOperations,
          releasedLocks: settlement.releasedLocks,
          retainedBarriers: retainedCount(settlement.retained),
        },
        "startup write barrier settlement",
      );
    }
    if (options.pm2Global !== undefined) {
      pm2Global = options.pm2Global;
    } else if (env.LARNESS_PM2_AUTO_INSTALL === "1") {
      pm2Global = await ensureGlobalPm2({
        prefix: env.LARNESS_PM2_PREFIX,
        ...(env.LARNESS_PM2_REGISTRY === undefined ? {} : { registry: env.LARNESS_PM2_REGISTRY }),
      });
      activeLogger.info({ status: pm2Global.status }, "PM2 global initialization");
    } else {
      pm2Global =
        env.LARNESS_PM2_INSPECT === "1"
          ? await inspectGlobalPm2({ prefix: env.LARNESS_PM2_PREFIX })
          : { status: "missing" };
    }
    const pm2 =
      options.pm2 === undefined
        ? pm2Global.status === "ready"
          ? new Pm2Adapter(pm2Global, dataDir)
          : null
        : options.pm2;
    const serviceOps = new ServiceOpsRuntime({
      db: opened.db,
      dataDir,
      deployments,
      authorizations: deploymentAuthorizations,
      pm2,
      events: resourceEvents,
      secrets: deploymentSecrets,
    });
    ensureDefaultModelProfiles(opened.db);

    const cleanupScheduler = startCleanupScheduler(opened.db, {
      logger: activeLogger,
      retention: {
        config: loaded.config.cleanup,
        backup: () => backupDatabase(opened.sqlite, path.join(dataDir, "backups"), Date.now()),
      },
    });
    cleanup = cleanupScheduler;

    const csrfKey = await loadOrCreateCsrfKey(dataDir);

    const ipcServer = await startIpcServer({
      dataDir,
      version,
      logger: activeLogger,
      handler: createIpcHandler({
        db: opened.db,
        dataDir,
        config: loaded.config,
        webAuthn: loaded.webAuthn,
        csrfKey,
        env,
        requestShutdown: (reason) => requestShutdown?.(reason),
      }),
    });
    ipc = ipcServer;

    const memory = new MemoryService({
      db: opened.db,
      enabled: () => loaded.config.agent.memory.enabled,
      publish: publishMemoryChanged,
    });

    const attachmentStorage = new AttachmentStorage(dataDir);
    failPendingAttachments(opened.db);
    const attachments = new AttachmentService({
      db: opened.db,
      storage: attachmentStorage,
      enabled: loaded.config.attachments.enabled,
      limits: {
        maxBytes: loaded.config.attachments.maxFileBytes,
        maxFilesPerSession: loaded.config.attachments.maxFilesPerSession,
        maxExtractedChars: loaded.config.attachments.maxExtractedChars,
        maxPdfPages: loaded.config.attachments.maxPdfPages,
        timeoutMs: loaded.config.attachments.extractionTimeoutMs,
        inlineTokensPerFile: loaded.config.attachments.inlineTokensPerFile,
        inlineContextRatio: loaded.config.attachments.inlineContextRatio,
      },
      ocrMode: loaded.config.attachments.ocr.mode,
      ...(loaded.config.attachments.ocr.visionConnectionId === null
        ? { vision: { connectionId: null, transcriber: null } }
        : {}),
      publishStatus: (session, dto, status) => {
        try {
          const row = appendAgentEvent(opened.db, {
            sessionId: session.id,
            type: "attachment.status",
            payload: {
              attachmentId: dto.id,
              sessionId: session.id,
              status,
              kind: dto.kind,
              method: dto.method,
              pageCount: dto.pageCount,
              tokenCount: dto.tokenCount,
              warningCount: dto.warnings.length,
              errorCode: dto.errorCode,
            },
            now: Date.now(),
          });
          publishAgentEvent(toServerEvent(row, session));
        } catch {
          // Status publication must not fail a stored attachment.
        }
      },
    });

    void attachments.cleanupOrphans();
    const webSearchRuntime =
      options.webSearchRuntime ??
      createWebSearchRuntime({
        db: opened.db,
        secretStore,
        ...(options.webSearchService === undefined ? {} : { service: options.webSearchService }),
      });

    if (options.turnRunner !== false) {
      const registry = createFileToolRegistry();
      registry.register(createPlanTool({ db: opened.db, secretStore }));
      registry.register(createAskUserTool());
      registry.register(createCommandTool({ secretStore }));
      registry.register(createShellTool({ secretStore }));
      for (const tool of createProcessTools({ secretStore })) registry.register(tool);
      for (const tool of createServiceOpsTools()) registry.register(tool);
      for (const tool of createMemoryTools()) registry.register(tool);
      for (const tool of createAttachmentTools()) registry.register(tool);
      for (const tool of createWebTools({ secretStore })) registry.register(tool);
      registry.register(createObservationTool());
      const runner = new TurnRunner({
        dataDir,
        db: opened.db,
        registry,
        memory,
        attachments,
        attachmentInlineTokens: loaded.config.attachments.inlineTokensPerFile,
        attachmentContextRatio: loaded.config.attachments.inlineContextRatio,
        commands,
        git,
        processes,
        serviceOps,
        webSearch: webSearchRuntime,
        secretStore,
        pm2Context: (projectId) =>
          pm2CommandContext(opened.db, dataDir, pm2Global, serviceOps, projectId),
        resolveProvider:
          options.providerResolver ?? createDefaultProviderResolver(opened.db, secretStore),
        publish: publishAgentEvent,
        logger: activeLogger,
        // E2E fixtures can disable the extra title-summary model call.
        ...(options.titleSummarizer === false
          ? {}
          : {
              titleSummarizer: ({ session, turn, resolved }) =>
                summarizeSessionTitle({
                  db: opened.db,
                  logger: activeLogger,
                  sessionId: session.id,
                  turnId: turn.id,
                  provider: {
                    adapter: resolved.adapter,
                    model: resolved.model,
                    ...(resolved.apiKey === undefined ? {} : { apiKey: resolved.apiKey }),
                    ...(resolved.endpoint === undefined ? {} : { endpoint: resolved.endpoint }),
                  },
                }).then(() => undefined),
            }),
      });
      turnQueue = new TurnQueue({
        runner,
        onError: (error, turnId) => {
          activeLogger.error({ err: error, turnId }, "turn runner failed");
        },
        onSettled: (turnId, _sessionId, result) => {
          if (result.status !== "COMPLETED") {
            return;
          }

          // A normal context rollover (ADR-071) is continued just like an
          // explicitly enabled spend/context budget stop. Wall-clock and step
          // stops are emergency guards, not "the work needs another slice".
          const rollover = result.terminalReason === "continued";
          const budgetContinuation =
            result.terminalReason === "budget" &&
            (result.budgetCause === "tokens" || result.budgetCause === "context");

          if (!rollover && !budgetContinuation) {
            return;
          }

          try {
            const next = continueBudgetedTurn(
              { db: opened.db, now: () => Date.now() },
              {
                turnId,
                ...(result.budgetCause === undefined ? {} : { budgetCause: result.budgetCause }),
              },
            );

            if (next === null) {
              return;
            }

            activeLogger.info(
              { turnId: next.turnId, fromTurnId: next.fromTurnId, depth: next.depth },
              rollover ? "turn continued after context rollover" : "turn continued automatically",
            );
            turnQueue?.enqueue(next.turnId, next.sessionId);
          } catch (error) {
            activeLogger.warn({ err: error, turnId }, "automatic continuation failed");
          }
        },
      });
    }

    const agentExecutor = new AgentJobExecutor({
      db: opened.db,
      dataDir,
      ...(turnQueue === null
        ? {}
        : {
            enqueue: (turnId: string, sessionId: string) => turnQueue?.enqueue(turnId, sessionId),
            cancelTurnRunner: (turnId: string) => turnQueue?.cancel(turnId) ?? false,
          }),
    });
    jobRuntime = new JobRuntime({
      db: opened.db,
      dataDir,
      logger: activeLogger,
      enabled: env.LARNESS_SCHEDULER_ENABLED !== "0",
      maxConcurrent: Number.parseInt(env.LARNESS_SCHEDULER_MAX_CONCURRENT ?? "2", 10) || 2,
      agentRunner: (job, run, signal, timeoutMs) => agentExecutor.run(job, run, signal, timeoutMs),
    });
    const jobs = new JobService({ db: opened.db, dataDir, control: jobRuntime });

    app = createApp({
      logger: activeLogger,
      ...(options.rateLimiter === undefined ? {} : { rateLimiter: options.rateLimiter }),
      services: {
        db: opened.db,
        dataDir,
        config: loaded.config,
        webAuthn: loaded.webAuthn,
        csrfKey,
        secretStore,
        modelProbeResolver: createDefaultProviderResolver(opened.db, secretStore),
        ...(options.catalogFetcher === undefined ? {} : { catalogFetcher: options.catalogFetcher }),
        webSearchService: webSearchRuntime.service,
        commands,
        resourceEvents,
        terminals,
        processes,
        git,
        deployments,
        deploymentAuthorizations,
        serviceActionAuthorizations,
        serviceOps,
        jobs,
        memory,
        attachments,
        previews,
        ...(turnQueue === null
          ? {}
          : {
              turnControls: {
                enqueue: (turnId: string, sessionId: string) =>
                  turnQueue?.enqueue(turnId, sessionId),
                cancel: (turnId: string) => turnQueue?.cancel(turnId) ?? false,
              },
            }),
      },
      webDistDir,
      ...(options.devWeb
        ? {
            devWeb: {
              target: DevWebTargetSchema.parse(options.devWeb),
              ...managedWebFiles(serverRoot, options.devWeb),
            },
          }
        : {}),
    });

    await app.listen({
      host: loaded.config.server.host,
      port: loaded.config.server.port,
    });
    jobRuntime.start();

    activeLogger.info(
      {
        version,
        dataDir,
        dbPath,
        schemaVersion,
        ipcPath: ipcServer.address.path,
        ipcKind: ipcServer.address.kind,
        host: loaded.config.server.host,
        port: loaded.config.server.port,
        origin: loaded.webAuthn.origin,
        rpId: loaded.webAuthn.rpId,
        passkeyEnabled: loaded.webAuthn.enabled,
        webDist: webDistDir !== undefined,
      },
      "server listening",
    );

    if (serviceOps.available()) {
      void serviceOps
        .reconcile()
        .then((changed) => {
          if (changed > 0) activeLogger.info({ changed }, "reconciled formal services");
        })
        .catch((error: unknown) => {
          activeLogger.warn({ err: error }, "formal service reconciliation failed");
        });
    }

    const shutdown = createShutdown({
      app,
      lock,
      logger: activeLogger,
      timeoutMs: options.shutdownTimeoutMs,
      onTimeout: options.onShutdownTimeout,
      onClose: async (reason) => {
        try {
          appendAudit(opened.db, {
            action: "server.shutdown",
            decision: "info",
            details: { reason },
            now: Date.now(),
          });
        } catch {
          // Shutdown must proceed even if the audit write fails.
        }

        await ipcServer.close();
        await jobRuntime?.stop();
        await turnQueue?.stop();
        services.stop();
        await processManager?.close();
        await previews?.stop();
        await deployments.close();
        cleanupScheduler.stop();
        await retention.stop();
        // Finalize interrupted operations and preserve those that still
        // require file or process reconciliation.
        try {
          const interruptedOperations = markOperationsInterrupted({ db: opened.db });
          if (interruptedOperations > 0)
            activeLogger.warn(
              { interruptedOperations },
              "marked in-flight operations interrupted during shutdown",
            );
        } catch {
          // Shutdown must proceed even if the drain fails.
        }
        opened.close();
      },
    });

    requestShutdown = (reason) => {
      void shutdown(reason);
    };

    return {
      app,
      config: loaded.config,
      webAuthn: loaded.webAuthn,
      dataDir,
      db: opened.db,
      sqlite: opened.sqlite,
      dbPath,
      schemaVersion,
      ipc: ipcServer,
      lock,
      logger: activeLogger,
      shutdown,
      turnQueue,
      jobRuntime,
      commands,
      terminals,
      processes,
      git,
      services,
      deployments,
      deploymentAuthorizations,
      serviceActionAuthorizations,
      serviceOps,
      pm2Global,
      previews,
      resourceEvents,
      settlement,
    };
  } catch (error) {
    logger?.error({ err: error }, "server failed to start");

    if (ipc !== null) {
      await ipc.close().catch(() => undefined);
    }

    cleanup?.stop();
    await logRetention?.stop();

    await processManager?.close();
    await terminalManager?.close();
    await commandManager?.close();
    await deploymentManager?.close();
    await previews?.stop().catch(() => undefined);
    if (app !== null) {
      await app.close().catch(() => undefined);
    }
    if (database !== null) {
      database.close();
    }
    if (lock !== null) {
      await releaseInstanceLock(lock).catch(() => undefined);
    }

    if (logger !== null) await flushLogger(logger);
    throw error;
  }
}
