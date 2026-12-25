import { QueryClient } from "@tanstack/react-query";
import { isMockMode } from "./env";

/**
 * Creates a TanStack QueryClient configured for LivingDocs.
 */
export function createLivingDocsQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

/**
 * Subscribes a QueryClient to MockActorProvider changes in Mock Mode so switching
 * roles never leaks cached data from a previous role/actor.
 * Returns an unsubscribe callback.
 */
export async function bindMockActorCacheReset(
  queryClient: QueryClient
): Promise<() => void> {
  if (!isMockMode()) {
    return () => {};
  }

  const { subscribeMockActor } = await import("@/mocks/mock-actor");
  return subscribeMockActor(() => {
    queryClient.clear();
  });
}
