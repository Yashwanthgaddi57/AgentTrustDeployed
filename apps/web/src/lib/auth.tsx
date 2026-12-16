"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { ApiError, api, clearSession, getOrgId, setOrgId } from "@/lib/api";
import type { Organization, User } from "@/lib/types";

interface AuthState {
  user: User | null;
  organizations: Organization[];
  orgId: string | null;
  loading: boolean;
  error: string | null;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName: string) => Promise<void>;
  demoLogin: () => Promise<void>;
  logout: () => Promise<void>;
  switchOrg: (orgId: string) => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<AuthState>({
    user: null,
    organizations: [],
    orgId: null,
    loading: true,
    error: null,
  });

  const load = useCallback(async () => {
    try {
      const me = await api<{ user: User; memberships: { org_id: string; role: string }[] }>(
        "/api/v1/auth/me",
        { redirectOnAuthError: false },
      );
      const orgs = await api<{ organizations: Organization[] }>("/api/v1/organizations", {
        redirectOnAuthError: false,
      });
      let orgId = getOrgId();
      if (!orgId || !orgs.organizations.some((org) => org.id === orgId)) {
        orgId = orgs.organizations[0]?.id ?? null;
        if (orgId) setOrgId(orgId);
      }
      setState({
        user: me.user,
        organizations: orgs.organizations,
        orgId,
        loading: false,
        error: null,
      });
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        clearSession();
      }
      setState({
        user: null,
        organizations: [],
        orgId: null,
        loading: false,
        error: error instanceof ApiError && error.status === 401 ? null : error instanceof Error ? error.message : "Could not load session.",
      });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const finishLogin = useCallback(async () => {
    const orgs = await api<{ organizations: Organization[] }>("/api/v1/organizations", {
      redirectOnAuthError: false,
    });
    const orgId = orgs.organizations[0]?.id ?? null;
    if (orgId) setOrgId(orgId);
    const me = await api<{ user: User }>("/api/v1/auth/me", { redirectOnAuthError: false });
    setState({
      user: me.user,
      organizations: orgs.organizations,
      orgId,
      loading: false,
      error: null,
    });
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      await api("/api/v1/auth/login", {
        method: "POST",
        body: { email, password },
        auth: false,
        orgScoped: false,
      });
      await finishLogin();
      router.push("/dashboard");
    },
    [finishLogin, router],
  );

  const register = useCallback(
    async (email: string, password: string, fullName: string) => {
      await api("/api/v1/auth/register", {
        method: "POST",
        body: { email, password, full_name: fullName },
        auth: false,
        orgScoped: false,
      });
      await finishLogin();
      router.push("/onboarding");
    },
    [finishLogin, router],
  );

  const demoLogin = useCallback(async () => {
    await api("/api/v1/auth/demo-login", {
      method: "POST",
      auth: false,
      orgScoped: false,
    });
    await finishLogin();
    router.push("/dashboard");
  }, [finishLogin, router]);

  const logout = useCallback(async () => {
    try {
      await api("/api/v1/auth/logout", { method: "POST", auth: false, orgScoped: false });
    } catch {
      // Even if the API is unreachable, clear local state and return to login.
    }
    clearSession();
    setState({ user: null, organizations: [], orgId: null, loading: false, error: null });
    router.push("/login");
  }, [router]);

  const switchOrg = useCallback(
    (orgId: string) => {
      setOrgId(orgId);
      setState((prev) => ({ ...prev, orgId }));
      router.refresh();
    },
    [router],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, register, demoLogin, logout, switchOrg, refresh: load }),
    [state, login, register, demoLogin, logout, switchOrg, load],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-muted border-t-primary" />
      </div>
    );
  }
  if (!user) return null;
  return <>{children}</>;
}
