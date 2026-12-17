import type { Line, Replacement, RulesConfig } from "@/lib/autoKey/types";
import { findKeyByEnglishName, rulesConfig } from "@/lib/autoKey/config";
import { takenRanges } from "@/lib/autoKey/lines";
import { normalize } from "@/lib/autoKey/normalize";

type Range = [number, number];

// Ngữ cảnh dùng chung cho các lớp trên một dòng: kiểm tra vùng đã bị chiếm.
interface LayerContext {
  line: Line;
  config: RulesConfig;
  // Kết quả các lớp trước trên dòng này.
  previous: Replacement[];
  // Vùng [start, end) còn trống: không nằm trong {{…}}, data-autokey hay kết quả lớp trước.
  isFree(start: number, end: number): boolean;
}

interface Layer {
  name: string;
  // true: lớp này được ghi đè lên các Replacement unknown của lớp trước.
  supersedesUnknown?: boolean;
  run(ctx: LayerContext): Replacement[];
}

const overlaps = (a: Range, b: Range) => a[0] < b[1] && b[0] < a[1];

function tokenRanges(text: string): Range[] {
  return [...text.matchAll(/\{\{[^}]*\}\}/g)].map((m) => [m.index!, m.index! + m[0].length] as Range);
}

// ---------- Lớp 1: merge field (§4.1) ----------

function resolveMergeField(name: string, config: RulesConfig): string | null {
  const n = normalize(name);
  const direct = config.mergeFields[n];
  if (direct) return direct;
  for (const prefix of config.mergeFieldPrefixesToStrip) {
    if (n.startsWith(prefix)) return findKeyByEnglishName(n.slice(prefix.length));
  }
  return findKeyByEnglishName(n);
}

const mergeFieldLayer: Layer = {
  name: "mergeField",
  run({ line, config, isFree }) {
    const out: Replacement[] = [];
    for (const m of line.text.matchAll(/«\s*([^«»]+?)\s*»/g)) {
      const start = m.index!;
      const end = start + m[0].length;
      if (!isFree(start, end)) continue;
      const key = resolveMergeField(m[1], config);
      out.push({
        lineIndex: line.index,
        start,
        end,
        key,
        source: key ? "rule" : "unknown",
        original: m[0],
        mode: "replace",
      });
    }
    return out;
  },
};

// ---------- Lớp 4: phụ cấp (§4.4) ----------

const ALLOWANCE_NOISE = /\b(tien|phu cap|ho tro)\b/g;

function resolveAllowance(rawName: string, config: RulesConfig): string | null {
  const n = normalize(rawName);
  if (/,|;|\bva\b|\//.test(n)) return null; // nhiều phụ cấp
  const name = n.replace(ALLOWANCE_NOISE, " ").replace(/\s+/g, " ").trim();
  const english = config.allowanceSynonyms[name];
  return english ? findKeyByEnglishName(english) : null;
}

const BLANK_SLOT = /^(?:[….]+|\[\s*[….]*\s*\])$/;

const allowanceLayer: Layer = {
  name: "allowance",
  supersedesUnknown: true,
  run({ line, config, isFree }) {
    const text = line.text;
    const unit = /[đĐ]ồng\s*\//i.exec(text);
    const colon = text.indexOf(":");
    if (!unit || colon < 0 || colon >= unit.index) return [];

    const rawSlot = text.slice(colon + 1, unit.index);
    const slot = rawSlot.trim();
    const isField = /^«[^«»]*»$/.test(slot);
    if (slot !== "" && !BLANK_SLOT.test(slot) && !isField) return [];

    const start = colon + 1 + (rawSlot.length - rawSlot.trimStart().length);
    const end = slot === "" ? start : start + slot.length;
    if (!isFree(start, end)) return [];

    const key = resolveAllowance(text.slice(0, colon), config);
    return [
      {
        lineIndex: line.index,
        start,
        end,
        key,
        source: key ? "rule" : "unknown",
        original: slot,
        mode: slot === "" ? "append" : "replace",
      },
    ];
  },
};

// Thứ tự lớp: merge field -> nhãn -> ngày tháng -> phụ cấp (Task 6, 7 chèn vào giữa).
const LAYERS: Layer[] = [mergeFieldLayer, allowanceLayer];

export function runRules(lines: Line[], config: RulesConfig = rulesConfig): Replacement[] {
  const all: Replacement[] = [];
  for (const line of lines) {
    let results: Replacement[] = [];
    const base: Range[] = [...takenRanges(line), ...tokenRanges(line.text)];
    for (const layer of LAYERS) {
      const claimed = (): Range[] => [...base, ...results.map((r) => [r.start, r.end] as Range)];
      const ctx: LayerContext = {
        line,
        config,
        previous: results,
        isFree(start, end) {
          const range: Range = [start, end];
          return !claimed().some((c) => {
            // Lớp ghi đè được phép chiếm chỗ của unknown trước đó.
            if (layer.supersedesUnknown) {
              const prev = results.find((r) => r.start === c[0] && r.end === c[1]);
              if (prev && prev.source === "unknown") return false;
            }
            return end === start ? c[0] < start && start < c[1] : overlaps(range, c);
          });
        },
      };
      const added = layer.run(ctx);
      if (layer.supersedesUnknown) {
        results = results.filter(
          (r) => !(r.source === "unknown" && added.some((a) => overlaps([a.start, a.end], [r.start, r.end]))),
        );
      }
      results = [...results, ...added];
    }
    all.push(...results.sort((a, b) => a.start - b.start));
  }
  return all;
}
