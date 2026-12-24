import { createContext, type ReactNode, useContext, useId } from "react";
import { cn } from "./cn";

interface RadioGroupContextValue {
  name: string;
  value: string;
  onValueChange?: (value: string) => void;
  disabled: boolean;
}

const RadioGroupContext = createContext<RadioGroupContextValue | null>(null);

export interface RadioGroupProps {
  name: string;
  value: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  orientation?: "vertical" | "horizontal";
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
}

export function RadioGroup({
  name,
  value,
  onValueChange,
  disabled = false,
  orientation = "vertical",
  children,
  className,
  "aria-label": ariaLabel,
}: RadioGroupProps) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "flex font-ds",
        orientation === "vertical" ? "flex-col" : "flex-row flex-wrap gap-4",
        className,
      )}
    >
      <RadioGroupContext.Provider value={{ name, value, onValueChange, disabled }}>
        {children}
      </RadioGroupContext.Provider>
    </div>
  );
}

export interface RadioProps {
  value: string;
  label: ReactNode;
  disabled?: boolean;
  description?: ReactNode;
  className?: string;
}

export function Radio({ value, label, disabled = false, description, className }: RadioProps) {
  const group = useContext(RadioGroupContext);
  if (!group) throw new Error("Radio must be used within RadioGroup");
  const generatedId = useId();
  const labelId = `${generatedId}-label`;
  const descriptionId = description ? `${generatedId}-description` : undefined;
  const isDisabled = disabled || group.disabled;
  return (
    <label
      htmlFor={generatedId}
      className={cn(
        "inline-flex min-h-8 cursor-pointer items-start gap-2.5 py-1 font-ds text-ds-ink max-[899px]:min-h-11 max-[899px]:py-1.5",
        isDisabled && "cursor-not-allowed text-ds-disabled",
        className,
      )}
    >
      <span className="relative mt-0.5 inline-flex size-[18px] shrink-0 items-center justify-center">
        <input
          id={generatedId}
          type="radio"
          name={group.name}
          value={value}
          checked={group.value === value}
          disabled={isDisabled}
          aria-labelledby={labelId}
          aria-describedby={descriptionId}
          onChange={() => group.onValueChange?.(value)}
          className="peer relative size-[18px] shrink-0 cursor-pointer appearance-none rounded-full border border-ds-interactive bg-ds-content transition-colors hover:border-ds-focus checked:border-ds-accent checked:bg-ds-accent ds-focus-ring disabled:cursor-not-allowed disabled:border-ds-control disabled:bg-ds-secondary"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ds-accent-ink opacity-0 peer-checked:opacity-100"
        />
      </span>
      <span className="min-w-0">
        <span id={labelId} className="block ds-type-list">
          {label}
        </span>
        {description ? (
          <span id={descriptionId} className="mt-0.5 block ds-type-caption text-ds-ink-2">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
}
