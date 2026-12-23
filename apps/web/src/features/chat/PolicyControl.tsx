import {
  BottomSheet,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  SelectorOption,
} from "@larness/ui";
import { Check, type LucideIcon, Shield, ShieldAlert, ShieldCheck } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { useMediaQuery } from "@/lib/useMediaQuery";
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

export function PolicyControl({
  policy,
  disabled,
  triggerRef,
  onSelectPolicy,
}: {
  policy: ApiSession["approvalPolicyId"];
  disabled: boolean;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  onSelectPolicy: (value: ApiSession["approvalPolicyId"]) => void;
}) {
  const mobile = useMediaQuery("(max-width: 899px)");
  const currentPolicy = approvalPolicyById(policy);
  const PolicyIcon = currentPolicy.icon;
  const [open, setOpen] = useState(false);
  const pendingFocus = useRef(false);
  const localTriggerRef = useRef<HTMLButtonElement>(null);
  const trigger = triggerRef ?? localTriggerRef;
  const selectedOptionRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open || !pendingFocus.current) return;
    pendingFocus.current = false;
    const frame = requestAnimationFrame(() => {
      if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, trigger]);

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  const choose = (value: ApiSession["approvalPolicyId"]) => {
    if (value === policy) {
      pendingFocus.current = true;
      setOpen(false);
      return;
    }
    pendingFocus.current = value !== "autonomous";
    setOpen(false);
    onSelectPolicy(value);
  };

  const triggerContent = (
    <>
      <PolicyIcon size={16} className={currentPolicy.tone} aria-hidden="true" />
      <span className="ws321-policy-label">{currentPolicy.short}</span>
    </>
  );
  const triggerClassName = cn(
    "ws321-comp-btn ws321-comp-policy",
    policy === "autonomous" && "is-autonomous",
  );

  if (mobile) {
    return (
      <>
        <button
          ref={trigger}
          type="button"
          disabled={disabled}
          aria-label={`审批策略：${currentPolicy.label}`}
          aria-haspopup="dialog"
          aria-expanded={open}
          title={`${currentPolicy.label} · ${currentPolicy.detail}`}
          onClick={() => {
            if (!disabled) setOpen(true);
          }}
          className={triggerClassName}
        >
          {triggerContent}
        </button>
        <BottomSheet
          open={open}
          onOpenChange={(next) => {
            if (!next) pendingFocus.current = true;
            setOpen(next);
          }}
          title="审批策略"
          closeLabel="关闭"
          initialFocusRef={selectedOptionRef}
        >
          <div role="menu" aria-label="审批策略" className="-mx-1 mb-1 flex flex-col gap-0.5">
            <span className="sr-only">审批策略</span>
            {APPROVAL_POLICIES.map((item) => {
              const Icon = item.icon;
              const selected = item.id === policy;
              return (
                <SelectorOption
                  key={item.id}
                  ref={selected ? selectedOptionRef : undefined}
                  variant="sheet"
                  role="menuitemradio"
                  aria-checked={selected}
                  selected={selected}
                  leading={<Icon size={17} aria-hidden="true" />}
                  title={item.label}
                  description={item.detail}
                  trailing={
                    selected ? (
                      <Check size={17} aria-hidden="true" className="text-ds-accent" />
                    ) : undefined
                  }
                  onClick={() => choose(item.id)}
                />
              );
            })}
          </div>
          <p className="px-1 pb-3.5 pt-2 text-[14px] leading-[21px] text-ds-ink-2">
            策略仅对下一轮生效；完全自主会跳过逐次工具审批。
          </p>
        </BottomSheet>
      </>
    );
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          ref={trigger}
          type="button"
          disabled={disabled}
          aria-label={`审批策略：${currentPolicy.label}`}
          aria-haspopup="menu"
          title={`${currentPolicy.label} · ${currentPolicy.detail}`}
          className={triggerClassName}
        >
          {triggerContent}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        appearance="v321"
        side="bottom"
        align="start"
        sideOffset={8}
        collisionPadding={8}
        className="w-[224px] p-1.5"
      >
        <DropdownMenuLabel className="pb-1 pt-2 text-[11.5px] leading-[17px]">
          审批策略
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={policy}
          className="flex flex-col gap-0.5"
          onValueChange={(value) => {
            const next = APPROVAL_POLICIES.find((item) => item.id === value);
            if (!next || next.id === policy) return;
            choose(next.id);
          }}
        >
          {APPROVAL_POLICIES.map((item) => {
            const Icon = item.icon;
            const selected = item.id === policy;
            return (
              <DropdownMenuRadioItem
                key={item.id}
                value={item.id}
                indicatorSize={17}
                className="min-h-[50px] items-center gap-[11px] rounded-[13px] py-0 pl-2 pr-9 text-[15px] leading-[21px] data-[state=checked]:text-ds-ink"
              >
                <span
                  className={cn(
                    "inline-flex w-[22px] shrink-0 justify-center",
                    selected ? "text-ds-brand" : "text-ds-ink-2",
                  )}
                >
                  <Icon size={17} aria-hidden="true" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span
                    className={cn(
                      "min-w-0 text-[15px] leading-[21px] font-[450]",
                      selected && "font-[550]",
                    )}
                  >
                    {item.label}
                  </span>
                  <span className="min-w-0 text-[12.5px] leading-[18px] font-normal text-ds-ink-2">
                    {item.detail}
                  </span>
                </span>
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
