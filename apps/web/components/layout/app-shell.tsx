"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, LayoutGrid, MessageSquare, Settings } from "lucide-react";
import { TopNav } from "@/components/layout/top-nav";
import { cn } from "@/lib/utils";

const MOBILE_NAV_ITEMS = [
  { title: "Overview", href: "/", icon: LayoutGrid },
  { title: "Documents", href: "/documents", icon: FileText },
  { title: "Chat", href: "/chat", icon: MessageSquare },
  { title: "Settings", href: "/settings", icon: Settings },
] as const;

interface AppShellProps {
  title?: string;
  subtitle?: string;
  fullWidth?: boolean;
  children: React.ReactNode;
}

export function AppShell({
  fullWidth = false,
  children,
}: AppShellProps) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <TopNav />

      <main
        className={cn(
          "flex-1 pb-20 md:pb-10",
          fullWidth
            ? "mx-auto w-full max-w-7xl px-4 py-4 sm:px-6 lg:px-8"
            : "mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8"
        )}
      >
        {children}
      </main>

      {/* Independent mobile bottom navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid h-14 grid-cols-4 border-t border-border bg-card md:hidden"
      >
        {MOBILE_NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;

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
              <span>{item.title}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
