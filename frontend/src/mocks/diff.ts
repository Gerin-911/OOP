import type { VersionDiff, VersionDiffHunk } from "@/types";

function splitLines(content: string): string[] {
  if (content.length === 0) {
    return [];
  }
  return content.replace(/\r\n/g, "\n").split("\n");
}

/**
 * Computes a deterministic line-by-line VersionDiff using LCS dynamic programming
 * without external diff dependencies.
 */
export function computeVersionDiff(
  fromVersion: number,
  fromContent: string,
  toVersion: number,
  toContent: string
): VersionDiff {
  const fromLines = splitLines(fromContent);
  const toLines = splitLines(toContent);
  const m = fromLines.length;
  const n = toLines.length;

  // Build LCS DP table from bottom-right to top-left
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (fromLines[i] === toLines[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const hunks: VersionDiffHunk[] = [];
  let i = 0;
  let j = 0;

  while (i < m && j < n) {
    if (fromLines[i] === toLines[j]) {
      hunks.push({
        type: "UNCHANGED",
        lineFrom: i + 1,
        lineTo: j + 1,
        text: fromLines[i],
      });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      hunks.push({
        type: "REMOVED",
        lineFrom: i + 1,
        lineTo: null,
        text: fromLines[i],
      });
      i += 1;
    } else {
      hunks.push({
        type: "ADDED",
        lineFrom: null,
        lineTo: j + 1,
        text: toLines[j],
      });
      j += 1;
    }
  }

  while (i < m) {
    hunks.push({
      type: "REMOVED",
      lineFrom: i + 1,
      lineTo: null,
      text: fromLines[i],
    });
    i += 1;
  }

  while (j < n) {
    hunks.push({
      type: "ADDED",
      lineFrom: null,
      lineTo: j + 1,
      text: toLines[j],
    });
    j += 1;
  }

  return {
    from: fromVersion,
    to: toVersion,
    hunks,
  };
}
