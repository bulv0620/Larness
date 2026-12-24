import { Check, ChevronDown, Minus } from "lucide-react";
import { type ComponentPropsWithRef, type ReactNode, useEffect, useId, useRef } from "react";
import { cn } from "./cn";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "./dropdown-menu";

const controlStyle =
  "w-full rounded-lg border border-line bg-surface-2 px-2.5 text-[12px] font-normal text-ink transition-colors focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 disabled:opacity-45";
const textStyle = "min-w-0 placeholder:text-ink-3";

const v321FieldStyle =
  "w-full rounded-ds-button border border-ds-interactive bg-ds-content px-3 py-2 font-ds ds-type-input text-ds-ink placeholder:text-ds-ink-3 transition-colors hover:border-ds-focus focus-visible:border-ds-focus focus-visible:shadow-[0_0_0_3px_var(--ds-focus-halo)] ds-focus-ring disabled:cursor-not-allowed disabled:border-ds-control disabled:bg-ds-secondary disabled:text-ds-disabled read-only:bg-ds-content max-[899px]:py-2.5";

const v321BareStyle = "min-w-0 font-ds text-ds-ink placeholder:text-ds-ink-3";

const legacyCheckboxStyle =
  "size-4 shrink-0 appearance-none rounded border border-line bg-surface outline-none checked:border-accent checked:bg-accent checked:after:mx-auto checked:after:block checked:after:h-2.5 checked:after:w-1.5 checked:after:rotate-45 checked:after:border-b-2 checked:after:border-r-2 checked:after:border-white focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-45";

export interface InputProps extends ComponentPropsWithRef<"input"> {
  variant?: "field" | "bare";
  appearance?: "legacy" | "v321";
  invalid?: boolean;
}

export function Input({
  className,
  variant = "field",
  appearance = "legacy",
  invalid = false,
  ...props
}: InputProps) {
  const ariaInvalid = invalid ? true : props["aria-invalid"];
  if (appearance === "v321") {
    return (
      <input
        {...props}
        aria-invalid={ariaInvalid || undefined}
        className={cn(
          variant === "field"
            ? [
                v321FieldStyle,
                "min-h-10 max-[899px]:min-h-[46px]",
                invalid && "border-ds-danger hover:border-ds-danger focus-visible:border-ds-danger",
              ]
            : v321BareStyle,
          className,
        )}
      />
    );
  }
  return (
    <input
      className={cn(textStyle, variant === "field" && [controlStyle, "h-8"], className)}
      {...props}
      aria-invalid={ariaInvalid || undefined}
    />
  );
}

export interface TextareaProps extends ComponentPropsWithRef<"textarea"> {
  variant?: "field" | "bare";
  appearance?: "legacy" | "v321";
  invalid?: boolean;
}

export function Textarea({
  className,
  variant = "field",
  appearance = "legacy",
  invalid = false,
  ...props
}: TextareaProps) {
  const ariaInvalid = invalid ? true : props["aria-invalid"];
  if (appearance === "v321") {
    return (
      <textarea
        {...props}
        aria-invalid={ariaInvalid || undefined}
        className={cn(
          variant === "field"
            ? [
                v321FieldStyle,
                "min-h-[80px] resize-y max-[899px]:min-h-[92px]",
                invalid && "border-ds-danger hover:border-ds-danger focus-visible:border-ds-danger",
              ]
            : v321BareStyle,
          className,
        )}
      />
    );
  }
  return (
    <textarea
      className={cn(textStyle, variant === "field" && [controlStyle, "py-1.5"], className)}
      {...props}
      aria-invalid={ariaInvalid || undefined}
    />
  );
}

export interface CheckboxProps extends Omit<ComponentPropsWithRef<"input">, "type"> {
  appearance?: "legacy" | "v321";
  label?: ReactNode;
  indeterminate?: boolean;
}

export function Checkbox({
  className,
  appearance = "legacy",
  label,
  indeterminate = false,
  id,
  disabled,
  ...props
}: CheckboxProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = indeterminate;
  }, [indeterminate]);

  if (appearance !== "v321") {
    const input = (
      <input
        {...props}
        id={id}
        type="checkbox"
        disabled={disabled}
        className={cn(legacyCheckboxStyle, className)}
      />
    );
    if (label === undefined) return input;
    return (
      <label
        htmlFor={inputId}
        className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-[13px] text-ink"
      >
        {input}
        <span>{label}</span>
      </label>
    );
  }

  const control = (
    <span className="relative inline-flex size-[18px] shrink-0 items-center justify-center">
      <input
        {...props}
        ref={inputRef}
        id={inputId}
        type="checkbox"
        disabled={disabled}
        data-state={indeterminate ? "indeterminate" : undefined}
        className={cn(
          "peer relative size-[18px] cursor-pointer appearance-none rounded-[5px] border border-ds-interactive bg-ds-content transition-colors hover:border-ds-focus checked:border-ds-accent checked:bg-ds-accent data-[state=indeterminate]:border-ds-accent data-[state=indeterminate]:bg-ds-accent ds-focus-ring disabled:cursor-not-allowed disabled:border-ds-control disabled:bg-ds-secondary",
          className,
        )}
      />
      {indeterminate ? (
        <Minus
          data-testid="checkbox-indeterminate"
          size={12}
          strokeWidth={3}
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 text-ds-accent-ink"
        />
      ) : (
        <Check
          size={12}
          strokeWidth={3}
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 text-ds-accent-ink opacity-0 peer-checked:opacity-100"
        />
      )}
    </span>
  );

  if (label === undefined) {
    return <span className="inline-flex min-h-8 items-center max-[899px]:min-h-11">{control}</span>;
  }
  return (
    <label
      htmlFor={inputId}
      className={cn(
        "inline-flex min-h-8 cursor-pointer items-start gap-2.5 py-1 font-ds text-ds-ink max-[899px]:min-h-11 max-[899px]:py-1.5",
        disabled && "cursor-not-allowed text-ds-disabled",
      )}
    >
      <span className="mt-0.5 inline-flex">{control}</span>
      <span className="min-w-0 ds-type-list">{label}</span>
    </label>
  );
}

interface SelectOption<Value extends string> {
  value: Value;
  label: string;
}

export interface FormSelectProps<Value extends string> {
  label: string;
  showLabel?: boolean;
  value: Value;
  options: readonly SelectOption<Value>[];
  onValueChange: (value: Value) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  appearance?: "legacy" | "v321";
  invalid?: boolean;
  size?: "sm" | "md";
  "aria-describedby"?: string;
  id?: string;
}

export function FormSelect<Value extends string>({
  label,
  showLabel,
  value,
  options,
  onValueChange,
  placeholder = "请选择",
  disabled,
  className,
  appearance = "legacy",
  invalid = false,
  size = "md",
  "aria-describedby": ariaDescribedBy,
  id,
}: FormSelectProps<Value>) {
  const valueId = useId();
  const selection = options.find((option) => option.value === value);
  const v321 = appearance === "v321";

  const control = (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        id={id}
        aria-label={label}
        aria-describedby={ariaDescribedBy ?? valueId}
        aria-invalid={v321 && invalid ? true : undefined}
        disabled={disabled || options.length === 0}
        className={
          v321
            ? cn(
                "flex w-full items-center justify-between gap-2 rounded-ds-button border border-ds-interactive bg-ds-content px-3 py-2 text-left font-ds ds-type-input text-ds-ink transition-colors max-[899px]:py-2.5",
                "hover:border-ds-focus focus-visible:border-ds-focus focus-visible:shadow-[0_0_0_3px_var(--ds-focus-halo)] ds-focus-ring",
                "disabled:cursor-not-allowed disabled:border-ds-control disabled:bg-ds-secondary disabled:text-ds-disabled",
                size === "sm" ? "min-h-8" : "min-h-10 max-[899px]:min-h-[46px]",
                invalid && "border-ds-danger hover:border-ds-danger",
                className,
              )
            : cn(
                controlStyle,
                "flex h-8 items-center justify-between gap-2 text-left enabled:hover:border-accent/50",
                className,
              )
        }
      >
        <span
          id={valueId}
          className={
            v321
              ? cn("min-w-0 truncate", !selection && "text-ds-ink-3")
              : cn("truncate", !selection && "text-ink-3")
          }
        >
          {selection?.label ?? placeholder}
        </span>
        {v321 ? (
          <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-ds-ink-3" />
        ) : (
          <span
            aria-hidden="true"
            className="-mt-1 size-1.5 shrink-0 rotate-45 border-b border-r"
          />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        appearance={v321 ? "v321" : undefined}
        align="start"
        sideOffset={4}
        className="z-[350] max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-[var(--radix-dropdown-menu-trigger-width)] max-w-[var(--radix-dropdown-menu-content-available-width)] overflow-auto"
      >
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => {
            const option = options.find((item) => item.value === next);
            if (option) onValueChange(option.value);
          }}
        >
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>
              <span className="min-w-0 break-all">{option.label}</span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return showLabel ? (
    <div>
      <p className={v321 ? "mb-1.5 font-ds ds-type-group-label text-ds-ink-2" : "mb-1 text-xs"}>
        {label}
      </p>
      {control}
    </div>
  ) : (
    control
  );
}
