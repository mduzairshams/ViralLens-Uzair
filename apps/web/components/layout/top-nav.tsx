"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Command,
  FileText,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Settings,
} from "lucide-react";
import { InsighterWordmark } from "@/components/brand/insighter-logo";
import { CommandPalette } from "@/components/layout/command-palette";
import { useAuth } from "@/components/providers/auth-provider";
import { cn } from "@/lib/utils";

const CENTER_NAV = [
  { title: "Overview", href: "/", icon: LayoutGrid },
  { title: "Documents", href: "/documents", icon: FileText },
  { title: "Chat", href: "/chat", icon: MessageSquare },
] as const;

export function TopNav() {
  const pathname = usePathname();
  const { user, profile, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);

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

  React.useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          {/* LEFT: Insighter Wordmark */}
          <div className="flex items-center">
            <Link
              href="/"
              aria-label="Insighter Overview"
              className="focus-visible:outline-none"
            >
              <InsighterWordmark variant="dark" size="md" />
            </Link>
          </div>

          {/* CENTRE: Primary horizontal navigation (desktop & tablet) */}
          <nav
            aria-label="Primary navigation"
            className="hidden h-full items-center gap-7 md:flex"
          >
            {CENTER_NAV.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "relative inline-flex h-full items-center text-sm font-medium transition-colors focus-visible:outline-none",
                    isActive
                      ? "text-[#111111]"
                      : "text-[#737373] hover:text-[#111111]"
                  )}
                >
                  <span>{item.title}</span>
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-[#111111]"
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          {/* RIGHT: Command palette trigger + Profile dropdown */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              className="hidden items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-[#111111]/35 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:inline-flex"
            >
              <Command className="h-3 w-3" />
              <span>K</span>
            </button>

            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Account menu"
                className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-foreground transition-colors hover:border-[#111111]/35 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded bg-[#111111] text-[10px] font-semibold text-white">
                  {initials || "IN"}
                </span>
                <span className="hidden max-w-[130px] truncate sm:inline">
                  {displayName}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>

              {menuOpen ? (
                <div
                  role="menu"
                  aria-label="Account options"
                  className="absolute right-0 mt-1.5 w-56 overflow-hidden rounded-md border border-border bg-card shadow-md"
                >
                  <div className="border-b border-border px-3.5 py-2.5">
                    <p className="truncate text-xs font-semibold text-foreground">
                      {displayName}
                    </p>
                    {user?.email ? (
                      <p className="truncate text-[11px] text-muted-foreground">
                        {user.email}
                      </p>
                    ) : null}
                  </div>
                  <div className="p-1">
                    <Link
                      href="/settings"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded px-2.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                    >
                      <Settings className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Settings</span>
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        void signOut();
                      }}
                      className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                    >
                      <LogOut className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </>
  );
}
