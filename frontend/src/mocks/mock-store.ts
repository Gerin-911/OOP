import { ApiError } from "@/lib/api-error";
import type {
  ApiSuccessResponse,
  CreateDocumentRequest,
  DiffDocumentVersionsParams,
  Document,
  DocumentVersion,
  DriftSeverity,
  ListDocumentsParams,
  ListDocumentVersionsParams,
  ListTemplatesParams,
  PageMeta,
  RejectRequest,
  ReviewDecisionRequest,
  ReviewRecord,
  RollbackRequest,
  Template,
  UpdateDocumentRequest,
  VersionDiff,
} from "@/types";
import { computeVersionDiff } from "./diff";
import { requireMockActor } from "./mock-actor";
import { createSeedSnapshot, type SeedSnapshot } from "./seed-data";

const DEFAULT_PAGE = 1;
const DEFAULT_SIZE = 20;
const MAX_SIZE = 100;
const DEFAULT_SORT = "updatedAt,desc";

const SEVERITY_RANK: Record<DriftSeverity, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4,
};

let store: SeedSnapshot = createSeedSnapshot();

function clone<T>(value: T): T {
  return structuredClone(value);
}

function generateUuid(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const rand = Math.floor(Math.random() * 16);
    const value = char === "x" ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

function nowIso(): string {
  return new Date().toISOString();
}

function findDocumentOrThrow(id: string): Document {
  const doc = store.documents.find((item) => item.id === id);
  if (!doc) {
    throw new ApiError({
      status: 404,
      code: "DOC_NOT_FOUND",
      message: "Khong tim thay tai lieu",
      details: [],
    });
  }
  return doc;
}

function stripCodeDiffForList(doc: Document): Document {
  const copy = clone(doc);
  if (copy.groundingEvidence) {
    copy.groundingEvidence = copy.groundingEvidence.map((item) => {
      const { codeDiff: _omitted, ...rest } = item;
      void _omitted;
      return rest;
    });
  }
  return copy;
}

function compareNullableStrings(
  a: string | null | undefined,
  b: string | null | undefined
): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;
  return a.localeCompare(b);
}

function compareDocuments(a: Document, b: Document, sortSpec: string): number {
  const [rawField, rawDir] = sortSpec.split(",");
  const field = (rawField ?? "updatedAt").trim();
  const direction = (rawDir ?? "desc").trim().toLowerCase() === "asc" ? 1 : -1;

  let base = 0;
  switch (field) {
    case "createdAt":
      base = compareNullableStrings(a.createdAt, b.createdAt);
      break;
    case "submittedAt":
      base = compareNullableStrings(a.submittedAt, b.submittedAt);
      break;
    case "publishedAt":
      base = compareNullableStrings(a.publishedAt, b.publishedAt);
      break;
    case "title":
      base = a.title.localeCompare(b.title);
      break;
    case "status":
      base = a.status.localeCompare(b.status);
      break;
    case "currentVersion":
      base = a.currentVersion - b.currentVersion;
      break;
    case "driftSeverity": {
      const rankA = a.driftSeverity ? SEVERITY_RANK[a.driftSeverity] : 0;
      const rankB = b.driftSeverity ? SEVERITY_RANK[b.driftSeverity] : 0;
      base = rankA - rankB;
      break;
    }
    case "updatedAt":
    default:
      base = compareNullableStrings(a.updatedAt, b.updatedAt);
      break;
  }

  return base * direction;
}

/**
 * Resets the in-memory Mock Store back to initial seed data.
 */
export function resetMockStore(): void {
  store = createSeedSnapshot();
}

export const mockStore = {
  // 1. listDocuments — GET /documents
  listDocuments(
    params?: ListDocumentsParams
  ): ApiSuccessResponse<Document[]> {
    requireMockActor();

    const page = params?.page ?? DEFAULT_PAGE;
    const size = params?.size ?? DEFAULT_SIZE;

    if (!Number.isInteger(page) || page < 1) {
      throw new ApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Tham so page phai la so nguyen >= 1",
        details: [{ field: "page", message: "Minimum is 1" }],
      });
    }

    if (!Number.isInteger(size) || size < 1 || size > MAX_SIZE) {
      throw new ApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: `Tham so size phai la so nguyen tu 1 den ${MAX_SIZE}`,
        details: [{ field: "size", message: `Must be between 1 and ${MAX_SIZE}` }],
      });
    }

    let submittedFromMs: number | null = null;
    if (params?.submittedFrom) {
      submittedFromMs = Date.parse(params.submittedFrom);
      if (Number.isNaN(submittedFromMs)) {
        throw new ApiError({
          status: 400,
          code: "VALIDATION_ERROR",
          message: "submittedFrom khong dung dinh dang ISO 8601",
          details: [{ field: "submittedFrom", message: "Invalid ISO 8601 date-time" }],
        });
      }
    }

    let submittedToMs: number | null = null;
    if (params?.submittedTo) {
      submittedToMs = Date.parse(params.submittedTo);
      if (Number.isNaN(submittedToMs)) {
        throw new ApiError({
          status: 400,
          code: "VALIDATION_ERROR",
          message: "submittedTo khong dung dinh dang ISO 8601",
          details: [{ field: "submittedTo", message: "Invalid ISO 8601 date-time" }],
        });
      }
    }

    const keyword = params?.keyword?.trim().toLowerCase();

    const filtered = store.documents.filter((doc) => {
      if (params?.repositoryId && doc.repositoryId !== params.repositoryId) {
        return false;
      }
      if (params?.status && doc.status !== params.status) {
        return false;
      }
      if (params?.type && doc.type !== params.type) {
        return false;
      }
      if (params?.severity && doc.driftSeverity !== params.severity) {
        return false;
      }
      if (params?.templateId && doc.templateId !== params.templateId) {
        return false;
      }
      if (params?.driftStatus && doc.driftStatus !== params.driftStatus) {
        return false;
      }
      if (keyword) {
        const searchable =
          `${doc.title} ${doc.content} ${doc.ownerName}`.toLowerCase();
        if (!searchable.includes(keyword)) {
          return false;
        }
      }
      if (submittedFromMs !== null || submittedToMs !== null) {
        if (!doc.submittedAt) {
          return false;
        }
        const submittedMs = Date.parse(doc.submittedAt);
        if (submittedFromMs !== null && submittedMs < submittedFromMs) {
          return false;
        }
        if (submittedToMs !== null && submittedMs > submittedToMs) {
          return false;
        }
      }
      return true;
    });

    const sortSpec = params?.sort?.trim() || DEFAULT_SORT;
    const sorted = [...filtered].sort((a, b) => compareDocuments(a, b, sortSpec));

    const total = sorted.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / size);
    const startIndex = (page - 1) * size;
    const paged = sorted
      .slice(startIndex, startIndex + size)
      .map(stripCodeDiffForList);

    const meta: PageMeta = {
      page,
      size,
      total,
      totalPages,
    };

    return {
      success: true,
      data: paged,
      meta,
    };
  },

  // 2. createDocument — POST /documents
  createDocument(
    payload: CreateDocumentRequest
  ): ApiSuccessResponse<Document> {
    const actor = requireMockActor();

    if (actor.role !== "DEVELOPER" && actor.role !== "TECH_LEAD") {
      throw new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Chi DEVELOPER hoac TECH_LEAD moi duoc tao ban nhap tai lieu",
        details: [],
      });
    }

    const title = payload.title?.trim() ?? "";
    if (title.length === 0 || title.length > 255) {
      throw new ApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Tieu de tai lieu khong hop le",
        details: [
          {
            field: "title",
            message: "Khong duoc de trong va toi da 255 ky tu",
          },
        ],
      });
    }

    const template = store.templates.find((t) => t.id === payload.templateId);
    if (!template) {
      throw new ApiError({
        status: 422,
        code: "TEMPLATE_NOT_FOUND",
        message: "Template khong ton tai",
        details: [{ field: "templateId", message: "Khong tim thay template" }],
      });
    }

    const timestamp = nowIso();
    const docId = generateUuid();
    const content = payload.content ?? "";

    const newDoc: Document = {
      id: docId,
      repositoryId: payload.repositoryId,
      collectionId: null,
      templateId: payload.templateId,
      type: payload.type,
      title,
      content,
      status: "DRAFT",
      currentVersion: 1,
      driftType: null,
      driftSeverity: null,
      confidenceScore: null,
      groundingEvidence: [],
      ownerId: actor.id,
      ownerName: actor.name,
      createdBy: actor.id,
      createdByName: actor.name,
      createdByRole: actor.role,
      createdAt: timestamp,
      updatedAt: timestamp,
      publishedAt: null,
      submittedAt: null,
      driftStatus: null,
    };

    const initialVersion: DocumentVersion = {
      version: 1,
      content,
      changedByRole: actor.role,
      changedBy: actor.id,
      changedByName: actor.name,
      trigger: "MANUAL",
      commitHash: null,
      pullRequestNumber: null,
      note: "Tao ban nhap ban dau",
      createdAt: timestamp,
    };

    store.documents.unshift(newDoc);
    store.versionsByDocId[docId] = [initialVersion];
    store.reviewsByDocId[docId] = [];

    return {
      success: true,
      data: clone(newDoc),
    };
  },

  // 3. getDocument — GET /documents/{id}
  getDocument(id: string): ApiSuccessResponse<Document> {
    requireMockActor();
    const doc = findDocumentOrThrow(id);
    return {
      success: true,
      data: clone(doc),
    };
  },

  // 4. updateDocument — PUT /documents/{id}
  updateDocument(
    id: string,
    payload: UpdateDocumentRequest
  ): ApiSuccessResponse<Document> {
    const actor = requireMockActor();
    const doc = findDocumentOrThrow(id);

    if (doc.status === "REJECTED") {
      throw new ApiError({
        status: 409,
        code: "INVALID_STATUS_TRANSITION",
        message: "Tai lieu REJECTED phai goi /revise truoc de ve DRAFT",
        details: [],
      });
    }

    if (doc.status === "DRAFT") {
      if (doc.ownerId !== actor.id) {
        throw new ApiError({
          status: 403,
          code: "FORBIDDEN",
          message: "Chi chu so huu moi duoc sua tai lieu o trang thai DRAFT",
          details: [],
        });
      }
    } else if (doc.status === "IN_REVIEW") {
      if (actor.role !== "STAFF") {
        throw new ApiError({
          status: 403,
          code: "FORBIDDEN",
          message: "Chi STAFF duoc sua nho tai lieu khi dang IN_REVIEW",
          details: [],
        });
      }
    } else {
      throw new ApiError({
        status: 409,
        code: "INVALID_STATUS_TRANSITION",
        message: `Khong the sua tai lieu o trang thai ${doc.status}`,
        details: [],
      });
    }

    if (payload.title !== undefined) {
      const trimmedTitle = payload.title.trim();
      if (trimmedTitle.length === 0 || trimmedTitle.length > 255) {
        throw new ApiError({
          status: 400,
          code: "VALIDATION_ERROR",
          message: "Tieu de tai lieu khong hop le",
          details: [
            {
              field: "title",
              message: "Khong duoc de trong va toi da 255 ky tu",
            },
          ],
        });
      }
    }

    const timestamp = nowIso();
    const nextTitle =
      payload.title !== undefined ? payload.title.trim() : doc.title;
    const nextContent =
      payload.content !== undefined ? payload.content : doc.content;
    const nextVersion = doc.currentVersion + 1;

    const newVersion: DocumentVersion = {
      version: nextVersion,
      content: nextContent,
      changedByRole: actor.role,
      changedBy: actor.id,
      changedByName: actor.name,
      trigger: doc.status === "IN_REVIEW" ? "REVIEW_ACTION" : "MANUAL",
      commitHash: null,
      pullRequestNumber: null,
      note: payload.note ?? null,
      createdAt: timestamp,
    };

    doc.title = nextTitle;
    doc.content = nextContent;
    doc.currentVersion = nextVersion;
    doc.updatedAt = timestamp;

    if (!store.versionsByDocId[doc.id]) {
      store.versionsByDocId[doc.id] = [];
    }
    store.versionsByDocId[doc.id].push(newVersion);

    return {
      success: true,
      data: clone(doc),
    };
  },

  // 5. deleteDocument — DELETE /documents/{id}
  deleteDocument(id: string): void {
    const actor = requireMockActor();
    const doc = findDocumentOrThrow(id);

    // TODO(TV3): Confirm TECH_LEAD permission for deleteDocument.
    // TV3 message specifies owner-only, while OpenAPI YAML mentions owner or TECH_LEAD.
    // Temporarily enforcing owner-only in Mock Mode pending team confirmation.
    if (doc.ownerId !== actor.id) {
      throw new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Chi chu so huu tai lieu moi duoc xoa ban nhap",
        details: [],
      });
    }

    if (doc.status !== "DRAFT") {
      throw new ApiError({
        status: 409,
        code: "INVALID_STATUS_TRANSITION",
        message: "Chi duoc xoa tai lieu khi o trang thai DRAFT",
        details: [],
      });
    }

    store.documents = store.documents.filter((item) => item.id !== id);
    delete store.versionsByDocId[id];
    delete store.reviewsByDocId[id];
  },

  // 6. dismissDrift — POST /documents/{id}/drift/dismiss
  dismissDrift(
    id: string,
    _payload?: ReviewDecisionRequest
  ): ApiSuccessResponse<Document> {
    void _payload;
    const actor = requireMockActor();

    if (actor.role !== "DEVELOPER" && actor.role !== "TECH_LEAD") {
      throw new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Chi DEVELOPER hoac TECH_LEAD moi duoc bo qua canh bao drift",
        details: [],
      });
    }

    const doc = findDocumentOrThrow(id);

    if (doc.driftStatus !== "OPEN") {
      throw new ApiError({
        status: 409,
        code: "INVALID_STATUS_TRANSITION",
        message: "Chi co the bo qua canh bao drift khi driftStatus la OPEN",
        details: [],
      });
    }

    doc.driftStatus = "DISMISSED";
    doc.updatedAt = nowIso();

    return {
      success: true,
      data: clone(doc),
    };
  },

  // 7. submitDocument — POST /documents/{id}/submit
  submitDocument(id: string): ApiSuccessResponse<Document> {
    const actor = requireMockActor();

    // TODO(TV3): Clarify submitDocument permission for documents created by TECH_LEAD.
    // Temporarily following OpenAPI endpoint specification (Role: DEVELOPER).
    if (actor.role !== "DEVELOPER") {
      throw new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Chi DEVELOPER moi duoc nop tai lieu",
        details: [],
      });
    }

    const doc = findDocumentOrThrow(id);

    if (doc.ownerId !== actor.id) {
      throw new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Chi chu so huu tai lieu moi duoc nop tai lieu",
        details: [],
      });
    }

    if (doc.status !== "DRAFT") {
      throw new ApiError({
        status: 409,
        code: "INVALID_STATUS_TRANSITION",
        message: `Khong the chuyen tu ${doc.status} sang IN_REVIEW`,
        details: [],
      });
    }

    const timestamp = nowIso();
    doc.status = "IN_REVIEW";
    doc.submittedAt = timestamp;
    doc.updatedAt = timestamp;

    return {
      success: true,
      data: clone(doc),
    };
  },

  // 8. reviseDocument — POST /documents/{id}/revise
  reviseDocument(id: string): ApiSuccessResponse<Document> {
    const actor = requireMockActor();

    if (actor.role !== "DEVELOPER") {
      throw new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Chi DEVELOPER chu so huu moi duoc mo lai tai lieu bi tu choi",
        details: [],
      });
    }

    const doc = findDocumentOrThrow(id);

    if (doc.ownerId !== actor.id) {
      throw new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Chi chu so huu tai lieu moi duoc goi revise",
        details: [],
      });
    }

    if (doc.status !== "REJECTED") {
      throw new ApiError({
        status: 409,
        code: "INVALID_STATUS_TRANSITION",
        message: `Khong the mo lai tai lieu tu trang thai ${doc.status}`,
        details: [],
      });
    }

    doc.status = "DRAFT";
    doc.updatedAt = nowIso();

    return {
      success: true,
      data: clone(doc),
    };
  },

  // 9. staffApproveDocument — POST /documents/{id}/review/approve
  staffApproveDocument(
    id: string,
    payload?: ReviewDecisionRequest
  ): ApiSuccessResponse<Document> {
    const actor = requireMockActor();

    if (actor.role !== "STAFF") {
      throw new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Chi STAFF moi duoc duyet cap 1",
        details: [],
      });
    }

    const doc = findDocumentOrThrow(id);

    if (doc.status !== "IN_REVIEW") {
      throw new ApiError({
        status: 409,
        code: "INVALID_STATUS_TRANSITION",
        message: `Khong the chuyen tu ${doc.status} sang PENDING_APPROVAL`,
        details: [],
      });
    }

    const timestamp = nowIso();
    const record: ReviewRecord = {
      id: generateUuid(),
      documentId: doc.id,
      version: doc.currentVersion,
      reviewerId: actor.id,
      reviewerName: actor.name,
      reviewerRole: actor.role,
      decision: "APPROVED",
      comment: payload?.comment?.trim() ? payload.comment.trim() : null,
      createdAt: timestamp,
    };

    doc.status = "PENDING_APPROVAL";
    doc.updatedAt = timestamp;
    if (!store.reviewsByDocId[doc.id]) {
      store.reviewsByDocId[doc.id] = [];
    }
    store.reviewsByDocId[doc.id].push(record);

    return {
      success: true,
      data: clone(doc),
    };
  },

  // 10. staffRejectDocument — POST /documents/{id}/review/reject
  staffRejectDocument(
    id: string,
    payload: RejectRequest
  ): ApiSuccessResponse<Document> {
    const actor = requireMockActor();

    if (actor.role !== "STAFF") {
      throw new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Chi STAFF moi duoc tu choi tai lieu dang IN_REVIEW",
        details: [],
      });
    }

    const doc = findDocumentOrThrow(id);

    if (doc.status !== "IN_REVIEW") {
      throw new ApiError({
        status: 409,
        code: "INVALID_STATUS_TRANSITION",
        message: `Khong the tu choi tai lieu o trang thai ${doc.status}`,
        details: [],
      });
    }

    const comment =
      typeof payload?.comment === "string" ? payload.comment.trim() : "";
    if (comment.length === 0) {
      throw new ApiError({
        status: 422,
        code: "COMMENT_REQUIRED",
        message: "Bat buoc nhap ly do tu choi",
        details: [{ field: "comment", message: "Khong duoc de trong" }],
      });
    }

    const timestamp = nowIso();
    const record: ReviewRecord = {
      id: generateUuid(),
      documentId: doc.id,
      version: doc.currentVersion,
      reviewerId: actor.id,
      reviewerName: actor.name,
      reviewerRole: actor.role,
      decision: "REJECTED",
      comment,
      createdAt: timestamp,
    };

    doc.status = "REJECTED";
    doc.updatedAt = timestamp;
    if (!store.reviewsByDocId[doc.id]) {
      store.reviewsByDocId[doc.id] = [];
    }
    store.reviewsByDocId[doc.id].push(record);

    return {
      success: true,
      data: clone(doc),
    };
  },

  // 11. managerApproveDocument — POST /documents/{id}/approve
  managerApproveDocument(
    id: string,
    payload?: ReviewDecisionRequest
  ): ApiSuccessResponse<Document> {
    const actor = requireMockActor();

    if (actor.role !== "MANAGER") {
      throw new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Chi MANAGER moi duoc phe duyet cuoi",
        details: [],
      });
    }

    const doc = findDocumentOrThrow(id);

    if (doc.status !== "PENDING_APPROVAL") {
      throw new ApiError({
        status: 409,
        code: "INVALID_STATUS_TRANSITION",
        message: `Khong the chuyen tu ${doc.status} sang APPROVED`,
        details: [],
      });
    }

    const timestamp = nowIso();
    const record: ReviewRecord = {
      id: generateUuid(),
      documentId: doc.id,
      version: doc.currentVersion,
      reviewerId: actor.id,
      reviewerName: actor.name,
      reviewerRole: actor.role,
      decision: "APPROVED",
      comment: payload?.comment?.trim() ? payload.comment.trim() : null,
      createdAt: timestamp,
    };

    doc.status = "APPROVED";
    doc.updatedAt = timestamp;
    if (!store.reviewsByDocId[doc.id]) {
      store.reviewsByDocId[doc.id] = [];
    }
    store.reviewsByDocId[doc.id].push(record);

    return {
      success: true,
      data: clone(doc),
    };
  },

  // 12. managerRejectDocument — POST /documents/{id}/reject
  managerRejectDocument(
    id: string,
    payload: RejectRequest
  ): ApiSuccessResponse<Document> {
    const actor = requireMockActor();

    if (actor.role !== "MANAGER") {
      throw new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Chi MANAGER moi duoc tu choi tai lieu dang PENDING_APPROVAL",
        details: [],
      });
    }

    const doc = findDocumentOrThrow(id);

    if (doc.status !== "PENDING_APPROVAL") {
      throw new ApiError({
        status: 409,
        code: "INVALID_STATUS_TRANSITION",
        message: `Khong the tu choi tai lieu o trang thai ${doc.status}`,
        details: [],
      });
    }

    const comment =
      typeof payload?.comment === "string" ? payload.comment.trim() : "";
    if (comment.length === 0) {
      throw new ApiError({
        status: 422,
        code: "COMMENT_REQUIRED",
        message: "Bat buoc nhap ly do tu choi",
        details: [{ field: "comment", message: "Khong duoc de trong" }],
      });
    }

    const timestamp = nowIso();
    const record: ReviewRecord = {
      id: generateUuid(),
      documentId: doc.id,
      version: doc.currentVersion,
      reviewerId: actor.id,
      reviewerName: actor.name,
      reviewerRole: actor.role,
      decision: "REJECTED",
      comment,
      createdAt: timestamp,
    };

    doc.status = "REJECTED";
    doc.updatedAt = timestamp;
    if (!store.reviewsByDocId[doc.id]) {
      store.reviewsByDocId[doc.id] = [];
    }
    store.reviewsByDocId[doc.id].push(record);

    return {
      success: true,
      data: clone(doc),
    };
  },

  // 13. publishDocument — POST /documents/{id}/publish
  publishDocument(id: string): ApiSuccessResponse<Document> {
    const actor = requireMockActor();

    if (actor.role !== "MANAGER") {
      throw new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Chi MANAGER moi duoc xuat ban tai lieu",
        details: [],
      });
    }

    const doc = findDocumentOrThrow(id);

    if (doc.status !== "APPROVED") {
      throw new ApiError({
        status: 409,
        code: "INVALID_STATUS_TRANSITION",
        message: `Khong the chuyen tu ${doc.status} sang PUBLISHED`,
        details: [],
      });
    }

    // TODO(TV3): Condition for transitioning driftStatus to RESOLVED is not yet defined.
    // Do not implicitly mutate driftStatus here until contract specifies it.
    const timestamp = nowIso();
    doc.status = "PUBLISHED";
    doc.publishedAt = timestamp;
    doc.updatedAt = timestamp;

    return {
      success: true,
      data: clone(doc),
    };
  },

  // 14. listDocumentReviews — GET /documents/{id}/reviews
  listDocumentReviews(id: string): ApiSuccessResponse<ReviewRecord[]> {
    requireMockActor();
    findDocumentOrThrow(id);
    const reviews = store.reviewsByDocId[id] ?? [];
    return {
      success: true,
      data: clone(reviews),
    };
  },

  // 15. listDocumentVersions — GET /documents/{id}/versions
  listDocumentVersions(
    id: string,
    params?: ListDocumentVersionsParams
  ): ApiSuccessResponse<DocumentVersion[]> {
    requireMockActor();
    findDocumentOrThrow(id);

    const versions = store.versionsByDocId[id] ?? [];
    const filtered = params?.role
      ? versions.filter((v) => v.changedByRole === params.role)
      : versions;

    return {
      success: true,
      data: clone(filtered),
    };
  },

  // 16. diffDocumentVersions — GET /documents/{id}/versions/diff
  diffDocumentVersions(
    id: string,
    params: DiffDocumentVersionsParams
  ): ApiSuccessResponse<VersionDiff> {
    requireMockActor();
    findDocumentOrThrow(id);

    if (
      !Number.isInteger(params.from) ||
      params.from < 1 ||
      !Number.isInteger(params.to) ||
      params.to < 1
    ) {
      throw new ApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "Tham so from va to phai la so nguyen >= 1",
        details: [],
      });
    }

    const versions = store.versionsByDocId[id] ?? [];
    const fromVersion = versions.find((v) => v.version === params.from);
    const toVersion = versions.find((v) => v.version === params.to);

    if (!fromVersion || !toVersion) {
      throw new ApiError({
        status: 404,
        code: "VERSION_NOT_FOUND",
        message: "Khong tim thay phien ban tai lieu can so sanh",
        details: [],
      });
    }

    const diff = computeVersionDiff(
      fromVersion.version,
      fromVersion.content,
      toVersion.version,
      toVersion.content
    );

    return {
      success: true,
      data: diff,
    };
  },

  // 17. rollbackDocument — POST /documents/{id}/rollback
  rollbackDocument(
    id: string,
    payload: RollbackRequest
  ): ApiSuccessResponse<Document> {
    const actor = requireMockActor();

    if (actor.role !== "MANAGER" && actor.role !== "TECH_LEAD") {
      throw new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Chi MANAGER hoac TECH_LEAD moi duoc rollback tai lieu",
        details: [],
      });
    }

    const doc = findDocumentOrThrow(id);

    if (!Number.isInteger(payload.targetVersion) || payload.targetVersion < 1) {
      throw new ApiError({
        status: 400,
        code: "VALIDATION_ERROR",
        message: "targetVersion phai la so nguyen >= 1",
        details: [{ field: "targetVersion", message: "Minimum is 1" }],
      });
    }

    const versions = store.versionsByDocId[id] ?? [];
    const target = versions.find((v) => v.version === payload.targetVersion);
    if (!target) {
      throw new ApiError({
        status: 404,
        code: "VERSION_NOT_FOUND",
        message: `Khong tim thay phien ban ${payload.targetVersion}`,
        details: [],
      });
    }

    const timestamp = nowIso();
    const nextVersionNumber = doc.currentVersion + 1;
    const rollbackVersion: DocumentVersion = {
      version: nextVersionNumber,
      content: target.content,
      changedByRole: actor.role,
      changedBy: actor.id,
      changedByName: actor.name,
      trigger: "ROLLBACK",
      commitHash: null,
      pullRequestNumber: null,
      note:
        payload.reason?.trim() ||
        `Rollback ve phien ban ${payload.targetVersion}`,
      createdAt: timestamp,
    };

    // TODO(TV3): Confirm how a previously PUBLISHED version stays live while the rolled-back document is in DRAFT.
    // Following OpenAPI v0.2.0: append new version with target content and set status back to DRAFT.
    versions.push(rollbackVersion);
    store.versionsByDocId[id] = versions;
    doc.content = target.content;
    doc.currentVersion = nextVersionNumber;
    doc.status = "DRAFT";
    doc.updatedAt = timestamp;

    return {
      success: true,
      data: clone(doc),
    };
  },

  // 18. listTemplates — GET /templates
  listTemplates(params?: ListTemplatesParams): ApiSuccessResponse<Template[]> {
    requireMockActor();

    const filtered = params?.type
      ? store.templates.filter((item) => item.type === params.type)
      : store.templates;

    return {
      success: true,
      data: clone(filtered),
    };
  },

  // 19. getTemplate — GET /templates/{templateId}
  getTemplate(templateId: string): ApiSuccessResponse<Template> {
    requireMockActor();

    const template = store.templates.find((item) => item.id === templateId);
    if (!template) {
      throw new ApiError({
        status: 404,
        code: "TEMPLATE_NOT_FOUND",
        message: "Khong tim thay template",
        details: [],
      });
    }

    return {
      success: true,
      data: clone(template),
    };
  },
};
