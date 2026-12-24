import { SelectorOption } from "@larness/ui";
import { Check, type LucideIcon, Shield, ShieldAlert, ShieldCheck } from "lucide-react";
import type { ApiSession } from "@/lib/workspaceApi";

export interface ApprovalPolicyOption {
  id: ApiSession["approvalPolicyId"];
  label: string;
  short: string;
  detail: string;
  icon: LucideIcon;
  tone: string;
}

const standardPolicy = {
  id: "standard",
  label: "标准审批",
  short: "标准",
  detail: "L0/L1 自动，L2 询问",
  icon: ShieldCheck,
  tone: "text-ds-success",
} satisfies ApprovalPolicyOption;

export const STANDARD_APPROVAL_POLICY: ApprovalPolicyOption = standardPolicy;

export const APPROVAL_POLICIES: ApprovalPolicyOption[] = [
  {
    id: "readonly",
    label: "只读",
    short: "只读",
    detail: "禁止修改与执行",
    icon: Shield,
    tone: "text-ds-success",
  },
  {
    id: "strict",
    label: "严格审批",
    short: "严格",
    detail: "所有写入都询问",
    icon: ShieldAlert,
    tone: "text-ds-warning",
  },
  standardPolicy,
  {
    id: "autonomous",
    label: "完全自主",
    short: "自主",
    detail: "所有工具免人工审批",
    icon: ShieldAlert,
    tone: "text-ds-danger",
  },
];

export function approvalPolicyById(id: ApiSession["approvalPolicyId"]): ApprovalPolicyOption {
  return APPROVAL_POLICIES.find((item) => item.id === id) ?? standardPolicy;
}

/**
 * Approval policy list rendered inside the composer's plus menu subview or
 * its mobile sheet. The surrounding panel owns back navigation and focus.
 */
export function ApprovalPolicyMenu({
  policy,
  mobile,
  onSelect,
}: {
  policy: ApiSession["approvalPolicyId"];
  mobile: boolean;
  onSelect: (value: ApiSession["approvalPolicyId"]) => void;
}) {
  return (
    <div role="menu" aria-label="审批策略" className="flex flex-col gap-0.5">
      {APPROVAL_POLICIES.map((item) => {
        const Icon = item.icon;
        const selected = item.id === policy;
        return (
          <SelectorOption
            key={item.id}
            variant={mobile ? "sheet" : "popover"}
            role="menuitemradio"
            aria-checked={selected}
            aria-label={item.label}
            selected={selected}
            leading={<Icon size={16} aria-hidden="true" />}
            title={item.label}
            description={item.detail}
            trailing={
              selected ? (
                <Check size={16} aria-hidden="true" className="text-ds-accent" />
              ) : undefined
            }
            onClick={() => onSelect(item.id)}
          />
        );
      })}
    </div>
  );
}
