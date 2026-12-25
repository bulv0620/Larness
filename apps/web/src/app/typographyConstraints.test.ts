import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const readStyle = (name: string) =>
  readFileSync(path.resolve(process.cwd(), "src/styles", name), "utf8");
const workspaceCss = readStyle("workspace-v321.css");
const resourceCss = readStyle("resource-v321.css");

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function ruleBody(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const bodies = [
    ...stripComments(css).matchAll(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, "g")),
  ].map((match) => match[1] ?? "");
  const body = bodies.find((entry) => entry.includes("font-size"));
  if (body === undefined) throw new Error(`font-size rule not found: ${selector}`);
  return body;
}

function expectFont(body: string, size: string, leading?: string) {
  expect(body).toContain(`font-size: ${size};`);
  if (leading !== undefined) expect(body).toContain(`line-height: ${leading};`);
}

describe("167 typography constraints", () => {
  it("keeps pending question and approval cards on shared roles", () => {
    expectFont(
      ruleBody(workspaceCss, ".ws321-pending-card"),
      "var(--ds-type-card-size)",
      "var(--ds-type-card-leading)",
    );
    expectFont(
      ruleBody(workspaceCss, ".ws321-pending-title"),
      "var(--ds-type-panel-title-size)",
      "var(--ds-type-panel-title-leading)",
    );
    expectFont(
      ruleBody(workspaceCss, ".ws321-q-option-label"),
      "var(--ds-type-body-size)",
      "var(--ds-type-body-leading)",
    );
    expectFont(
      ruleBody(workspaceCss, ".ws321-pending-other-input"),
      "var(--ds-type-input-size)",
      "var(--ds-type-input-leading)",
    );
    expectFont(ruleBody(workspaceCss, ".ws321-pending-kicker"), "var(--ds-type-caption-size)");
    expectFont(ruleBody(workspaceCss, ".ws321-pending-tab"), "var(--ds-type-caption-size)");
    expectFont(ruleBody(workspaceCss, ".ws321-q-option-hint"), "var(--ds-type-caption-size)");
    expectFont(ruleBody(workspaceCss, ".ws321-pending-status"), "var(--ds-type-caption-size)");
    expectFont(ruleBody(workspaceCss, ".ws321-approval-command"), "var(--ds-type-code-size)");
    expectFont(ruleBody(workspaceCss, ".ws321-approval-facts > div"), "var(--ds-type-card-size)");
    expectFont(ruleBody(workspaceCss, ".ws321-approval-meta"), "var(--ds-type-caption-size)");
    expectFont(ruleBody(workspaceCss, ".ws321-approval-details"), "var(--ds-type-caption-size)");
    expectFont(
      ruleBody(workspaceCss, ".ws321-approval-details-body pre"),
      "var(--ds-type-code-size)",
    );
  });

  it("removes the pending card's oversized raw values", () => {
    expect(workspaceCss).not.toContain("font-size: 17.5px");
    expect(workspaceCss).not.toContain("font-size: 15.5px");
    expect(workspaceCss).not.toContain("font-size: 16.5px");
  });

  it("keeps resource panel titles within the shared scale", () => {
    expectFont(ruleBody(resourceCss, ".res321-subhead > strong"), "var(--ds-type-body-size)");
    expectFont(ruleBody(resourceCss, ".res321-git-diff-title"), "var(--ds-type-body-size)");
    expectFont(
      ruleBody(resourceCss, ".res321-service-identity > strong"),
      "var(--ds-type-detail-desktop-size)",
    );
  });

  it("keeps message stream typography on chat tokens", () => {
    expectFont(ruleBody(workspaceCss, ".ws321-msg-ai"), "var(--ds-type-chat-size)");
    expectFont(ruleBody(workspaceCss, ".ws321-msg-user"), "var(--ds-type-chat-size)");
    expectFont(ruleBody(workspaceCss, ".ws321-composer-input"), "var(--ds-type-chat-size)");
    expectFont(
      ruleBody(workspaceCss, ".ws-chat-markdown h1"),
      "var(--ds-type-chat-heading-1-size)",
    );
    expectFont(
      ruleBody(workspaceCss, ".ws-chat-markdown h2"),
      "var(--ds-type-chat-heading-2-size)",
    );
    expectFont(
      ruleBody(workspaceCss, ".ws-chat-markdown h3"),
      "var(--ds-type-chat-heading-3-size)",
    );
    expectFont(ruleBody(workspaceCss, ".ws-chat-code-block pre"), "var(--ds-type-chat-code-size)");
  });
});
