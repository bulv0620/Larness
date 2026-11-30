import type { QuestionItem, TimelineItem } from "@larness/shared";

export function pendingInputRequests(items: TimelineItem[]): QuestionItem[] {
  const ended = new Set(
    items
      .filter(
        (item) => item.kind === "message" && item.role === "user" && item.turnOutcome !== undefined,
      )
      .map((item) => item.turnId),
  );
  return items.filter(
    (item): item is QuestionItem =>
      item.kind === "question" &&
      item.status === "pending" &&
      (item.turnId === undefined || !ended.has(item.turnId)),
  );
}
