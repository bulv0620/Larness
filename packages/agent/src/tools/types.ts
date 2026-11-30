import type { z } from "zod";

export type ToolRiskLevel = "L0" | "L1" | "L2" | "L3";

export type ApprovalPolicy = "standard" | "strict" | "readonly" | "autonomous";

export type ToolAccessDecision = "allow" | "require_approval" | "deny";

/** Structural form of an encrypted credential row; decryption stays in the server. */
export interface EncryptedSecretRef {
  ciphertext: string;
  nonce: string;
  tag: string;
}

export interface ToolContext {
  projectRoot: string;
  ignore?: string[];
  /**
   * Read scope for the file tools. Absent means "primary root only"; external
   * absolute reads require `allowExternal` plus a `<dataDir>` hard gate.
   */
  readScope?: {
    allowExternal: boolean;
    protectedRoots: string[];
  };
  /** Current session, set by the runner for session-scoped tools. */
  sessionId?: string;
  attachments?: {
    readAttachment: (args: unknown) => Promise<ToolResult>;
    searchAttachment: (args: unknown) => Promise<ToolResult>;
    listAttachments: (args: unknown) => Promise<ToolResult>;
  };
  signal?: AbortSignal;
  updatePlan?: (args: unknown) => Promise<ToolResult>;
  askUser?: (args: unknown) => Promise<ToolResult>;
  runCommand?: (args: unknown) => Promise<ToolResult>;
  startProcess?: (args: unknown) => Promise<ToolResult>;
  listProcesses?: (args: unknown) => Promise<ToolResult>;
  readProcessOutput?: (args: unknown) => Promise<ToolResult>;
  stopProcess?: (args: unknown) => Promise<ToolResult>;
  startService?: (args: unknown) => Promise<ToolResult>;
  readServiceLogs?: (args: unknown) => Promise<ToolResult>;
  stopService?: (args: unknown) => Promise<ToolResult>;
  registerService?: (args: unknown) => Promise<ToolResult>;
  listServices?: (args: unknown) => Promise<ToolResult>;
  resolveServicePreview?: (args: unknown) => Promise<ToolResult>;
  refreshObservations?: () => Promise<ToolResult>;
  webSearch?: (args: unknown) => Promise<ToolResult>;
  fetchUrl?: (args: unknown) => Promise<ToolResult>;
  rememberMemory?: (input: unknown) => Promise<ToolResult>;
  readMemory?: (input: unknown) => Promise<ToolResult>;
  listServiceOps?: () => Promise<ToolResult>;
  readServiceOpsLogs?: (args: unknown) => Promise<ToolResult>;
  controlServiceOps?: (args: unknown) => Promise<ToolResult>;
  /** Per-Turn cached secret rows; callers must not cache plaintext. */
  loadSecrets?: () => EncryptedSecretRef[];
}

export interface ToolResult {
  ok: boolean;
  summary: string;
  data?: unknown;
  errorCode?: string;
  truncated?: boolean;
  /**
   * Model-facing text. When present, it replaces the JSON envelope for the
   * provider request while `data` stays available to the UI and later tools.
   */
  modelText?: string;
}

export interface ToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly riskLevel: ToolRiskLevel;
  readonly schema: z.ZodType;
  readonly classifyRisk?: (args: unknown) => ToolRiskLevel;
  readonly summarize?: (args: unknown) => string;
  /** Normalize known model aliases before schema validation. */
  readonly repairArgs?: (rawArgs: unknown) => unknown;
  /** Offer this tool to the model only in a registered project. */
  readonly requiresProject?: boolean;
  /** Source writes need the shared project lock; read/process tools can opt out. */
  readonly requiresProjectLock?: boolean;
  /**
   * Side-effect-free and safe to start while the provider stream is still open.
   * `update_plan` and `remember` are L0 metadata writes and must stay false.
   */
  readonly prefetchable?: boolean;
  execute(rawArgs: unknown, context: ToolContext): Promise<ToolResult>;
}

export interface ToolDefinitionInput<Schema extends z.ZodType> {
  name: string;
  description: string;
  riskLevel: ToolRiskLevel;
  schema: Schema;
  summarize?: (args: z.infer<Schema>) => string;
  requiresProject?: boolean;
  requiresProjectLock?: boolean;
  prefetchable?: boolean;
  /**
   * Normalize known model aliases (for example a status word or a field alias)
   * before schema validation. The repaired value must still satisfy `schema`;
   * this hook must never relax an authorization or secret check.
   */
  repairArgs?: (rawArgs: unknown) => unknown;
  handler: (args: z.infer<Schema>, context: ToolContext) => Promise<ToolResult>;
}

export function defineTool<Schema extends z.ZodType>(
  input: ToolDefinitionInput<Schema>,
): ToolDefinition {
  return {
    name: input.name,
    description: input.description,
    riskLevel: input.riskLevel,
    schema: input.schema,
    ...(input.repairArgs === undefined ? {} : { repairArgs: input.repairArgs }),
    requiresProject: input.requiresProject ?? false,
    requiresProjectLock: input.requiresProjectLock ?? true,
    prefetchable: input.prefetchable ?? false,
    ...(input.summarize === undefined
      ? {}
      : {
          summarize: (args: unknown) => {
            const repaired = input.repairArgs === undefined ? args : input.repairArgs(args);
            return input.summarize?.(repaired as z.infer<Schema>) ?? "";
          },
        }),
    async execute(rawArgs: unknown, context: ToolContext): Promise<ToolResult> {
      const repairedArgs = input.repairArgs === undefined ? rawArgs : input.repairArgs(rawArgs);
      const parsed = input.schema.safeParse(repairedArgs);

      if (!parsed.success) {
        return {
          ok: false,
          errorCode: "VALIDATION_ERROR",
          summary: "invalid tool arguments",
          data: {
            issues: parsed.error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          },
        };
      }

      return input.handler(parsed.data as z.infer<Schema>, context);
    },
  };
}

export function decideToolAccess(
  policy: ApprovalPolicy,
  riskLevel: ToolRiskLevel,
): ToolAccessDecision {
  if (policy === "autonomous") return "allow";
  if (riskLevel === "L3") return "deny";
  if (riskLevel === "L0") {
    return "allow";
  }

  if (policy === "readonly") {
    return "deny";
  }

  if (policy === "strict") {
    return "require_approval";
  }

  return riskLevel === "L2" ? "require_approval" : "allow";
}

export function truncateToolText(
  text: string,
  maxBytes = 1_048_576,
  maxLines = 2_000,
): { text: string; truncated: boolean } {
  const lines = text.split(/\r?\n/);
  let truncated = false;

  if (lines.length > maxLines) {
    truncated = true;
  }

  const joined = lines.slice(0, maxLines).join("\n");
  const buffer = Buffer.from(joined, "utf8");

  if (buffer.length <= maxBytes) {
    return { text: joined, truncated };
  }

  return {
    text: buffer.subarray(0, maxBytes).toString("utf8"),
    truncated: true,
  };
}
