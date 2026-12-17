import { parse, HTMLElement, TextNode } from "node-html-parser";
import { extractLines } from "@/lib/autoKey/lines";
import { stripAutoKeyMarks } from "@/lib/autoKey/strip";
import { alignLines } from "@/lib/autoKey/eval/align";
import { labelOf } from "@/lib/autoKey/eval/label";

export type OccSource = "rule" | "ai" | "san-co";
export interface KeyOcc { key: string; source: OccSource; index: number } // index: vị trí "{{" trong text dòng
export interface LineKeys { text: string; keys: KeyOcc[] }

export interface Counts { dung: number; sai: number; thieu: number; thua: number; khongSo: number }
export interface CaseError {
  type: "sai" | "thieu" | "thua";
  expected: string | null; actual: string | null; source: OccSource | null;
  label: string; finalLine: string; outLine: string;
}
export interface Score {
  counts: Counts;
  bySource: Record<OccSource, { dung: number; sai: number; thua: number }>;
  precision: number | null; recall: number | null;
}
export interface CaseScore extends Score { errors: CaseError[] }

const KEY_RE = /\{\{\s*([^{}\s]+)\s*\}\}/g;
const SOURCES: OccSource[] = ["rule", "ai", "san-co"];

// Dựng text một dòng (đã gỡ marker, bỏ "[?]" của unknown) kèm nguồn của từng khoảng.
function buildText(container: HTMLElement): { text: string; ranges: { start: number; end: number; source: OccSource }[] } {
  let text = "";
  const ranges: { start: number; end: number; source: OccSource }[] = [];
  const walk = (el: HTMLElement) => {
    for (const child of el.childNodes) {
      if (child instanceof TextNode) {
        text += child.text;
      } else if (child instanceof HTMLElement) {
        if (child.classList.contains("awdiv")) continue; // thuộc dòng của chính nó
        const mark = child.getAttribute("data-autokey");
        if (mark === "unknown") {
          // "[?]" biến mất; chữ gốc (nếu có) giữ lại, giống stripAutoKeyMarks
          const t = child.text;
          if (t !== "[?]") text += t;
        } else if (mark === "rule" || mark === "ai") {
          const start = text.length;
          text += child.text;
          ranges.push({ start, end: text.length, source: mark });
        } else {
          walk(child);
        }
      }
    }
  };
  walk(container);
  return { text, ranges };
}

export function keyOccurrences(html: string): LineKeys[] {
  return extractLines(parse(html)).map((line) => {
    const { text, ranges } = buildText(line.container);
    const keys: KeyOcc[] = [];
    for (const m of text.matchAll(KEY_RE)) {
      const index = m.index ?? 0;
      const r = ranges.find((x) => index >= x.start && index < x.end);
      keys.push({ key: m[1], source: r ? r.source : "san-co", index });
    }
    return { text, keys };
  });
}

// LCS theo key; trả về các cặp chỉ số (a, b) trùng khớp.
function lcsPairs(a: string[], b: string[]): [number, number][] {
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const pairs: [number, number][] = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { pairs.push([i, j]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

function emptyBySource(): Score["bySource"] {
  return { rule: { dung: 0, sai: 0, thua: 0 }, ai: { dung: 0, sai: 0, thua: 0 }, "san-co": { dung: 0, sai: 0, thua: 0 } };
}

function ratio(num: number, den: number): number | null {
  return den === 0 ? null : num / den;
}

function withRatios(counts: Counts, bySource: Score["bySource"]): Score {
  const { dung, sai, thieu, thua } = counts;
  return { counts, bySource, precision: ratio(dung, dung + sai + thua), recall: ratio(dung, dung + sai + thieu) };
}

export function scoreCase(outHtml: string, finalHtml: string): CaseScore {
  const outLines = keyOccurrences(outHtml);
  const finLines = keyOccurrences(stripAutoKeyMarks(finalHtml));
  const pairs = alignLines(outLines.map((l) => l.text), finLines.map((l) => l.text));

  const counts: Counts = { dung: 0, sai: 0, thieu: 0, thua: 0, khongSo: 0 };
  const bySource = emptyBySource();
  const errors: CaseError[] = [];

  const outPaired = new Set(pairs.map((p) => p[0]));
  const finPaired = new Set(pairs.map((p) => p[1]));
  outLines.forEach((l, i) => { if (!outPaired.has(i)) counts.khongSo += l.keys.length; });
  finLines.forEach((l, i) => { if (!finPaired.has(i)) counts.khongSo += l.keys.length; });

  for (const [oi, fi] of pairs) {
    const out = outLines[oi];
    const fin = finLines[fi];
    const common = lcsPairs(out.keys.map((k) => k.key), fin.keys.map((k) => k.key));
    const outUsed = new Set<number>();
    const finUsed = new Set<number>();
    for (const [a, b] of common) {
      outUsed.add(a);
      finUsed.add(b);
      counts.dung++;
      bySource[out.keys[a].source].dung++;
    }
    const outRest = out.keys.filter((_, i) => !outUsed.has(i));
    const finRest = fin.keys.filter((_, i) => !finUsed.has(i));
    const n = Math.min(outRest.length, finRest.length);
    for (let i = 0; i < n; i++) {
      counts.sai++;
      bySource[outRest[i].source].sai++;
      errors.push({
        type: "sai", expected: finRest[i].key, actual: outRest[i].key, source: outRest[i].source,
        label: labelOf(fin.text.slice(0, finRest[i].index)), finalLine: fin.text, outLine: out.text,
      });
    }
    for (const occ of finRest.slice(n)) {
      counts.thieu++;
      errors.push({
        type: "thieu", expected: occ.key, actual: null, source: null,
        label: labelOf(fin.text.slice(0, occ.index)), finalLine: fin.text, outLine: out.text,
      });
    }
    for (const occ of outRest.slice(n)) {
      counts.thua++;
      bySource[occ.source].thua++;
      errors.push({
        type: "thua", expected: null, actual: occ.key, source: occ.source,
        label: labelOf(out.text.slice(0, occ.index)), finalLine: fin.text, outLine: out.text,
      });
    }
  }

  return { ...withRatios(counts, bySource), errors };
}

export function summarize(scores: Score[]): Score {
  const counts: Counts = { dung: 0, sai: 0, thieu: 0, thua: 0, khongSo: 0 };
  const bySource = emptyBySource();
  for (const s of scores) {
    for (const k of Object.keys(counts) as (keyof Counts)[]) counts[k] += s.counts[k];
    for (const src of SOURCES) {
      bySource[src].dung += s.bySource[src].dung;
      bySource[src].sai += s.bySource[src].sai;
      bySource[src].thua += s.bySource[src].thua;
    }
  }
  return withRatios(counts, bySource);
}
