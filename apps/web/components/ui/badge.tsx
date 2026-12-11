import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium transition-colors",
  {
    variants: {
      variant: {
        default:
          "border-[#111111]/15 bg-[#111111] text-white",
        secondary:
          "border-border bg-secondary text-foreground",
        outline:
          "border-border bg-card text-muted-foreground",
        success:
          "border-[#111111]/20 bg-[#F7F7F5] text-[#111111]",
        warning:
          "border-border bg-card text-muted-foreground",
        destructive:
          "border-[#111111] bg-card text-[#111111] underline decoration-1 underline-offset-2",
      },
    },
    defaultVariants: {
      variant: "outline",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
