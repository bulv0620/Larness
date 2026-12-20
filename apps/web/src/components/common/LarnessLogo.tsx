import { useId } from "react";

/**
 * V3.2.1 folded-page Larness mark. Decorative in auth surfaces: the adjacent
 * heading and wordmark carry the accessible name.
 */
export function LarnessLogo({ className }: { className?: string }) {
  const rawId = useId();
  const maskId = `larness-logo-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" className={className}>
      <mask id={maskId}>
        <rect width="32" height="32" fill="black" />
        <path
          d="M7.5 4.5h11L26.5 11.5V24a3.5 3.5 0 0 1-3.5 3.5H7.5A3.5 3.5 0 0 1 4 24V8a3.5 3.5 0 0 1 3.5-3.5Z"
          fill="white"
        />
        <path
          d="M11.6 10.2v8.4a4.1 4.1 0 0 0 4.1 4.1h6.6"
          stroke="black"
          strokeWidth="4.3"
          strokeLinecap="round"
        />
      </mask>
      <rect width="32" height="32" fill="currentColor" mask={`url(#${maskId})`} />
    </svg>
  );
}
