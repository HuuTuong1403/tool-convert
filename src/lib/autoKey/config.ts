import fs from "fs";
import rawRules from "../../../key_rules.json";
import { COMPANIES, getTemplateKeys, type Company, type TemplateKey } from "@/lib/keyTemplate";
import { normalize } from "@/lib/autoKey/normalize";
import type { RulesConfig } from "@/lib/autoKey/types";

const codesByCompany = Object.fromEntries(
  COMPANIES.map((c) => [c, new Set(getTemplateKeys(c).map((k) => k.code))]),
) as Record<Company, Set<string>>;

// Từ thừa trong tên phụ cấp (dùng chung cho synonyms và findKeyByStrippedName)
export const ALLOWANCE_NOISE = /\b(tien|phu cap|ho tro)\b/;

// Bản global để thay mọi từ thừa (ALLOWANCE_NOISE không có cờ /g để tránh lastIndex dùng chung)
export const stripAllowanceNoise = (s: string) => s.replace(new RegExp(ALLOWANCE_NOISE.source, "g"), " ");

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

export function validateRules(rules: unknown, codes: Record<Company, Set<string>>): RulesConfig {
  const r = rules as RulesConfig;
  const check = (key: string) => {
    for (const c of COMPANIES) {
      if (!codes[c].has(key)) throw new Error(`key_rules.json: key không tồn tại: ${key} (${c})`);
    }
  };
  Object.values(r.mergeFields ?? {}).forEach(check);
  (r.labels ?? []).forEach((l) => check(l.key));
  for (const c of COMPANIES) {
    for (const v of Object.values(r.allowanceSynonyms?.[c] ?? {})) {
      if (!findKeyByName(v, c)) {
        throw new Error(`key_rules.json: allowanceSynonyms.${c}: không tìm được đúng một key cho "${v}"`);
      }
    }
  }
  return r;
}

export function isValidKey(key: string, company: Company): boolean {
  const codes = codesByCompany[company];
  if (codes.has(key)) return true;
  if (key.endsWith("_New")) {
    const base = key.slice(0, -4);
    return codes.has(base) && isNewSuffixBase(base);
  }
  return false;
}

// Chỉ key có trong bộ key của công ty (không gồm _New): dùng để lọc đầu ra AI.
export function isTemplateKey(key: string, company: Company): boolean {
  return codesByCompany[company].has(key);
}

export function templateKeyList(company: Company): { code: string; name: string }[] {
  return getTemplateKeys(company).map((k) => ({ code: k.code, name: k.name }));
}

interface NameEntry {
  code: string;
  exact: string; // chuẩn hoá nguyên tên
  loose: string; // bỏ dấu ngoặc, giữ chữ trong ngoặc
  base: string; // bỏ cả phần trong ngoặc
}

const stripParens = (s: string) => s.replace(/\([^)]*\)/g, " ");
const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const VALUE_PREFIX = /^Giá trị:\s*/i;

function buildEntries(keys: TemplateKey[]): NameEntry[] {
  return keys
    .filter((k) => VALUE_PREFIX.test(k.name))
    .map((k) => {
      const exact = normalize(k.name.replace(VALUE_PREFIX, ""));
      return {
        code: k.code,
        exact,
        loose: squash(exact.replace(/[()]/g, " ")),
        base: squash(stripParens(exact)),
      };
    });
}

const entriesCache = new Map<Company, NameEntry[]>();
function entriesOf(company: Company): NameEntry[] {
  let v = entriesCache.get(company);
  if (!v) {
    v = buildEntries(getTemplateKeys(company));
    entriesCache.set(company, v);
  }
  return v;
}

export function findKeyByName(name: string, company: Company): string | null {
  const n = normalize(name);
  if (!n) return null;
  const loose = squash(n.replace(/[()]/g, " "));
  const base = squash(stripParens(n));
  const tiers: ((e: NameEntry) => boolean)[] = [
    (e) => e.exact === n,
    (e) => e.loose === loose,
    (e) => e.base === base,
  ];
  for (const match of tiers) {
    const hits = entriesOf(company).filter(match);
    if (hits.length === 1) return hits[0].code;
    if (hits.length > 1) return null; // mơ hồ thì không đoán
  }
  return null;
}

const stripNoise = (s: string) => squash(stripAllowanceNoise(s));

// Khớp nhãn phụ cấp với tên key sau khi bỏ từ thừa ("Phụ cấp", "Tiền", "Hỗ trợ").
// `keys` chỉ để test inject bộ key giả.
export function findKeyByStrippedName(label: string, company: Company, keys?: TemplateKey[]): string | null {
  const n = stripNoise(normalize(label));
  if (!n) return null;
  // Bộ key thật: chỉ xét phụ cấp hợp đồng (Insal_Contract_Value_*), không lấy nhóm bảo hiểm...
  const entries = keys
    ? buildEntries(keys)
    : entriesOf(company).filter((e) => e.code.startsWith(NEW_SUFFIX_PREFIX));
  const hits = entries.filter((e) => stripNoise(e.exact) === n);
  return hits.length === 1 ? hits[0].code : null;
}

// AUTOKEY_RULES_PATH chỉ dùng cho script / test (vd. keys:mine --apply thử luật tạm ở process con);
// không đặt biến này khi chạy app. Cả hai nguồn đều qua validateRules như nhau.
const rulesSource: unknown = process.env.AUTOKEY_RULES_PATH
  ? JSON.parse(fs.readFileSync(process.env.AUTOKEY_RULES_PATH, "utf8"))
  : rawRules;

export const rulesConfig: RulesConfig = validateRules(rulesSource, codesByCompany);
