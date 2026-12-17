import { parse } from "node-html-parser";
import type { Company } from "@/lib/keyTemplate";
import { aiSuggest } from "@/lib/autoKey/aiSuggest";
import { applyAppendix } from "@/lib/autoKey/appendix";
import { applyReplacements } from "@/lib/autoKey/apply";
import { detectBlanks } from "@/lib/autoKey/detectBlanks";
import { extractLines } from "@/lib/autoKey/lines";
import { runRules } from "@/lib/autoKey/rules";
import type { AutoKeyReport, Replacement } from "@/lib/autoKey/types";

export interface AutoKeyOptions {
  company: Company;
  isAppendix?: boolean;
  ai?: boolean;
  aiOptions?: Parameters<typeof aiSuggest>[2];
}

const PRIORITY = { rule: 0, ai: 1, unknown: 2 } as const;

// applyReplacements giả định các chỗ thay cùng dòng không chồng lấn: giữ lại chỗ ưu tiên cao hơn
// (rule > ai > unknown), rồi chỗ đứng trước, và bỏ các chỗ còn lại.
function dropOverlaps(reps: Replacement[]): Replacement[] {
  const byLine = new Map<number, Replacement[]>();
  for (const r of reps) {
    const list = byLine.get(r.lineIndex) ?? [];
    list.push(r);
    byLine.set(r.lineIndex, list);
  }
  const kept: Replacement[] = [];
  for (const list of byLine.values()) {
    const ranked = [...list].sort((a, b) => PRIORITY[a.source] - PRIORITY[b.source] || a.start - b.start);
    const accepted: Replacement[] = [];
    // Chèn (end === start) chỉ xung đột khi nằm hẳn bên trong một vùng thay thế.
    const conflicts = (a: Replacement, b: Replacement) => {
      if (a.end > a.start && b.end > b.start) return a.start < b.end && b.start < a.end;
      if (a.end === a.start && b.end === b.start) return a.start === b.start;
      const [ins, rng] = a.end === a.start ? [a, b] : [b, a];
      return rng.start < ins.start && ins.start < rng.end;
    };
    for (const r of ranked) if (!accepted.some((a) => conflicts(a, r))) accepted.push(r);
    kept.push(...accepted);
  }
  return kept;
}

export async function autoKey(
  html: string,
  opts: AutoKeyOptions,
): Promise<{ html: string; report: AutoKeyReport }> {
  const root = parse(html);
  const lines = extractLines(root);
  let reps = runRules(lines, opts.company);

  let aiStatus: AutoKeyReport["aiStatus"] = "disabled";
  let aiSkipReason: string | undefined;

  if (opts.ai !== false) {
    const blanks = detectBlanks(lines, reps);
    const result = await aiSuggest(blanks, opts.company, opts.aiOptions);
    aiStatus = result.status;
    aiSkipReason = result.reason;
    const next = [...reps];
    for (const b of blanks) {
      const idx = next.findIndex(
        (r) => r.lineIndex === b.lineIndex && r.source === "unknown" && r.start === b.start && r.end === b.end,
      );
      const key = result.keys.get(b.id);
      if (!key) {
        // Không có key (AI không trả, lỗi hay bị tắt): đánh dấu unknown để người dùng rà lại (§4.5).
        // Chỗ trống rỗng sau ":" thì bỏ qua, tránh biến tiêu đề như "Điều 1:" thành "[?]".
        if (idx < 0 && b.original !== "") {
          next.push({
            lineIndex: b.lineIndex,
            start: b.start,
            end: b.end,
            key: null,
            source: "unknown",
            original: b.original,
            mode: "replace",
          });
        }
        continue;
      }
      const rep: Replacement = {
        lineIndex: b.lineIndex,
        start: b.start,
        end: b.end,
        key,
        source: "ai",
        original: b.original,
        mode: b.original === "" ? "append" : "replace",
      };
      if (idx >= 0) next[idx] = { ...next[idx], ...rep };
      else next.push(rep);
    }
    reps = next;
  }

  if (opts.isAppendix) reps = applyAppendix(reps, lines);
  reps = dropOverlaps(reps);
  applyReplacements(lines, reps);

  const unknowns = reps.filter((r) => r.source === "unknown");
  const report: AutoKeyReport = {
    rule: reps.filter((r) => r.source === "rule").length,
    ai: reps.filter((r) => r.source === "ai").length,
    unknown: unknowns.length,
    aiStatus,
    ...(aiSkipReason ? { aiSkipReason } : {}),
    unknowns: unknowns.map((r) => ({ lineText: lines[r.lineIndex].text, original: r.original })),
  };
  return { html: root.toString(), report };
}
