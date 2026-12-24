import { screen, within } from "@testing-library/react";

interface Clicker {
  click(element: Element): Promise<void>;
}

export function optionsTrigger(): HTMLElement {
  return screen.getByRole("button", { name: "消息选项" });
}

export async function openMessageOptions(user: Clicker): Promise<HTMLElement> {
  await user.click(optionsTrigger());
  return screen.getByRole("dialog", { name: "消息选项" });
}

export async function openApprovalPolicies(user: Clicker): Promise<{
  dialog: HTMLElement;
  menu: HTMLElement;
}> {
  const dialog = await openMessageOptions(user);
  await user.click(within(dialog).getByRole("button", { name: /^审批策略/ }));
  return { dialog, menu: within(dialog).getByRole("menu", { name: "审批策略" }) };
}

export async function choosePolicy(user: Clicker, label: string | RegExp): Promise<void> {
  const { menu } = await openApprovalPolicies(user);
  await user.click(
    within(menu).getByRole("menuitemradio", {
      name: typeof label === "string" ? new RegExp(label) : label,
    }),
  );
}
