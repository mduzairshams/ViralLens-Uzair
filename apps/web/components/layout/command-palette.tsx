"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Search,
  Settings,
  Upload,
} from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { cn } from "@/lib/utils";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface CommandAction {
  id: string;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const { signOut } = useAuth();
  const [query, setQuery] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      } else if (event.key === "Escape" && open) {
        onOpenChange(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  React.useEffect(() => {
    if (open) {
      setQuery("");
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const actions = React.useMemo<CommandAction[]>(
    () => [
      {
        id: "nav-overview",
        label: "Go to Overview",
        hint: "Workspace home",
        icon: LayoutGrid,
        run: () => {
          onOpenChange(false);
          router.push("/");
        },
      },
      {
        id: "nav-documents",
        label: "Go to Documents",
        hint: "PDF archive",
        icon: FileText,
        run: () => {
          onOpenChange(false);
          router.push("/documents");
        },
      },
      {
        id: "action-upload",
        label: "Upload a PDF document",
        hint: "Open archive",
        icon: Upload,
        run: () => {
          onOpenChange(false);
          router.push("/documents");
        },
      },
      {
        id: "nav-chat",
        label: "Open Chat workspace",
        hint: "Ask grounded questions",
        icon: MessageSquare,
        run: () => {
          onOpenChange(false);
          router.push("/chat");
        },
      },
      {
        id: "nav-settings",
        label: "Go to Settings",
        hint: "Account & system status",
        icon: Settings,
        run: () => {
          onOpenChange(false);
          router.push("/settings");
        },
      },
      {
        id: "action-signout",
        label: "Sign out",
        hint: "End session",
        icon: LogOut,
        run: () => {
          onOpenChange(false);
          void signOut();
        },
      },
    ],
    [onOpenChange, router, signOut]
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q)
    );
  }, [actions, query]);

  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#111111]/35 px-4 pt-20"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-md border border-border bg-card shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or jump to a page…"
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto p-1.5">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              No matching commands.
            </p>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.run}
                  className={cn(
                    "flex w-full items-center justify-between rounded px-3 py-2 text-left text-xs transition-colors hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none"
                  )}
                >
                  <span className="flex items-center gap-2.5 font-medium text-foreground">
                    <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{item.label}</span>
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {item.hint}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
