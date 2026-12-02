/**
 * Plan-progress reminder and progress echo (127).
 *
 * Long Turns used to touch the plan exactly twice: `pending` at the start and
 * everything `done` at the end. The 079 runtime reminder was removed by 082
 * K-8 with the optional `plan` profile, and 095 only restored the wrap-up
 * nudge — which fires when the model is already stopping. Measured on real
 * Turns, only 9/40 left their last plan update before the last tool call.
 *
 * This module is the deterministic half of the fix: after enough tool calls
 * without a plan update, the runner appends one reminder to the next request,
 * and every accepted `update_plan` echoes the progress back to the model. It
 * is a hint, never a rewrite — the server still refuses to complete a step the
 * model did not report, and a cancelled or failed Turn never gets its steps
 * ticked automatically.
 */

/** Tool calls allowed between plan updates before the model is asked to catch up. */
export const PLAN_STALE_TOOL_CALLS = 6;

/** Bounded so the reminder cannot become the new context problem. */
export const MAX_QUOTED_OPEN_STEPS = 5;

/** The echo is a progress report, not a second copy of the full plan. */
export const MAX_ECHO_TITLE_CHARS = 24;

export interface PlanReminderStep {
  id: string;
  title: string;
  status: string;
}

export interface PlanReminderInput {
  steps: readonly PlanReminderStep[];
  /** Tool calls executed since the last `update_plan`, counted per call. */
  toolCallsSincePlanUpdate: number;
  /** One reminder per plan version keeps a stubborn model from being nagged. */
  alreadyReminded: boolean;
  /** Overrides `PLAN_STALE_TOOL_CALLS`; `<= 0` disables the reminder. */
  threshold?: number;
}

/** `done` and `failed` are settled for this Turn, so they are not worth quoting. */
function isOpen(step: PlanReminderStep): boolean {
  return step.status !== "done" && step.status !== "failed";
}

/**
 * Returns the reminder text to append to the next provider request, or `null`
 * when the plan is fresh, settled, absent or already reminded.
 */
export function stalePlanReminder(input: PlanReminderInput): string | null {
  if (input.alreadyReminded) {
    return null;
  }

  const threshold = input.threshold ?? PLAN_STALE_TOOL_CALLS;

  if (threshold <= 0 || input.toolCallsSincePlanUpdate < threshold) {
    return null;
  }

  const open = input.steps.filter(isOpen);
  const current = open.find((step) => step.status === "running") ?? open[0];

  if (current === undefined) {
    return null;
  }

  const quoted = open
    .slice(0, MAX_QUOTED_OPEN_STEPS)
    .map((step) => `${step.id}: ${step.title} (${step.status})`);
  const omitted = open.length - quoted.length;
  const list = omitted > 0 ? `${quoted.join("; ")}; +${omitted} more` : quoted.join("; ");

  return [
    `The plan has not changed for ${input.toolCallsSincePlanUpdate} tool calls while step ${current.id}: ${current.title} is still ${current.status}.`,
    "Update the plan with update_plan in the same batch as your next tool call: mark a step done only when it is finished and verified, set the step you are working on to running, and re-scope or add steps that appeared while working.",
    "Do not mark steps done just to end the turn.",
    `Unfinished steps: ${list}.`,
  ].join(" ");
}

function shortenTitle(title: string): string {
  return title.length <= MAX_ECHO_TITLE_CHARS ? title : `${title.slice(0, MAX_ECHO_TITLE_CHARS)}…`;
}

/**
 * One-line progress report for the `update_plan` tool result: the model reads
 * it on the next step instead of re-reading its own earlier tool arguments.
 */
export function planProgressLine(plan: {
  title?: string;
  steps: readonly PlanReminderStep[];
}): string {
  const total = plan.steps.length;
  const done = plan.steps.filter((step) => step.status === "done").length;
  const titles = (status: string): string[] =>
    plan.steps.filter((step) => step.status === status).map((step) => shortenTitle(step.title));
  const parts = [`已完成 ${done}/${total}`];
  const running = titles("running");
  const pending = titles("pending");
  const failed = titles("failed");

  if (running.length > 0) {
    parts.push(`进行中 ${running.join("、")}`);
  }

  if (pending.length > 0) {
    parts.push(`待做 ${pending.join("、")}`);
  }

  if (failed.length > 0) {
    parts.push(`失败 ${failed.join("、")}`);
  }

  return parts.join(" · ");
}
