"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { Role, Workspace } from "@livingdocs/shared";
import { services } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";

export interface WorkspaceContextValue {
  wsId: string;
  workspace: Workspace | null;
  workspaces: Workspace[];
  currentRole: Role | null;
  isLoading: boolean;
  isWorkspacesLoading: boolean;
  error: unknown;
  refetchWorkspace: () => Promise<unknown>;
  switchWorkspace: (target: Workspace) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const params = useParams<{ wsId: string }>();
  const wsId = typeof params?.wsId === "string" ? params.wsId : "";
  const { activeWorkspace, setActiveWorkspace } = useAuth();

  // Immediately persist the route tenant ID so cookies/storage stay aligned
  useEffect(() => {
    if (!wsId) {
      return;
    }
    if (activeWorkspace?.id !== wsId) {
      setActiveWorkspace({ id: wsId });
    }
  }, [activeWorkspace?.id, setActiveWorkspace, wsId]);

  const workspaceQuery = useQuery({
    queryKey: ["workspace", wsId],
    enabled: Boolean(wsId),
    queryFn: async () => {
      const response = await services.workspaces.getWorkspace(wsId);
      return response.data;
    },
  });

  const workspacesQuery = useQuery({
    queryKey: ["workspaces"],
    queryFn: async () => {
      const response = await services.workspaces.listWorkspaces();
      return response.data;
    },
  });

  const workspace = workspaceQuery.data ?? null;
  const workspaces = useMemo(
    () => workspacesQuery.data ?? [],
    [workspacesQuery.data]
  );

  // Sync full workspace snapshot (name, slug, planTier, role) into auth storage
  useEffect(() => {
    if (!workspace) {
      return;
    }
    if (
      activeWorkspace?.id !== workspace.id ||
      activeWorkspace?.name !== workspace.name ||
      activeWorkspace?.slug !== workspace.slug ||
      activeWorkspace?.role !== workspace.role ||
      activeWorkspace?.planTier !== workspace.planTier
    ) {
      setActiveWorkspace({
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        planTier: workspace.planTier,
        role: workspace.role,
      });
    }
  }, [
    activeWorkspace?.id,
    activeWorkspace?.name,
    activeWorkspace?.planTier,
    activeWorkspace?.role,
    activeWorkspace?.slug,
    setActiveWorkspace,
    workspace,
  ]);

  const workspaceFromList = useMemo(
    () => workspaces.find((item) => item.id === wsId) ?? null,
    [workspaces, wsId]
  );

  const currentRole: Role | null =
    workspace?.role ??
    workspaceFromList?.role ??
    (activeWorkspace?.id === wsId ? (activeWorkspace.role ?? null) : null);

  const refetchWorkspace = useCallback(async () => {
    return workspaceQuery.refetch();
  }, [workspaceQuery]);

  const switchWorkspace = useCallback(
    (target: Workspace) => {
      setActiveWorkspace({
        id: target.id,
        name: target.name,
        slug: target.slug,
        planTier: target.planTier,
        role: target.role,
      });
      router.push(`/w/${encodeURIComponent(target.id)}/dashboard`);
    },
    [router, setActiveWorkspace]
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      wsId,
      workspace,
      workspaces,
      currentRole,
      isLoading: workspaceQuery.isPending,
      isWorkspacesLoading: workspacesQuery.isPending,
      error: workspaceQuery.error,
      refetchWorkspace,
      switchWorkspace,
    }),
    [
      wsId,
      workspace,
      workspaces,
      currentRole,
      workspaceQuery.isPending,
      workspacesQuery.isPending,
      workspaceQuery.error,
      refetchWorkspace,
      switchWorkspace,
    ]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider");
  }
  return context;
}
