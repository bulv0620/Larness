import { cloneElement, isValidElement, type ReactElement, type ReactNode, useId } from "react";
import { cn } from "./cn";

export interface FieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-required"?: boolean;
}

export interface FieldProps {
  label: ReactNode;
  htmlFor?: string;
  id?: string;
  description?: ReactNode;
  error?: string | null;
  required?: boolean;
  children: ReactElement | ((control: FieldControlProps) => ReactElement);
  className?: string;
}

export interface FieldErrorProps {
  id?: string;
  message?: string | null;
  icon?: ReactNode;
  className?: string;
}

export function FieldError({ id, message, icon, className }: FieldErrorProps) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className={cn(
        "flex items-start gap-1.5 font-ds text-[12.5px] leading-[18px] font-medium text-ds-danger [overflow-wrap:anywhere] min-[900px]:text-[12px]",
        className,
      )}
    >
      {icon}
      <span className="min-w-0">{message}</span>
    </p>
  );
}

function withControlProps(child: ReactElement, controlProps: FieldControlProps): ReactElement {
  const existing = child.props as {
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
    "aria-required"?: boolean;
  };
  const describedBy =
    [existing["aria-describedby"], controlProps["aria-describedby"]]
      .filter((value): value is string => typeof value === "string" && value.length > 0)
      .join(" ") || undefined;
  const invalid = existing["aria-invalid"] || controlProps["aria-invalid"] || undefined;
  const required = existing["aria-required"] || controlProps["aria-required"] || undefined;
  return cloneElement(child as ReactElement<Record<string, unknown>>, {
    id: controlProps.id,
    "aria-describedby": describedBy,
    "aria-invalid": invalid,
    "aria-required": required,
  });
}

export function Field({
  label,
  htmlFor,
  id,
  description,
  error,
  required = false,
  children,
  className,
}: FieldProps) {
  const generatedId = useId();
  const childId =
    typeof children !== "function" && isValidElement(children)
      ? ((children.props as { id?: string }).id ?? undefined)
      : undefined;
  const controlId = htmlFor ?? id ?? childId ?? generatedId;
  const descriptionId = description ? `${controlId}-description` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(" ") || undefined;
  const controlProps: FieldControlProps = {
    id: controlId,
    "aria-describedby": describedBy,
    "aria-invalid": error ? true : undefined,
    "aria-required": required || undefined,
  };
  const control =
    typeof children === "function"
      ? children(controlProps)
      : withControlProps(children, controlProps);

  return (
    <div className={cn("flex flex-col gap-1.5 font-ds min-[900px]:gap-1", className)}>
      <label htmlFor={controlId} className="font-ds ds-type-group-label text-ds-ink-2">
        {label}
        {required ? (
          <>
            <span aria-hidden="true" className="ml-0.5 text-ds-danger">
              *
            </span>
            <span className="sr-only">必填</span>
          </>
        ) : null}
      </label>
      {control}
      {description ? (
        <p
          id={descriptionId}
          className="font-ds text-[12.5px] leading-[18px] text-ds-ink-2 min-[900px]:text-[12px]"
        >
          {description}
        </p>
      ) : null}
      <FieldError id={errorId} message={error} />
    </div>
  );
}
