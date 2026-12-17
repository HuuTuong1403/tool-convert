import { takenRanges } from "@/lib/autoKey/lines";
import type { Blank, Line, Replacement } from "@/lib/autoKey/types";

// Các dạng chỗ trống còn sót: «…», […], chuỗi chấm (>= 3 ký tự)
const RANGE_PATTERNS = [/«[^»]*»/g, /\[[^\]]*\]/g, /[.…]{3,}/g];

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) =>
  aStart < bEnd && aEnd > bStart;

export function detectBlanks(lines: Line[], reps: Replacement[]): Blank[] {
  const found: Omit<Blank, "id" | "context">[] = [];

  for (const line of lines) {
    const keyed = reps.filter((r) => r.lineIndex === line.index && r.key);
    const taken = takenRanges(line);
    const isTaken = (s: number, e: number) =>
      taken.some(([ts, te]) => (e > s ? overlaps(s, e, ts, te) : s >= ts && s < te));
    const covered = (s: number, e: number) =>
      keyed.some((r) => (r.end > r.start ? overlaps(s, e, r.start, r.end) : r.start >= s && r.start <= e));

    const lineBlanks: Omit<Blank, "id" | "context">[] = [];

    // Chỗ unknown từ các lớp luật
    for (const r of reps) {
      if (r.lineIndex === line.index && r.source === "unknown" && !r.key) {
        lineBlanks.push({ lineIndex: line.index, start: r.start, end: r.end, original: r.original });
      }
    }

    for (const re of RANGE_PATTERNS) {
      for (const m of line.text.matchAll(re)) {
        const s = m.index!;
        const e = s + m[0].length;
        if (covered(s, e) || isTaken(s, e)) continue;
        if (lineBlanks.some((b) => overlaps(s, e, b.start, b.end))) continue;
        lineBlanks.push({ lineIndex: line.index, start: s, end: e, original: m[0] });
      }
    }

    // Nhãn có ":" mà phía sau rỗng
    const colon = /:\s*$/.exec(line.text);
    if (colon) {
      const pos = colon.index + 1;
      const hasKey = keyed.some((r) => r.start >= colon.index);
      const dup = lineBlanks.some((b) => b.start >= colon.index);
      if (!hasKey && !dup && !isTaken(pos, pos)) {
        lineBlanks.push({ lineIndex: line.index, start: pos, end: pos, original: "" });
      }
    }

    found.push(...lineBlanks);
  }

  found.sort((a, b) => a.lineIndex - b.lineIndex || a.start - b.start);
  return found.map((b, i) => ({
    ...b,
    id: "b" + i,
    context: [lines[b.lineIndex - 1]?.text ?? "", lines[b.lineIndex].text, lines[b.lineIndex + 1]?.text ?? ""].join("\n"),
  }));
}
