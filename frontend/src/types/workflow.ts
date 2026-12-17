import type { ReviewDecision, Role } from "./enums";

export interface ReviewDecisionRequest {
  comment?: string;
}

export interface RejectRequest {
  comment: string;
}

export interface ReviewRecord {
  id: string;
  documentId: string;
  version: number;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: Role;
  decision: ReviewDecision;
  comment?: string | null;
  createdAt: string;
}
