import { defineTool, type ToolDefinition } from "@larness/agent";
import { AskUserParamsSchema, type AskUserQuestion } from "@larness/shared";

/**
 * Conservative credential-request detector. This is a safety net, not a full
 * DLP: the UI also tells the user not to paste secrets, and answers never grant
 * permissions.
 */
const SECRET_REQUEST_PATTERN =
  /(?:password|passphrase|secret|api[\s_-]?key|private[\s_-]?key|access[\s_-]?token|refresh[\s_-]?token|credential|密码|口令|密钥|私钥|凭据|令牌)/i;

function questionText(question: AskUserQuestion): string {
  return [
    question.header,
    question.question,
    ...(question.options ?? []).flatMap((option) => [option.label, option.description ?? ""]),
  ].join("\n");
}

export function requestsCredentials(questions: AskUserQuestion[]): boolean {
  return questions.some((question) => SECRET_REQUEST_PATTERN.test(questionText(question)));
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Normalize common model aliases without relaxing validation: unknown fields,
 * non-string questions and out-of-range counts still fail the schema.
 */
export function repairAskUserArgs(raw: unknown): unknown {
  const root = record(raw);
  if (root === null || !Array.isArray(root.questions)) return raw;

  let changed = false;
  const questions = root.questions.map((value) => {
    const question = record(value);
    if (question === null) return value;

    const next: Record<string, unknown> = { ...question };
    let questionChanged = false;

    if (next.multiple === undefined) {
      const alias = next.multi_select ?? next.multiSelect;
      if (typeof alias === "boolean") {
        next.multiple = alias;
        questionChanged = true;
      }
    }
    if (next.multi_select !== undefined || next.multiSelect !== undefined) {
      delete next.multi_select;
      delete next.multiSelect;
      questionChanged = true;
    }

    if (next.options === undefined && Array.isArray(next.choices)) {
      next.options = next.choices.map((choice) =>
        typeof choice === "string" ? { label: choice } : choice,
      );
      questionChanged = true;
    }
    if (next.choices !== undefined) {
      delete next.choices;
      questionChanged = true;
    }

    if (Array.isArray(next.options) && next.options.length === 0) {
      delete next.options;
      questionChanged = true;
    }

    if (
      (typeof next.header !== "string" || next.header.trim().length === 0) &&
      typeof next.question === "string"
    ) {
      next.header = next.question.trim().slice(0, 30);
      questionChanged = true;
    }

    if (questionChanged) changed = true;
    return questionChanged ? next : value;
  });

  return changed ? { ...root, questions } : raw;
}

export function createAskUserTool(): ToolDefinition {
  return defineTool({
    name: "ask_user",
    description:
      'Ask the user for a decision you cannot resolve from the repository, docs or tool results. Use it only when the answer materially changes what you build: product direction, naming, scope, or an environment fact you cannot read. Do not use it to request permission, confirm routine work, or ask the user to run a command you can run yourself. Prefer one call with up to 4 questions and merge related decisions. Give 2-5 short options (1-5 words), each with a one-line description of its trade-off; put the recommended option first and end its label with "(Recommended)". Never add an "Other" option: the client adds free text automatically. Set multiple:true only when several choices can apply. Write questions in the user\'s current language. If the user skips or the question expires, state your assumption and continue, or ask again in your final reply. Never request passwords, API keys, tokens or other credentials.',
    riskLevel: "L0",
    requiresProjectLock: false,
    prefetchable: false,
    schema: AskUserParamsSchema,
    repairArgs: repairAskUserArgs,
    summarize: (args) => {
      const questions = (args as { questions?: unknown }).questions;
      return `询问用户（${Array.isArray(questions) ? questions.length : 0} 个问题）`;
    },
    handler: async (args, context) => {
      if (!context.askUser) {
        return { ok: false, errorCode: "FORBIDDEN", summary: "User input context unavailable" };
      }

      if (requestsCredentials(args.questions)) {
        return {
          ok: false,
          errorCode: "FORBIDDEN",
          summary: "ask_user cannot request credentials",
        };
      }

      for (const [index, question] of args.questions.entries()) {
        const labels = (question.options ?? []).map((option) => option.label);

        if (new Set(labels).size !== labels.length) {
          return {
            ok: false,
            errorCode: "VALIDATION_ERROR",
            summary: "invalid ask_user arguments: duplicate option label",
            data: {
              issues: [{ path: `questions.${index}.options`, message: "labels must be unique" }],
            },
          };
        }
      }

      return context.askUser(args);
    },
  });
}
