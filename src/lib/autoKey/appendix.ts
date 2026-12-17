import { rulesConfig } from "@/lib/autoKey/config";
import { normalize } from "@/lib/autoKey/normalize";
import type { Line, Replacement, RulesConfig } from "@/lib/autoKey/types";

// Key được thêm hậu tố _New khi là Phụ lục (§4.6), khớp đúng tên
const NEW_SUFFIX_EXACT = new Set([
  "Insal_Contract_Salary",
  "Insal_WorkingLocation",
  "Insal_Position",
  "Insal_Date",
]);
const NEW_SUFFIX_PREFIX = "Insal_Contract_Value_";

function needsNewSuffix(key: string): boolean {
  if (key.endsWith("_New")) return false;
  return NEW_SUFFIX_EXACT.has(key) || key.startsWith(NEW_SUFFIX_PREFIX);
}

/** Áp quy tắc Phụ lục: thêm _New cho các key quy định. Trả mảng mới, không sửa đầu vào. */
export function applyAppendix(
  reps: Replacement[],
  lines: Line[],
  config: RulesConfig = rulesConfig,
): Replacement[] {
  const patterns = config.contextRules.originalContractPatterns;
  // Cache theo dòng: dòng có phải tham chiếu hợp đồng gốc không
  const originalCache = new Map<number, boolean>();
  const isOriginalLine = (lineIndex: number): boolean => {
    let v = originalCache.get(lineIndex);
    if (v === undefined) {
      const text = lines[lineIndex] ? normalize(lines[lineIndex].text) : "";
      v = patterns.some((p) => text.includes(p));
      originalCache.set(lineIndex, v);
    }
    return v;
  };

  return reps.map((r) => {
    if (r.key === null || !needsNewSuffix(r.key)) return { ...r };
    // Dòng tham chiếu hợp đồng gốc giữ nguyên Insal_Date
    if (r.key === "Insal_Date" && isOriginalLine(r.lineIndex)) return { ...r };
    return { ...r, key: `${r.key}_New` };
  });
}
