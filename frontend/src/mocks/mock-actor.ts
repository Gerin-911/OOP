import { ApiError } from "@/lib/api-error";
import { isUserRole, type UserRole } from "@/types";

export interface MockActor {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export type MockActorProvider = () => MockActor | null;

export type MockActorListener = (actor: MockActor | null) => void;

export const MOCK_USERS: Record<UserRole, MockActor> = {
  DEVELOPER: {
    id: "10000000-0000-4000-8000-000000000001",
    name: "Nguyen Van An",
    email: "dev.an@livingdocs.local",
    role: "DEVELOPER",
  },
  STAFF: {
    id: "10000000-0000-4000-8000-000000000002",
    name: "Tran Thi Binh",
    email: "staff.binh@livingdocs.local",
    role: "STAFF",
  },
  MANAGER: {
    id: "10000000-0000-4000-8000-000000000003",
    name: "Le Minh Cuong",
    email: "manager.cuong@livingdocs.local",
    role: "MANAGER",
  },
  TECH_LEAD: {
    id: "10000000-0000-4000-8000-000000000004",
    name: "Pham Quoc Dung",
    email: "techlead.dung@livingdocs.local",
    role: "TECH_LEAD",
  },
  ADMIN: {
    id: "10000000-0000-4000-8000-000000000005",
    name: "Hoang Thu Ha",
    email: "admin.ha@livingdocs.local",
    role: "ADMIN",
  },
};

/**
 * Secondary Developer account used to verify ownership boundaries between two Developers.
 */
export const MOCK_SECONDARY_DEVELOPER: MockActor = {
  id: "10000000-0000-4000-8000-000000000006",
  name: "Vu Duc Khanh",
  email: "dev.khanh@livingdocs.local",
  role: "DEVELOPER",
};

export const MOCK_USER_LIST: readonly MockActor[] = [
  MOCK_USERS.DEVELOPER,
  MOCK_USERS.STAFF,
  MOCK_USERS.MANAGER,
  MOCK_USERS.TECH_LEAD,
  MOCK_USERS.ADMIN,
];

let activeActor: MockActor | null = null;
let customActorProvider: MockActorProvider | null = null;
const listeners = new Set<MockActorListener>();

function isProductionServer(): boolean {
  return (
    typeof window === "undefined" && process.env.NODE_ENV === "production"
  );
}

function assertValidActor(actor: MockActor): void {
  if (!isUserRole(actor.role)) {
    throw new Error(
      `Invalid MockActor role "${String(actor.role)}". Role "AI" cannot be used as a logged-in user.`
    );
  }
}

function notifyListeners(actor: MockActor | null): void {
  for (const listener of listeners) {
    listener(actor ? { ...actor } : null);
  }
}

/**
 * Registers a pluggable provider that resolves the current Mock Actor.
 * Mirrors TokenProvider for clean integration with Role Switcher or request-scoped contexts.
 */
export function setMockActorProvider(provider: MockActorProvider | null): void {
  customActorProvider = provider;
  notifyListeners(getMockActor());
}

/**
 * Sets the active Mock Actor for Mock Mode.
 * Refuses global mutable state on production SSR to avoid cross-request leakage.
 */
export function setMockActor(actor: MockActor | null): void {
  if (isProductionServer()) {
    throw new Error(
      "Global setMockActor cannot be used on production server requests."
    );
  }

  if (actor !== null) {
    assertValidActor(actor);
    activeActor = { ...actor };
  } else {
    activeActor = null;
  }

  notifyListeners(activeActor);
}

/**
 * Convenience helper for Role Switcher to switch to the predefined user for a UserRole.
 */
export function setMockActorByRole(role: UserRole): MockActor {
  if (!isUserRole(role)) {
    throw new Error(
      `Invalid UserRole "${String(role)}". Role "AI" cannot sign in.`
    );
  }
  const preset = MOCK_USERS[role];
  setMockActor(preset);
  return { ...preset };
}

/**
 * Returns the active Mock Actor or null if none is configured.
 * Never defaults to MANAGER or ADMIN.
 */
export function getMockActor(): MockActor | null {
  if (customActorProvider) {
    const resolved = customActorProvider();
    if (!resolved) {
      return null;
    }
    assertValidActor(resolved);
    return { ...resolved };
  }

  if (isProductionServer()) {
    return null;
  }

  return activeActor ? { ...activeActor } : null;
}

/**
 * Returns the active Mock Actor or throws HTTP 401 UNAUTHORIZED when unauthenticated.
 */
export function requireMockActor(): MockActor {
  const actor = getMockActor();
  if (!actor) {
    throw new ApiError({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Chua chon Mock Actor (chua dang nhap trong Mock Mode)",
      details: [],
    });
  }
  return actor;
}

/**
 * Subscribes to Mock Actor changes (e.g. to clear/invalidate TanStack Query caches on role switch).
 */
export function subscribeMockActor(listener: MockActorListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Resets Mock Actor state and custom provider.
 */
export function resetMockActor(): void {
  activeActor = null;
  customActorProvider = null;
  notifyListeners(null);
}
