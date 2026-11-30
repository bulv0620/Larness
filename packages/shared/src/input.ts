import { z } from "zod";

/**
 * Model-facing input for `ask_user`. The model never supplies an index or an
 * "Other" option: the server assigns indices in order and every client adds the
 * free-text row itself.
 */
export const AskUserOptionSchema = z
  .object({
    label: z.string().trim().min(1).max(60),
    description: z.string().trim().max(200).optional(),
  })
  .strict();

export const AskUserQuestionSchema = z
  .object({
    header: z.string().trim().min(1).max(30),
    question: z.string().trim().min(1).max(500),
    options: z.array(AskUserOptionSchema).min(2).max(5).optional(),
    multiple: z.boolean().optional(),
  })
  .strict();

export const AskUserParamsSchema = z
  .object({
    questions: z.array(AskUserQuestionSchema).min(1).max(4),
  })
  .strict();

export type AskUserOption = z.infer<typeof AskUserOptionSchema>;
export type AskUserQuestion = z.infer<typeof AskUserQuestionSchema>;
export type AskUserParams = z.infer<typeof AskUserParamsSchema>;

/** A question as stored and replayed, with the index the answer refers to. */
export const InputQuestionSchema = AskUserQuestionSchema.extend({
  index: z.number().int().min(0).max(3),
}).strict();

export type InputQuestion = z.infer<typeof InputQuestionSchema>;

export const InputAnswerSchema = z
  .object({
    questionIndex: z.number().int().min(0).max(3),
    selected: z.array(z.string().max(60)).max(5),
    other: z.string().trim().max(2_000).optional(),
  })
  .strict();

export type InputAnswer = z.infer<typeof InputAnswerSchema>;

export const InputAnswersSchema = z.array(InputAnswerSchema).max(4);

export const INPUT_REQUEST_STATUSES = ["pending", "answered", "cancelled", "expired"] as const;

export type InputRequestStatus = (typeof INPUT_REQUEST_STATUSES)[number];

export const INPUT_REQUEST_KINDS = ["question"] as const;

export type InputRequestKind = (typeof INPUT_REQUEST_KINDS)[number];

/** One submitted question, already normalized by the server. */
export interface QuestionSpec extends InputQuestion {}

export const INPUT_MAX_ANSWERS_BYTES = 32 * 1024;
export const INPUT_MAX_QUESTIONS_BYTES = 32 * 1024;
export const DEFAULT_INPUT_TTL_MS = 5 * 60_000;
export const MAX_INPUT_TTL_MS = 15 * 60_000;
export const MAX_ASK_USER_PER_TURN = 3;
/** Answers are user content; the free-text field is bounded before storage. */
export const MAX_INPUT_OTHER_CHARS = 2_000;
