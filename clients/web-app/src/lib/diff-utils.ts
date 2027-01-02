export type DiffLineKind = "hunk" | "meta" | "added" | "removed" | "context";

export interface DiffLine {
  kind: DiffLineKind;
  oldLineNumber: number | null;
  newLineNumber: number | null;
  text: string;
}

export interface DiffResult {
  lines: DiffLine[];
  addedCount: number;
  removedCount: number;
  isUnifiedInput: boolean;
}

/**
 * Checks whether a string looks like a unified diff (`@@ -a,b +c,d @@` or `---`/`+++` diff headers).
 */
export function isUnifiedDiffText(raw: string | null | undefined): boolean {
  if (!raw || !raw.trim()) {
    return false;
  }
  const normalized = raw.replace(/\r\n/g, "\n");
  if (/^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/m.test(normalized)) {
    return true;
  }
  const hasFileHeaders = /^---\s+\S+/m.test(normalized) && /^\+\+\+\s+\S+/m.test(normalized);
  if (hasFileHeaders) {
    return true;
  }
  return false;
}

/**
 * Parses a unified diff string into structured lines with old/new line numbers.
 */
export function parseUnifiedDiff(rawDiff: string): DiffResult {
  const rawLines = rawDiff.replace(/\r\n/g, "\n").split("\n");
  const lines: DiffLine[] = [];
  let oldLine = 1;
  let newLine = 1;
  let addedCount = 0;
  let removedCount = 0;

  for (const rawLine of rawLines) {
    if (
      rawLine.startsWith("diff --git ") ||
      rawLine.startsWith("index ") ||
      rawLine.startsWith("--- ") ||
      rawLine.startsWith("+++ ")
    ) {
      lines.push({
        kind: "meta",
        oldLineNumber: null,
        newLineNumber: null,
        text: rawLine,
      });
      continue;
    }

    const hunkMatch = rawLine.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunkMatch) {
      oldLine = Number.parseInt(hunkMatch[1] ?? "1", 10);
      newLine = Number.parseInt(hunkMatch[2] ?? "1", 10);
      lines.push({
        kind: "hunk",
        oldLineNumber: null,
        newLineNumber: null,
        text: rawLine,
      });
      continue;
    }

    if (rawLine.startsWith("+")) {
      addedCount += 1;
      lines.push({
        kind: "added",
        oldLineNumber: null,
        newLineNumber: newLine,
        text: rawLine.slice(1),
      });
      newLine += 1;
      continue;
    }

    if (rawLine.startsWith("-")) {
      removedCount += 1;
      lines.push({
        kind: "removed",
        oldLineNumber: oldLine,
        newLineNumber: null,
        text: rawLine.slice(1),
      });
      oldLine += 1;
      continue;
    }

    if (rawLine.startsWith("\\ No newline")) {
      lines.push({
        kind: "meta",
        oldLineNumber: null,
        newLineNumber: null,
        text: rawLine,
      });
      continue;
    }

    const text = rawLine.startsWith(" ") ? rawLine.slice(1) : rawLine;
    lines.push({
      kind: "context",
      oldLineNumber: oldLine,
      newLineNumber: newLine,
      text,
    });
    oldLine += 1;
    newLine += 1;
  }

  return {
    lines,
    addedCount,
    removedCount,
    isUnifiedInput: true,
  };
}

/**
 * Computes a clean line-by-line LCS diff between two text snapshots.
 * Uses a safe fallback for very large files (> 450 lines per side) to stay instant on the client.
 */
export function computeLineDiff(
  oldText: string | null | undefined,
  newText: string | null | undefined
): DiffResult {
  const normalizedOld = (oldText ?? "").replace(/\r\n/g, "\n");
  const normalizedNew = (newText ?? "").replace(/\r\n/g, "\n");

  const oldLines = normalizedOld ? normalizedOld.split("\n") : [];
  const newLines = normalizedNew ? normalizedNew.split("\n") : [];

  if (oldLines.length === 0 && newLines.length === 0) {
    return { lines: [], addedCount: 0, removedCount: 0, isUnifiedInput: false };
  }

  // Brand-new document suggestion: every line is added
  if (oldLines.length === 0) {
    return {
      lines: newLines.map((text, idx) => ({
        kind: "added",
        oldLineNumber: null,
        newLineNumber: idx + 1,
        text,
      })),
      addedCount: newLines.length,
      removedCount: 0,
      isUnifiedInput: false,
    };
  }

  // Fallback for very large files to keep UI completely responsive
  if (oldLines.length * newLines.length > 200_000) {
    const lines: DiffLine[] = [];
    let oldNum = 1;
    let newNum = 1;
    let addedCount = 0;
    let removedCount = 0;
    const maxLen = Math.max(oldLines.length, newLines.length);

    for (let i = 0; i < maxLen; i += 1) {
      const a = oldLines[i];
      const b = newLines[i];
      if (a === b && a !== undefined) {
        lines.push({
          kind: "context",
          oldLineNumber: oldNum,
          newLineNumber: newNum,
          text: a,
        });
        oldNum += 1;
        newNum += 1;
      } else {
        if (a !== undefined) {
          removedCount += 1;
          lines.push({
            kind: "removed",
            oldLineNumber: oldNum,
            newLineNumber: null,
            text: a,
          });
          oldNum += 1;
        }
        if (b !== undefined) {
          addedCount += 1;
          lines.push({
            kind: "added",
            oldLineNumber: null,
            newLineNumber: newNum,
            text: b,
          });
          newNum += 1;
        }
      }
    }
    return { lines, addedCount, removedCount, isUnifiedInput: false };
  }

  // Standard LCS dynamic programming table
  const m = oldLines.length;
  const n = newLines.length;
  const dp: Int32Array[] = Array.from(
    { length: m + 1 },
    () => new Int32Array(n + 1)
  );

  for (let i = m - 1; i >= 0; i -= 1) {
    const row = dp[i];
    const nextRow = dp[i + 1];
    if (!row || !nextRow) continue;
    for (let j = n - 1; j >= 0; j -= 1) {
      if (oldLines[i] === newLines[j]) {
        row[j] = (nextRow[j + 1] ?? 0) + 1;
      } else {
        row[j] = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let addedCount = 0;
  let removedCount = 0;

  while (i < m && j < n) {
    if (oldLines[i] === newLines[j]) {
      lines.push({
        kind: "context",
        oldLineNumber: i + 1,
        newLineNumber: j + 1,
        text: oldLines[i] ?? "",
      });
      i += 1;
      j += 1;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      removedCount += 1;
      lines.push({
        kind: "removed",
        oldLineNumber: i + 1,
        newLineNumber: null,
        text: oldLines[i] ?? "",
      });
      i += 1;
    } else {
      addedCount += 1;
      lines.push({
        kind: "added",
        oldLineNumber: null,
        newLineNumber: j + 1,
        text: newLines[j] ?? "",
      });
      j += 1;
    }
  }

  while (i < m) {
    removedCount += 1;
    lines.push({
      kind: "removed",
      oldLineNumber: i + 1,
      newLineNumber: null,
      text: oldLines[i] ?? "",
    });
    i += 1;
  }

  while (j < n) {
    addedCount += 1;
    lines.push({
      kind: "added",
      oldLineNumber: null,
      newLineNumber: j + 1,
      text: newLines[j] ?? "",
    });
    j += 1;
  }

  return {
    lines,
    addedCount,
    removedCount,
    isUnifiedInput: false,
  };
}

/**
 * Builds the best visual diff for an AI-suggested document update:
 * - If `suggestedPatch` is already a unified diff, parse it directly.
 * - Otherwise diff `currentDocContent` vs `suggestedPatch` line-by-line via LCS.
 */
export function buildSuggestedDocDiff(
  currentDocContent: string | null | undefined,
  suggestedPatch: string | null | undefined
): DiffResult {
  if (!suggestedPatch || !suggestedPatch.trim()) {
    return { lines: [], addedCount: 0, removedCount: 0, isUnifiedInput: false };
  }
  if (isUnifiedDiffText(suggestedPatch)) {
    return parseUnifiedDiff(suggestedPatch);
  }
  return computeLineDiff(currentDocContent, suggestedPatch);
}

/**
 * Produces readable Markdown for Live Preview from either a full suggested Markdown string
 * or a unified diff patch.
 */
export function extractPreviewMarkdownFromPatch(
  currentDocContent: string | null | undefined,
  suggestedPatch: string | null | undefined
): string {
  if (!suggestedPatch || !suggestedPatch.trim()) {
    return currentDocContent ?? "";
  }
  if (!isUnifiedDiffText(suggestedPatch)) {
    return suggestedPatch;
  }

  const parsed = parseUnifiedDiff(suggestedPatch);
  const resultingLines: string[] = [];
  for (const line of parsed.lines) {
    if (line.kind === "added" || line.kind === "context") {
      resultingLines.push(line.text);
    }
  }
  return resultingLines.join("\n").trim() || (currentDocContent ?? "");
}
