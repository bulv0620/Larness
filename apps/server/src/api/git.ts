import {
  GitActionSchema,
  GitBranchesQuerySchema,
  GitCommitDiffQuerySchema,
  GitCommitParamsSchema,
  GitDiffQuerySchema,
  GitLogQuerySchema,
  GitRemoteActionRequestSchema,
  IDLE_TTL_MINUTES,
} from "@larness/shared";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { AppServices } from "../app.js";
import { resolveActiveSession, SESSION_COOKIE } from "../auth/sessions.js";
import { appendAudit } from "../db/repositories/audit.js";
import { HttpError } from "../errors.js";
import type { GitManager } from "../modules/git/manager.js";
import { requestEntryOrigin } from "../security/entry.js";
import { mapResourceFailure } from "./failures.js";

const ProjectParams = z.object({ id: z.string().min(1).max(128) }).strict();

export function registerGitRoutes(app: FastifyInstance, deps: AppServices, git: GitManager): void {
  const client = (request: FastifyRequest) => {
    const session = resolveActiveSession(deps.db, request.cookies[SESSION_COOKIE] ?? "", {
      idleTtlMinutes: IDLE_TTL_MINUTES,
      origin: requestEntryOrigin(request),
    });
    if (!session) throw new HttpError("UNAUTHENTICATED", "Client session expired");
    return session.id;
  };
  const projectId = (request: FastifyRequest) => {
    const parsed = ProjectParams.safeParse(request.params);
    if (!parsed.success) throw new HttpError("VALIDATION_ERROR", "Invalid project ID");
    return parsed.data.id;
  };
  async function run(request: FastifyRequest, action: () => unknown | Promise<unknown>) {
    try {
      client(request);
      const result = await action();
      client(request);
      return result;
    } catch (error) {
      const failure = mapResourceFailure(error, "Git operation failed");
      // Validation failures are model/client shape errors, not authorization
      // denials; the security-relevant denials still hit the audit table.
      if (failure.code !== "VALIDATION_ERROR") {
        try {
          appendAudit(deps.db, {
            action: "git.denied",
            decision: "deny",
            clientSessionId: request.clientSession?.id,
            resourceType: "git",
            details: { code: failure.code, requestId: request.id },
          });
        } catch {
          throw new HttpError("INTERNAL", "Git audit unavailable");
        }
      }
      throw failure;
    }
  }
  app.get("/api/projects/:id/git/presence", (request) =>
    run(request, () => git.presence(projectId(request))),
  );
  app.get("/api/projects/:id/git/status", (request) =>
    run(request, () => git.status(projectId(request))),
  );
  app.get("/api/projects/:id/git/diff", (request) =>
    run(request, () => {
      const parsed = GitDiffQuerySchema.safeParse(request.query);
      if (!parsed.success) throw new HttpError("VALIDATION_ERROR", "Invalid Git diff query");
      return git.diff(projectId(request), parsed.data.path, parsed.data.staged === "true");
    }),
  );
  app.get("/api/projects/:id/git/log", (request) =>
    run(request, async () => {
      const parsed = GitLogQuerySchema.safeParse(request.query);
      if (!parsed.success) throw new HttpError("VALIDATION_ERROR", "Invalid Git log query");
      return { items: await git.log(projectId(request), parsed.data.limit, parsed.data.cursor) };
    }),
  );
  app.get("/api/projects/:id/git/commits/:hash", (request) =>
    run(request, () => {
      const parsed = GitCommitParamsSchema.safeParse(request.params);
      if (!parsed.success) throw new HttpError("VALIDATION_ERROR", "Invalid Git commit");
      return git.commit(parsed.data.id, parsed.data.hash);
    }),
  );
  app.get("/api/projects/:id/git/commits/:hash/diff", (request) =>
    run(request, () => {
      const params = GitCommitParamsSchema.safeParse(request.params);
      if (!params.success) throw new HttpError("VALIDATION_ERROR", "Invalid Git commit");
      const query = GitCommitDiffQuerySchema.safeParse(request.query);
      if (!query.success) throw new HttpError("VALIDATION_ERROR", "Invalid Git commit diff query");
      return git.commitDiff(params.data.id, params.data.hash, query.data.path, query.data.origPath);
    }),
  );
  app.get("/api/projects/:id/git/branches", (request) =>
    run(request, async () => {
      const parsed = GitBranchesQuerySchema.safeParse(request.query);
      if (!parsed.success) throw new HttpError("VALIDATION_ERROR", "Invalid Git branch query");
      return {
        items: await git.branches(projectId(request), parsed.data.limit, parsed.data.cursor),
      };
    }),
  );
  app.post("/api/projects/:id/git/actions", async (request, reply) => {
    const result = await run(request, () => {
      const parsed = GitActionSchema.safeParse(request.body);
      if (!parsed.success) throw new HttpError("VALIDATION_ERROR", "Invalid Git action");
      return git.createAction(projectId(request), parsed.data, client(request));
    });
    return reply.code(201).send(result);
  });
  app.post("/api/projects/:id/git/remote-actions", (request) =>
    run(request, () => {
      const parsed = GitRemoteActionRequestSchema.safeParse(request.body);
      if (!parsed.success) throw new HttpError("VALIDATION_ERROR", "Invalid Git remote action");
      const actor = client(request);
      return git.runRemoteAction(projectId(request), parsed.data, actor, () => {
        if (client(request) !== actor) throw new HttpError("FORBIDDEN", "Client session changed");
      });
    }),
  );
}
