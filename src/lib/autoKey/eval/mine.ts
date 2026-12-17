import { getTemplateKeys, type Company } from "@/lib/keyTemplate";
import { findKeyByName, findKeyByStrippedName, stripAllowanceNoise } from "@/lib/autoKey/config";
import type { RulesConfig } from "@/lib/autoKey/types";
import { colonLabels } from "@/lib/autoKey/eval/label";
import { keyOccurrences, type CaseError } from "@/lib/autoKey/eval/score";

export type SuggestionKind = "ap-dung" | "phu-cap" | "mau-thuan" | "luat-co-khong-bat" | "key-mot-cong-ty" | "rui-ro";

export interface Suggestion {
  kind: SuggestionKind;
  label: string;
  key: string;
  company: Company;
  count: number;
  cases: string[];
  example: string; // finalLine của lần gặp đầu
  synonym?: { name: string; value: string }; // chỉ với "phu-cap": allowanceSynonyms[company][name] = value
  reason?: string; // lý do cho mau-thuan / rui-ro / luat-co-khong-bat
}

export interface MineInput {
  errors: (CaseError & { caseName: string; company: Company })[];
  finals: { caseName: string; company: Company; html: string }[];
}

const VALUE_KEY = "Insal_Contract_Value_";
const VALUE_PREFIX = /^Giá trị:\s*/i;
const OTHER: Record<Company, Company> = { acacy: "spiral", spiral: "acacy" };

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&").replace(/\\\//g, "/");
}

function matches(pattern: string, label: string): boolean {
  try {
    return new RegExp(pattern).test(label);
  } catch {
    return false;
  }
}

interface Group {
  label: string;
  key: string;
  company: Company;
  count: number;
  cases: string[];
  example: string;
}

function groupErrors(errors: MineInput["errors"]): Group[] {
  const map = new Map<string, Group>();
  for (const e of errors) {
    if ((e.type !== "sai" && e.type !== "thieu") || !e.label || e.expected === null) continue;
    const id = JSON.stringify([e.label, e.expected, e.company]);
    let g = map.get(id);
    if (!g) {
      g = { label: e.label, key: e.expected, company: e.company, count: 0, cases: [], example: e.finalLine };
      map.set(id, g);
    }
    g.count++;
    if (!g.cases.includes(e.caseName)) g.cases.push(e.caseName);
  }
  return [...map.values()];
}

export function classifySuggestions(input: MineInput, rules: RulesConfig, opts: { min?: number } = {}): Suggestion[] {
  const min = opts.min ?? 1;
  const groups = groupErrors(input.errors);

  // Nhãn có dòng trong mẫu cuối nhưng chưa được gắn key (dễ là nhãn nhập nhằng)
  const unkeyedLabels = new Set<string>();
  for (const f of input.finals) {
    for (const line of keyOccurrences(f.html)) {
      for (const c of colonLabels(line.text)) if (!c.hasKey) unkeyedLabels.add(c.label);
    }
  }

  return groups.map((g): Suggestion => {
    const base = { label: g.label, key: g.key, company: g.company, count: g.count, cases: g.cases, example: g.example };
    const make = (kind: SuggestionKind, extra: Partial<Suggestion> = {}): Suggestion => ({ kind, ...base, ...extra });
    const isValueKey = g.key.startsWith(VALUE_KEY);

    // 1. mâu thuẫn
    const otherGroup = groups.find((o) => o.label === g.label && o.key !== g.key);
    if (otherGroup) {
      return make("mau-thuan", { reason: `Cùng nhãn nhưng key khác: ${otherGroup.key} (${otherGroup.company})` });
    }
    const matched = rules.labels.filter((l) => matches(l.pattern, g.label));
    const clash = matched.find((l) => l.key !== g.key);
    if (clash) return make("mau-thuan", { reason: `Luật hiện có /${clash.pattern}/ gắn ${clash.key}` });

    // 2. luật có nhưng không bắt
    if (matched.length > 0) return make("luat-co-khong-bat", { reason: "Luật đã khớp nhãn nhưng không gắn được key (lỗi ngữ cảnh/vị trí)" });
    if (isValueKey && findKeyByStrippedName(g.label, g.company) === g.key) {
      return make("luat-co-khong-bat", { reason: "Tên phụ cấp đã khớp tên key nhưng không được gắn" });
    }

    // 3. phụ cấp
    if (isValueKey) {
      const keyName = getTemplateKeys(g.company).find((k) => k.code === g.key)?.name ?? "";
      const value = keyName.replace(VALUE_PREFIX, "");
      const name = stripAllowanceNoise(g.label).replace(/\s+/g, " ").trim();
      if (!name || !value || findKeyByName(value, g.company) !== g.key) {
        return make("rui-ro", { reason: "Không dựng được đồng nghĩa phụ cấp an toàn" });
      }
      return belowMin(make("phu-cap", { synonym: { name, value } }), min);
    }

    // 4. key chỉ có ở một công ty
    if (!getTemplateKeys(OTHER[g.company]).some((k) => k.code === g.key)) return make("key-mot-cong-ty");

    // 5. rủi ro
    if (g.label.split(/\s+/).length === 1) return make("rui-ro", { reason: "Nhãn chỉ có một từ, dễ khớp nhầm" });
    if (unkeyedLabels.has(g.label)) return make("rui-ro", { reason: "Có dòng cùng nhãn trong mẫu cuối không gắn key" });

    // 6. áp dụng
    return belowMin(make("ap-dung"), min);
  });
}

function belowMin(s: Suggestion, min: number): Suggestion {
  if (s.count >= min) return s;
  return { ...s, kind: "rui-ro", reason: `Mới gặp ${s.count} lần, ít hơn ngưỡng ${min}` };
}

export function applySuggestions<T extends { labels: { pattern: string; key: string }[]; allowanceSynonyms: Record<string, Record<string, string>> }>(
  rules: T,
  suggestions: Suggestion[],
): T {
  const out = structuredClone(rules);
  for (const s of suggestions) {
    if (s.kind === "ap-dung") {
      const part = "^" + escapeRegex(s.label) + "$";
      // Bỏ qua nếu nhánh "^nhãn$" đã có (vd. cùng nhãn được đề xuất cho cả hai công ty).
      if (out.labels.some((l) => l.key === s.key && l.pattern.split(/(?<!\\)\|/).includes(part))) continue;
      const entry = out.labels.find((l) => l.key === s.key);
      if (entry) entry.pattern += "|" + part;
      else out.labels.push({ pattern: part, key: s.key });
    } else if (s.kind === "phu-cap" && s.synonym) {
      (out.allowanceSynonyms[s.company] ??= {})[s.synonym.name] = s.synonym.value;
    }
  }
  return out;
}
