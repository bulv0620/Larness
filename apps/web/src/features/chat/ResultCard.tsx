import { cn } from "@larness/ui";
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { chipClass, chipInteractiveClass } from "./chip";

interface ResultCardProps {
  icon: ReactNode;
  label: string;
  ariaLabel: string;
  onClick: () => void;
  disabled?: boolean;
  titleAttr?: string;
}

export function ResultCard({
  icon,
  label,
  ariaLabel,
  onClick,
  disabled,
  titleAttr,
}: ResultCardProps) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      title={titleAttr ?? ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className={cn("group ws321-result-card", chipClass, chipInteractiveClass)}
    >
      <span className="flex shrink-0 items-center text-ds-accent">{icon}</span>
      <span className="truncate">{label}</span>
      <ArrowUpRight size={16} className="shrink-0 text-ds-ink-2 group-hover:text-ds-accent" />
    </button>
  );
}
