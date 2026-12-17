import { z } from "zod";

export const EXIT_OK = 0;
export const EXIT_FAILURE = 1;
export const EXIT_USAGE = 2;
export const EXIT_NOT_RUNNING = 3;

export type CommandName =
  | "start"
  | "stop"
  | "restart"
  | "tui"
  | "status"
  | "logs"
  | "pm2"
  | "doctor"
  | "unlock"
  | "help"
  | "version";

const pm2Args = z.union([
  z.tuple([z.enum(["list", "logs", "monit"])]),
  z.tuple([
    z.enum(["stop", "restart"]),
    z.union([
      z.literal("all"),
      z
        .string()
        .regex(/^(0|[1-9]\d*)$/)
        .refine((value) => Number.isSafeInteger(Number(value))),
    ]),
  ]),
]);
export type Pm2Args = z.infer<typeof pm2Args>;

export type ParsedCommand = typeof defaults &
  ({ name: Exclude<CommandName, "pm2"> } | { name: "pm2"; args: Pm2Args });

export class UnknownCommandError extends Error {
  constructor(readonly command: string) {
    super(`unknown command: ${command}`);
    this.name = "UnknownCommandError";
  }
}

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

const COMMANDS = new Set<CommandName>([
  "start",
  "stop",
  "restart",
  "tui",
  "status",
  "logs",
  "doctor",
  "unlock",
]);

const defaults = {
  json: false,
  lines: 200,
  daemon: false,
  follow: false,
  force: false,
  allowLive: false,
};
export const MAX_LOG_LINES = 1_000;
export const MIN_LOG_LINES = 1;

function parseLines(value: string): number {
  if (!/^\d+$/.test(value)) {
    throw new UsageError(
      `--lines expects an integer between ${MIN_LOG_LINES} and ${MAX_LOG_LINES}`,
    );
  }

  const lines = Number(value);

  if (lines < MIN_LOG_LINES || lines > MAX_LOG_LINES) {
    throw new UsageError(
      `--lines expects an integer between ${MIN_LOG_LINES} and ${MAX_LOG_LINES}`,
    );
  }

  return lines;
}

export function parseArgs(argv: string[]): ParsedCommand {
  const [first, ...rest] = argv;

  if (first === undefined || first === "help" || first === "--help" || first === "-h") {
    if (rest.length > 0) {
      throw new UsageError(`unexpected arguments after help: ${rest.join(" ")}`);
    }
    return { ...defaults, name: "help" };
  }

  if (first === "--version" || first === "-v") {
    if (rest.length > 0) {
      throw new UsageError("--version does not accept arguments");
    }
    return { ...defaults, name: "version" };
  }

  if (first === "pm2") {
    if (!rest.length || (rest.length === 1 && ["--help", "-h", "help"].includes(rest[0] ?? ""))) {
      return { ...defaults, name: "help" };
    }
    const result = pm2Args.safeParse(rest);
    if (!result.success) throw new UsageError("invalid PM2 arguments; run `larness pm2 --help`");
    return { ...defaults, name: "pm2", args: result.data };
  }

  if (!COMMANDS.has(first as CommandName)) {
    throw new UnknownCommandError(first);
  }

  const command = first as Exclude<CommandName, "help" | "version" | "pm2">;
  const parsed = { ...defaults, name: command };

  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index] ?? "";

    if (command === "status" && arg === "--json") {
      parsed.json = true;
      continue;
    }

    if (command === "unlock" && arg === "--json") {
      parsed.json = true;
      continue;
    }

    if (command === "unlock" && arg === "--force") {
      parsed.force = true;
      continue;
    }

    if (command === "unlock" && arg === "--allow-live") {
      parsed.allowLive = true;
      continue;
    }

    if (command === "logs" && arg === "--daemon") {
      parsed.daemon = true;
      continue;
    }

    if (command === "logs" && (arg === "--follow" || arg === "-f")) {
      parsed.follow = true;
      continue;
    }

    if (command === "logs" && (arg === "--lines" || arg.startsWith("--lines="))) {
      if (arg === "--lines") {
        const value = rest[index + 1];
        if (value === undefined) {
          throw new UsageError("--lines requires a value");
        }
        parsed.lines = parseLines(value);
        index += 1;
      } else {
        parsed.lines = parseLines(arg.slice("--lines=".length));
      }
      continue;
    }

    if (arg.startsWith("-")) {
      throw new UsageError(`unknown option for ${command}: ${arg}`);
    }

    throw new UsageError(`unexpected argument for ${command}: ${arg}`);
  }

  if (parsed.allowLive && !parsed.force) {
    throw new UsageError("--allow-live requires --force");
  }

  return parsed;
}
