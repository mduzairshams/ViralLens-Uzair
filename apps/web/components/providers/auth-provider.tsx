"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import type { UserProfile } from "@virallens/shared";
import { ApiClientError, fetchCurrentUserProfile } from "@/lib/api";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  isLoading: boolean;
  isConfigured: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | undefined>(
  undefined
);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = React.useState<User | null>(null);
  const [profile, setProfile] = React.useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isConfigured, setIsConfigured] = React.useState(true);

  const loadBackendProfile = React.useCallback(async () => {
    try {
      const response = await fetchCurrentUserProfile();
      setProfile(response.user);
    } catch (err) {
      // Backend may be offline or session expired; preserve an offline
      // session, but clear and sign out a session rejected with 401.
      if (err instanceof ApiClientError && err.status === 401) {
        setProfile(null);
        const supabase = createSupabaseBrowserClient();
        if (supabase) {
          await supabase.auth.signOut();
        }
      }
    }
  }, []);

  React.useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setIsConfigured(false);
      setIsLoading(false);
      return;
    }

    let isMounted = true;

    const initAuth = async () => {
      try {
        const {
          data: { user: currentUser },
        } = await supabase.auth.getUser();

        if (!isMounted) return;

        setUser(currentUser);
        if (currentUser) {
          void loadBackendProfile();
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;

      const nextUser = session?.user ?? null;
      setUser(nextUser);

      if (event === "SIGNED_OUT") {
        setProfile(null);
        router.push("/login");
        router.refresh();
        return;
      }

      if (nextUser) {
        void loadBackendProfile();
      } else {
        setProfile(null);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [loadBackendProfile, router]);

  const signOut = React.useCallback(async () => {
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setProfile(null);
    router.push("/login");
    router.refresh();
  }, [router]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      isLoading,
      isConfigured,
      signOut,
      refreshProfile: loadBackendProfile,
    }),
    [user, profile, isLoading, isConfigured, signOut, loadBackendProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
