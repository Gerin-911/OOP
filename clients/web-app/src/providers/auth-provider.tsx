"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  isApiError,
  type AuthTokens,
  type UserProfile,
} from "@livingdocs/shared";
import { services } from "@/lib/api-client";
import {
  clearActiveWorkspace as clearStoredActiveWorkspace,
  clearAuthSession,
  getAccessToken,
  getActiveWorkspaceId,
  getActiveWorkspaceSnapshot,
  saveActiveWorkspace,
  saveAuthTokens,
  subscribeAuthStorage,
  type WorkspaceSnapshot,
} from "@/lib/auth-storage";

export interface AuthContextValue {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isLoggingOut: boolean;
  activeWorkspaceId: string | null;
  activeWorkspace: WorkspaceSnapshot | null;
  setActiveWorkspace: (workspace: WorkspaceSnapshot) => void;
  clearActiveWorkspace: () => void;
  refreshUser: () => Promise<UserProfile | null>;
  loginWithTokens: (tokens: AuthTokens) => Promise<UserProfile>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoggingOut, setIsLoggingOut] = useState<boolean>(false);
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | null>(
    null
  );
  const [activeWorkspace, setActiveWorkspaceState] =
    useState<WorkspaceSnapshot | null>(null);

  const syncWorkspaceFromStorage = useCallback(() => {
    setActiveWorkspaceIdState(getActiveWorkspaceId());
    setActiveWorkspaceState(getActiveWorkspaceSnapshot());
  }, []);

  const refreshUser = useCallback(async (): Promise<UserProfile | null> => {
    const token = getAccessToken();
    if (!token) {
      clearAuthSession();
      setUser(null);
      return null;
    }

    try {
      const response = await services.auth.getMe();
      setUser(response.data);
      return response.data;
    } catch (error: unknown) {
      if (isApiError(error) && error.status === 401) {
        clearAuthSession();
        setUser(null);
        return null;
      }
      clearAuthSession();
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      syncWorkspaceFromStorage();
      const token = getAccessToken();

      if (!token) {
        clearAuthSession();
        if (active) {
          setUser(null);
          setIsLoading(false);
        }
        return;
      }

      try {
        const response = await services.auth.getMe();
        if (active) {
          setUser(response.data);
        }
      } catch {
        clearAuthSession();
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void bootstrapSession();

    const unsubscribe = subscribeAuthStorage(() => {
      if (!active) {
        return;
      }
      syncWorkspaceFromStorage();
      if (!getAccessToken()) {
        setUser(null);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [syncWorkspaceFromStorage]);

  const setActiveWorkspace = useCallback((workspace: WorkspaceSnapshot) => {
    saveActiveWorkspace(workspace);
    setActiveWorkspaceIdState(workspace.id);
    setActiveWorkspaceState(workspace);
  }, []);

  const clearActiveWorkspace = useCallback(() => {
    clearStoredActiveWorkspace();
    setActiveWorkspaceIdState(null);
    setActiveWorkspaceState(null);
  }, []);

  const loginWithTokens = useCallback(
    async (tokens: AuthTokens): Promise<UserProfile> => {
      saveAuthTokens(tokens);
      setUser(tokens.user);
      syncWorkspaceFromStorage();

      try {
        const meResponse = await services.auth.getMe();
        setUser(meResponse.data);
        return meResponse.data;
      } catch (error: unknown) {
        if (isApiError(error) && error.status === 401) {
          clearAuthSession();
          setUser(null);
          throw error;
        }
        return tokens.user;
      }
    },
    [syncWorkspaceFromStorage]
  );

  const logout = useCallback(() => {
    setIsLoggingOut(true);
    clearAuthSession();
    queryClient.clear();
    setUser(null);
    setActiveWorkspaceIdState(null);
    setActiveWorkspaceState(null);
    if (typeof window !== "undefined") {
      window.location.replace("/login");
      return;
    }
    router.replace("/login");
  }, [queryClient, router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      isLoggingOut,
      activeWorkspaceId,
      activeWorkspace,
      setActiveWorkspace,
      clearActiveWorkspace,
      refreshUser,
      loginWithTokens,
      logout,
    }),
    [
      user,
      isLoading,
      isLoggingOut,
      activeWorkspaceId,
      activeWorkspace,
      setActiveWorkspace,
      clearActiveWorkspace,
      refreshUser,
      loginWithTokens,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
