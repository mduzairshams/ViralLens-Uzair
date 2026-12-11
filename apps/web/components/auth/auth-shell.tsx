import * as React from "react";
import Link from "next/link";
import { InsighterWordmark } from "@/components/brand/insighter-logo";
import { BRAND } from "@/lib/brand";

interface AuthShellProps {
  title: string;
  description: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthShell({
  title,
  description,
  children,
  footer,
}: AuthShellProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-[400px] space-y-8">
        {/* Editorial brand header */}
        <div className="flex flex-col items-center text-center">
          <Link
            href="/"
            aria-label={BRAND.name}
            className="focus-visible:outline-none"
          >
            <InsighterWordmark variant="dark" size="lg" />
          </Link>
          <p className="mt-2.5 text-xs tracking-wide text-muted-foreground">
            {BRAND.tagline}
          </p>
        </div>

        {/* Crisp monochrome form surface */}
        <div className="rounded-md border border-border bg-card p-6 sm:p-8">
          <div className="mb-6 space-y-1.5">
            <h1 className="font-serif text-2xl tracking-tight text-foreground">
              {title}
            </h1>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {description}
            </p>
          </div>

          <div className="space-y-4">{children}</div>

          {footer ? (
            <div className="mt-6 border-t border-border pt-4 text-center text-xs text-muted-foreground">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
