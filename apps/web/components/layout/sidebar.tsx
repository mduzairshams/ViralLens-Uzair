"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileText,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Settings,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import type { NavItem } from "@/types/navigation";

const NAV_ITEMS: NavItem[] = [
  {
    title: "Overview",
    href: "/",
    icon: LayoutDashboard,
  },
  {
    title: "My Documents",
    href: "/documents",
    icon: FileText,
  },
  {
    title: "Chat",
    href: "/chat",
    icon: MessageSquareText,
  },
  {
    title: "Settings",
    href: "/settings",
    icon: Settings,
  },
];

interface SidebarProps {
  onNavigate?: () => void;
  onClose?: () => void;
  showCloseButton?: boolean;
}

export function Sidebar({
  onNavigate,
  onClose,
  showCloseButton = false,
}: SidebarProps) {
  const pathname = usePathname();
  const { user, profile, signOut } = useAuth();
  const displayName =
    profile?.fullName ||
    (typeof user?.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : null) ||
    user?.email ||
    "Signed-in user";

  return (
    <aside className="flex h-full w-64 flex-col border-r border-border bg-card">
      {/* Brand header */}
      <div className="flex h-16 items-center justify-between px-5">
        <Link
          href="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 focus-visible:outline-none"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="flex flex-col">
            <span className="text-base font-semibold tracking-tight text-foreground">
              ViralLens
            </span>
            <span className="text-[11px] font-medium text-muted-foreground">
              Document Intelligence
            </span>
          </div>
        </Link>

        {showCloseButton && onClose ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="lg:hidden"
          >
            <X className="h-4 w-4" />
          </Button>
        ) : null}
      </div>

      <Separator />

      {/* Navigation */}
      <nav
        aria-label="Primary navigation"
        className="flex-1 space-y-1 px-3 py-4"
      >
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Workspace
        </p>
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "group flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150",
                isActive
                  ? "bg-accent text-accent-foreground shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.15)]"
                  : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
              )}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={cn(
                    "h-4 w-4 transition-colors",
                    isActive
                      ? "text-primary"
                      : "text-muted-foreground group-hover:text-foreground"
                  )}
                />
                <span>{item.title}</span>
              </span>
              {item.badge ? (
                <Badge variant="outline" className="text-[10px]">
                  {item.badge}
                </Badge>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {/* Footer user profile & sign out */}
      <div className="p-4">
        <div className="space-y-3 rounded-xl border border-border bg-background/80 p-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-primary">
              <User className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-foreground">
                {displayName}
              </p>
              {user?.email ? (
                <p className="truncate text-[11px] text-muted-foreground">
                  {user.email}
                </p>
              ) : null}
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void signOut()}
            className="w-full justify-center"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </Button>
        </div>
      </div>
    </aside>
  );
}
