import rawRules from "../../../key_rules.json";
import { templateKeys } from "@/lib/keyTemplate";
import { normalize } from "@/lib/autoKey/normalize";
import type { RulesConfig } from "@/lib/autoKey/types";

const templateCodes = new Set(templateKeys.map((k) => k.code));

// Danh sách key chuẩn được phép thêm hậu tố _New (§4.6)
const NEW_SUFFIX_EXACT = new Set([
  "Insal_Contract_Salary",
  "Insal_WorkingLocation",
  "Insal_Position",
  "Insal_Date",
]);
const NEW_SUFFIX_PREFIX = "Insal_Contract_Value_";

export function isNewSuffixBase(key: string): boolean {
  return NEW_SUFFIX_EXACT.has(key) || key.startsWith(NEW_SUFFIX_PREFIX);
}

export function validateRules(rules: unknown, codes: Set<string>): RulesConfig {
  const r = rules as RulesConfig;
  const check = (key: string) => {
    if (!codes.has(key)) throw new Error(`key_rules.json: key không tồn tại: ${key}`);
  };
  Object.values(r.mergeFields ?? {}).forEach(check);
  (r.labels ?? []).forEach((l) => check(l.key));
  return r;
}

export function isValidKey(key: string): boolean {
  if (templateCodes.has(key)) return true;
  if (key.endsWith("_New")) {
    const base = key.slice(0, -4);
    return templateCodes.has(base) && isNewSuffixBase(base);
  }
  return false;
}

// Chỉ key có trong key_template.json (không gồm _New): dùng để lọc đầu ra AI.
export function isTemplateKey(key: string): boolean {
  return templateCodes.has(key);
}

export function templateKeyList(): { code: string; name: string }[] {
  return templateKeys.map((k) => ({ code: k.code, name: k.name }));
}

interface EnglishEntry {
  code: string;
  exact: string; // chuẩn hoá nguyên tên
  loose: string; // bỏ dấu ngoặc, giữ chữ trong ngoặc
  base: string; // bỏ cả phần trong ngoặc
}

const stripParens = (s: string) => s.replace(/\([^)]*\)/g, " ");
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

const englishEntries: EnglishEntry[] = templateKeys
  .filter((k) => /^Giá trị:/i.test(k.name))
  .map((k) => {
    const exact = normalize(k.name.replace(/^Giá trị:\s*/i, ""));
    return {
      code: k.code,
      exact,
      loose: squash(exact.replace(/[()]/g, " ")),
      base: squash(stripParens(exact)),
    };
  });

export function findKeyByEnglishName(name: string): string | null {
  const n = normalize(name);
  if (!n) return null;
  const loose = squash(n.replace(/[()]/g, " "));
  const base = squash(stripParens(n));
  const tiers: ((e: EnglishEntry) => boolean)[] = [
    (e) => e.exact === n,
    (e) => e.loose === loose,
    (e) => e.base === base,
  ];
  for (const match of tiers) {
    const hits = englishEntries.filter(match);
    if (hits.length === 1) return hits[0].code;
    if (hits.length > 1) return null; // mơ hồ thì không đoán
  }
  return null;
}

export const rulesConfig: RulesConfig = validateRules(rawRules, templateCodes);
