import type { BrowserSessionRow } from "../db/schema.js";
import type { EntryDecision } from "./access.js";

declare module "fastify" {
  interface FastifyRequest {
    clientSession: BrowserSessionRow | null;
    accessEntry: EntryDecision | null;
  }
}
