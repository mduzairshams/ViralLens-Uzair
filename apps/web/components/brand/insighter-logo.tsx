import * as React from "react";
import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/utils";

export interface InsighterLogoProps {
  variant?: "dark" | "light";
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Minimalist geometric bulb-letter "i" mark used both as the middle letter
 * inside the Insighter wordmark and as the compact standalone symbol.
 */
export function InsighterMark({
  variant = "dark",
  size = "md",
  className,
}: InsighterLogoProps) {
  const strokeColor = variant === "light" ? "#FFFFFF" : "#111111";
  const sizePx = size === "sm" ? 16 : size === "lg" ? 26 : 20;

  return (
    <svg
      width={sizePx}
      height={sizePx}
      viewBox="4.5 2 15 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      {/* Glass envelope acting as the upper bowl/dot of the letter "i" */}
      <path
        d="M12 3.25C8.96 3.25 6.5 5.66 6.5 8.64C6.5 10.56 7.5 12.16 8.85 13.3C9.42 13.78 9.75 14.47 9.75 15.2V16.25H14.25V15.2C14.25 14.47 14.58 13.78 15.15 13.3C16.5 12.16 17.5 10.56 17.5 8.64C17.5 5.66 15.04 3.25 12 3.25Z"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Minimal geometric filament */}
      <path
        d="M10.4 9.2L11.35 7.9L12.65 7.9L13.6 9.2"
        stroke={strokeColor}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 9.2V13.5"
        stroke={strokeColor}
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      {/* Screw-base stem anchored cleanly on the typographic baseline */}
      <path
        d="M10.25 18.25H13.75"
        stroke={strokeColor}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M10.95 20.5H13.05"
        stroke={strokeColor}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Primary horizontal Insighter wordmark where the middle lowercase "i"
 * is replaced by the integrated geometric light-bulb letterform.
 */
export function InsighterWordmark({
  variant = "dark",
  size = "md",
  className,
}: InsighterLogoProps) {
  const textColor = variant === "light" ? "text-white" : "text-[#111111]";
  const textSize =
    size === "sm"
      ? "text-[17px]"
      : size === "lg"
        ? "text-[28px]"
        : "text-[21px]";

  const bulbSize =
    size === "sm"
      ? "h-[15px] w-[10px]"
      : size === "lg"
        ? "h-[24px] w-[16px]"
        : "h-[18px] w-[12px]";

  return (
    <span
      aria-label={BRAND.name}
      className={cn(
        "inline-flex items-baseline font-sans font-semibold leading-none tracking-[-0.03em] select-none",
        textSize,
        textColor,
        className
      )}
    >
      <span>Ins</span>
      <span
        className={cn(
          "relative mx-[0.01em] inline-flex items-center justify-center self-baseline translate-y-[0.09em]",
          bulbSize
        )}
      >
        <InsighterMark
          variant={variant}
          size={size}
          className="h-full w-full"
        />
      </span>
      <span>ghter</span>
    </span>
  );
}
