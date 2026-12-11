"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import { InsighterWordmark } from "@/components/brand/insighter-logo";
import { ApiStatusBadge } from "@/components/layout/api-status-badge";
import {
  WORKSPACE_NAV_ITEMS,
  WorkspaceRail,
} from "@/components/layout/sidebar";
import { useAuth } from "@/components/providers/auth-provider";
import { cn } from "@/lib/utils";

interface AppShellProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({ title, subtitle, actions, children }: AppShellProps) {
  const pathname = usePathname();
  const { signOut } = useAuth();
  const [railExpanded, setRailExpanded] = React.useState(true);

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop / tablet collapsible architectural rail */}
      <div className="hidden md:fixed md:inset-y-0 md:z-30 md:flex">
        <WorkspaceRail
          expanded={railExpanded}
          onToggleExpand={() => setRailExpanded((prev) => !prev)}
        />
      </div>

      {/* Main workspace column */}
      <div
        className={cn(
          "flex min-w-0 flex-1 flex-col transition-[padding] duration-200 ease-out",
          railExpanded ? "md:pl-[224px]" : "md:pl-[64px]"
        )}
      >
        {/* Editorial workspace header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-card/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/" className="md:hidden">
              <InsighterWordmark variant="dark" size="sm" />
            </Link>
            <div className="hidden min-w-0 md:block">
              <div className="flex items-baseline gap-3">
                <h1 className="truncate text-sm font-semibold tracking-tight text-foreground">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="hidden truncate text-xs text-muted-foreground lg:block">
                    {subtitle}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <ApiStatusBadge />
            {actions}
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Sign out"
              title="Sign out"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:text-foreground md:hidden"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 px-4 py-6 pb-20 sm:px-6 md:pb-8 lg:px-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>

      {/* Independent mobile bottom navigation bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid h-14 grid-cols-4 border-t border-border bg-card md:hidden"
      >
        {WORKSPACE_NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          const shortLabel =
            item.title === "My Documents" ? "Documents" : item.title;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors",
                isActive ? "text-foreground" : "text-muted-foreground"
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
