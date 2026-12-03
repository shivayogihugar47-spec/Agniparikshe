export type DiffLineType =
  | 'file-header'
  | 'hunk'
  | 'added'
  | 'removed'
  | 'context';

export interface ParsedDiffLine {
  type: DiffLineType;
  oldLineNumber: number | null;
  newLineNumber: number | null;
  content: string;
}

export interface ParsedDiff {
  lines: ParsedDiffLine[];
  addedCount: number;
  removedCount: number;
  detectedFilePath?: string;
}

const HUNK_HEADER_PATTERN = /^@@\s+-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@/;

/** Parses a unified diff string into classified lines with tracked old/new line numbers. */
export function parseDiff(diff: string): ParsedDiff {
  if (!diff.trim()) {
    return { lines: [], addedCount: 0, removedCount: 0 };
  }

  const rawLines = diff.replace(/\r\n/g, '\n').split('\n');
  const lines: ParsedDiffLine[] = [];
  let oldLine = 0;
  let newLine = 0;
  let addedCount = 0;
  let removedCount = 0;
  let detectedFilePath: string | undefined;

  for (const raw of rawLines) {
    if (
      raw.startsWith('diff ') ||
      raw.startsWith('index ') ||
      raw.startsWith('--- ') ||
      raw.startsWith('+++ ')
    ) {
      if (raw.startsWith('+++ b/')) {
        detectedFilePath = raw.slice(6).trim();
      } else if (raw.startsWith('+++ ') && !raw.includes('/dev/null')) {
        detectedFilePath = raw.slice(4).trim();
      }
      lines.push({
        type: 'file-header',
        oldLineNumber: null,
        newLineNumber: null,
        content: raw,
      });
      continue;
    }

    const hunkMatch = HUNK_HEADER_PATTERN.exec(raw);
    if (hunkMatch) {
      oldLine = parseInt(hunkMatch[1], 10);
      newLine = parseInt(hunkMatch[2], 10);
      lines.push({
        type: 'hunk',
        oldLineNumber: null,
        newLineNumber: null,
        content: raw,
      });
      continue;
    }

    if (raw.startsWith('+')) {
      addedCount += 1;
      lines.push({
        type: 'added',
        oldLineNumber: null,
        newLineNumber: newLine,
        content: raw.slice(1),
      });
      newLine += 1;
      continue;
    }

    if (raw.startsWith('-')) {
      removedCount += 1;
      lines.push({
        type: 'removed',
        oldLineNumber: oldLine,
        newLineNumber: null,
        content: raw.slice(1),
      });
      oldLine += 1;
      continue;
    }

    const isNoNewlineMarker = raw.startsWith('\\');
    lines.push({
      type: 'context',
      oldLineNumber: isNoNewlineMarker ? null : oldLine,
      newLineNumber: isNoNewlineMarker ? null : newLine,
      content: raw.startsWith(' ') ? raw.slice(1) : raw,
    });
    if (!isNoNewlineMarker) {
      oldLine += 1;
      newLine += 1;
    }
  }

  return { lines, addedCount, removedCount, detectedFilePath };
}
