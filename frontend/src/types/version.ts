import type { ChangeTrigger, Role, VersionDiffHunkType } from "./enums";

export interface DocumentVersion {
  version: number;
  content: string;
  changedByRole: Role;
  changedBy?: string | null;
  changedByName?: string | null;
  trigger: ChangeTrigger;
  commitHash?: string | null;
  pullRequestNumber?: number | null;
  note?: string | null;
  createdAt: string;
}

export interface VersionDiffHunk {
  type?: VersionDiffHunkType;
  lineFrom?: number | null;
  lineTo?: number | null;
  text?: string;
}

export interface VersionDiff {
  from: number;
  to: number;
  hunks: VersionDiffHunk[];
}

export interface ListDocumentVersionsParams {
  role?: Role;
}

export interface DiffDocumentVersionsParams {
  from: number;
  to: number;
}

export interface RollbackRequest {
  targetVersion: number;
  reason?: string;
}
