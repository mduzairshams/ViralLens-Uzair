"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Settings,
} from "lucide-react";
import {
  InsighterMark,
  InsighterWordmark,
} from "@/components/brand/insighter-logo";
import { useAuth } from "@/components/providers/auth-provider";
import { cn } from "@/lib/utils";
import type { NavItem } from "@/types/navigation";

export const WORKSPACE_NAV_ITEMS: NavItem[] = [
  {
    title: "Overview",
    href: "/",
    icon: LayoutGrid,
  },
  {
    title: "My Documents",
    href: "/documents",
    icon: FileText,
  },
  {
    title: "Chat",
    href: "/chat",
    icon: MessageSquare,
  },
  {
    title: "Settings",
    href: "/settings",
    icon: Settings,
  },
];

interface WorkspaceRailProps {
  expanded: boolean;
  onToggleExpand: () => void;
}

export function WorkspaceRail({
  expanded,
  onToggleExpand,
}: WorkspaceRailProps) {
  const pathname = usePathname();
  const { user, profile, signOut } = useAuth();

  const displayName =
    profile?.fullName ||
    (typeof user?.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : null) ||
    user?.email ||
    "Account";

  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <aside
      aria-label="Workspace navigation rail"
      className={cn(
        "flex h-full flex-col border-r border-border bg-card transition-[width] duration-200 ease-out",
        expanded ? "w-[224px]" : "w-[64px]"
      )}
    >
      {/* Brand header */}
      <div
        className={cn(
          "flex h-14 items-center border-b border-border",
          expanded ? "justify-between px-4" : "justify-center px-2"
        )}
      >
        <Link
          href="/"
          aria-label="Insighter home"
          className="flex items-center focus-visible:outline-none"
        >
          {expanded ? (
            <InsighterWordmark variant="dark" size="sm" />
          ) : (
            <InsighterMark variant="dark" size="md" />
          )}
        </Link>

        {expanded ? (
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label="Collapse navigation rail"
            className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Expand button when collapsed */}
      {!expanded ? (
        <div className="flex justify-center border-b border-border py-2">
          <button
            type="button"
            onClick={onToggleExpand}
            aria-label="Expand navigation rail"
            className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Navigation links */}
      <nav
        aria-label="Primary navigation"
        className="flex-1 space-y-1 px-2.5 py-4"
      >
        {WORKSPACE_NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              title={expanded ? undefined : item.title}
              aria-label={item.title}
              className={cn(
                "group relative flex items-center rounded-md py-2 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                expanded ? "gap-3 px-2.5" : "justify-center px-0",
                isActive
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
              )}
            >
              {isActive ? (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-[#111111]"
                />
              ) : null}
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors",
                  isActive
                    ? "text-foreground"
                    : "text-muted-foreground group-hover:text-foreground"
                )}
              />
              {expanded ? <span className="truncate">{item.title}</span> : null}
            </Link>
          );
        })}
      </nav>

      {/* Compact account & sign-out footer */}
      <div className="border-t border-border p-2.5">
        {expanded ? (
          <div className="space-y-2.5 px-1 py-1">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border bg-background text-[11px] font-semibold text-foreground">
                {initials || "IN"}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-foreground">
                  {displayName}
                </p>
                {user?.email ? (
                  <p className="truncate text-[11px] text-muted-foreground">
                    {user.email}
                  </p>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex w-full items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-[#111111]/40 hover:bg-secondary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => void signOut()}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:border-[#111111]/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
