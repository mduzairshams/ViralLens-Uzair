import * as React from "react";
import { cn } from "@/lib/utils";

interface GeometricLoaderProps {
  label?: string;
  size?: number;
  className?: string;
}

/**
 * Compact monochrome geometric loader:
 * hollow square -> rotating diamond -> rounded outline -> perimeter trace -> square.
 * Respects prefers-reduced-motion via CSS.
 */
export function GeometricLoader({
  label = "Preparing your answer...",
  size = 24,
  className,
}: GeometricLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("inline-flex items-center gap-2.5", className)}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Subtle static/morphing base outline */}
        <rect
          x="5.5"
          y="5.5"
          width="13"
          height="13"
          rx="1.5"
          stroke="#D4D4D4"
          strokeWidth="1.25"
          className="insighter-loader-shape"
        />
        {/* Crisp traveling perimeter trace */}
        <rect
          x="5.5"
          y="5.5"
          width="13"
          height="13"
          rx="1.5"
          stroke="#111111"
          strokeWidth="1.5"
          strokeLinecap="round"
          className="insighter-loader-trace"
        />
      </svg>
      {label ? (
        <span className="text-xs font-medium text-muted-foreground">
          {label}
        </span>
      ) : null}
    </div>
  );
}
