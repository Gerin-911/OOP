import type {
  DocumentStatus,
  DocumentType,
  DriftSeverity,
  DriftStatus,
  DriftType,
  Role,
} from "./enums";

export interface GroundingEvidence {
  filePath: string;
  codeEntity?: string;
  commitHash: string;
  pullRequestNumber?: number | null;
  ticket?: string | null;
  codeDiff?: string | null;
  pullRequestUrl?: string | null;
  commitUrl?: string | null;
}

export interface Document {
  id: string;
  repositoryId: string;
  collectionId?: string | null;
  templateId: string;
  type: DocumentType;
  title: string;
  content: string;
  status: DocumentStatus;
  currentVersion: number;
  driftType?: DriftType | null;
  driftSeverity?: DriftSeverity | null;
  confidenceScore?: number | null;
  groundingEvidence?: GroundingEvidence[];
  ownerId: string;
  ownerName: string;
  createdBy: string;
  createdByName: string;
  createdByRole: Role;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string | null;
  submittedAt?: string | null;
  driftStatus?: DriftStatus | null;
}

export interface ListDocumentsParams {
  repositoryId?: string;
  status?: DocumentStatus;
  type?: DocumentType;
  severity?: DriftSeverity;
  keyword?: string;
  page?: number;
  size?: number;
  sort?: string;
  templateId?: string;
  submittedFrom?: string;
  submittedTo?: string;
  driftStatus?: DriftStatus;
}

export interface CreateDocumentRequest {
  repositoryId: string;
  templateId: string;
  type: DocumentType;
  title: string;
  content?: string;
}

export interface UpdateDocumentRequest {
  title?: string;
  content?: string;
  note?: string;
}
