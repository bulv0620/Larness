export type DiffRowKind = "hunk" | "context" | "add" | "del" | "meta";

export interface ParsedDiffRow {
  kind: DiffRowKind;
  /** Populated for old/context rows. */
  oldNumber: number | null;
  /** Populated for new/context rows. */
  newNumber: number | null;
  sign: "+" | "−" | "";
  /** Content without the unified-diff prefix; hunk/meta rows keep the full line. */
  text: string;
}

export interface ParsedDiff {
  rows: ParsedDiffRow[];
  additions: number;
  deletions: number;
  hasHunks: boolean;
}

const HUNK_PATTERN = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;
const FILE_HEADER_PATTERN =
  /^(?:diff --git |index [0-9a-f]+\.\.|new file mode |deleted file mode |old mode |new mode |similarity index |dissimilarity index |rename from |rename to |copy from |copy to |Binary files |--- |\+\+\+ )/;

/**
 * Parse a unified git diff into numbered rows for the read-only viewer.
 * File headers (`diff --git`, `index`, `---`, `+++`, rename/mode metadata) are
 * hidden when hunks exist because the summary header already names the file.
 */
export function parseUnifiedDiff(diff: string): ParsedDiff {
  const parsed: ParsedDiff = { rows: [], additions: 0, deletions: 0, hasHunks: false };
  if (!diff) return parsed;
  const lines = diff.split("\n");
  if (lines.at(-1) === "") lines.pop();

  const header: ParsedDiffRow[] = [];
  let oldNumber = 0;
  let newNumber = 0;
  const pushBodyLine = (line: string) => {
    if (line.startsWith("\\")) {
      parsed.rows.push({
        kind: "meta",
        oldNumber: null,
        newNumber: null,
        sign: "",
        text: line,
      });
      return;
    }
    if (line.startsWith("+")) {
      parsed.additions += 1;
      parsed.rows.push({
        kind: "add",
        oldNumber: null,
        newNumber,
        sign: "+",
        text: line.slice(1),
      });
      newNumber += 1;
      return;
    }
    if (line.startsWith("-")) {
      parsed.deletions += 1;
      parsed.rows.push({
        kind: "del",
        oldNumber,
        newNumber: null,
        sign: "−",
        text: line.slice(1),
      });
      oldNumber += 1;
      return;
    }
    // Context lines start with a space; tolerate an empty context line.
    const text = line.startsWith(" ") ? line.slice(1) : line;
    parsed.rows.push({
      kind: "context",
      oldNumber,
      newNumber,
      sign: "",
      text,
    });
    oldNumber += 1;
    newNumber += 1;
  };

  for (const line of lines) {
    const hunk = HUNK_PATTERN.exec(line);
    if (hunk) {
      parsed.hasHunks = true;
      oldNumber = Number(hunk[1]);
      newNumber = Number(hunk[2]);
      parsed.rows.push({
        kind: "hunk",
        oldNumber: null,
        newNumber: null,
        sign: "",
        text: line,
      });
      continue;
    }
    if (!parsed.hasHunks) {
      header.push({
        kind: "meta",
        oldNumber: null,
        newNumber: null,
        sign: "",
        text: line,
      });
      continue;
    }
    pushBodyLine(line);
  }

  if (!parsed.hasHunks) {
    // Some endpoints/tests return hunk-less +/- lines; parse them as a new file
    // diff from line 1 instead of dumping them as metadata.
    const bodyLines = lines.filter(
      (line) => !FILE_HEADER_PATTERN.test(line) && !line.startsWith("@@"),
    );
    const hasBody = bodyLines.some(
      (line) => line.startsWith("+") || line.startsWith("-") || line.startsWith(" "),
    );
    if (hasBody) {
      parsed.rows = [];
      oldNumber = 1;
      newNumber = 1;
      for (const line of bodyLines) pushBodyLine(line);
    } else {
      parsed.rows = header;
    }
  }
  return parsed;
}
