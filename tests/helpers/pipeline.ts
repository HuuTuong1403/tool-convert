import fs from "node:fs";
import path from "node:path";

/** Đọc fixture trong tests/fixtures dạng UTF-8, bỏ BOM đầu file (Aspose xuất kèm BOM). */
export function loadFixture(name: string): string {
  const raw = fs.readFileSync(path.resolve(__dirname, "..", "fixtures", name), "utf8");
  return raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
}

import { parse } from "node-html-parser";
import { autoKey } from "@/lib/autoKey";
import { extractLines } from "@/lib/autoKey/lines";
import { isValidKey } from "@/lib/autoKey/config";
import { normalize } from "@/lib/autoKey/normalize";
import { stripAutoKeyMarks } from "@/lib/autoKey/strip";
import { formatHtml } from "@/lib/formatHtml";
import { modifyHtml } from "@/lib/modifyHtml";

// Nhãn rút gọn cho golden test: tối đa 4 từ đứng ngay trước key, bỏ ":" và số mục, rồi normalize.
// (Chỉ dùng để so cặp nhãn/key trong golden; eval/khai thác luật dùng labelOf với nhãn đầy đủ.)
function labelBefore(prefix: string): string {
  const words = prefix
    .replace(/\{\{\w+\}\}/g, " ")
    .replace(/:/g, " ")
    .split(/\s+/)
    .filter((w) => w !== "" && !/^\d+(\.\d+)*\.?$/.test(w));
  return normalize(words.slice(-4).join(" "));
}

type AutoKeyOpts = Parameters<typeof autoKey>[1];

/** Luồng đầy đủ như route: modifyHtml -> autoKey -> formatHtml. */
export async function runPipeline(raw: string, opts: AutoKeyOpts): Promise<string> {
  return formatHtml((await autoKey(modifyHtml(raw), opts)).html);
}

// Golden dùng "Emp_TaxNumber", key chuẩn là "Emp_Tax_Number" (alias duy nhất được phép).
const ALIAS: Record<string, string> = { Emp_Tax_Number: "Emp_TaxNumber" };

/** Với mỗi dòng, mỗi {{key}} thêm key vào tập của nhãn đứng trước nó. */
export function labelKeyPairs(html: string): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>();
  const lines = extractLines(parse(stripAutoKeyMarks(html)));
  for (const line of lines) {
    for (const m of line.text.matchAll(/\{\{(\w+)\}\}/g)) {
      const key = ALIAS[m[1]] ?? m[1];
      if (!isValidKey(key, "acacy")) continue;
      const label = labelBefore(line.text.slice(0, m.index));
      if (label === "") continue;
      if (!result.has(label)) result.set(label, new Set());
      result.get(label)!.add(key);
    }
  }
  return result;
}

/** Tập nhãn chuẩn hoá của mọi ":" trên các dòng (cùng cách tính nhãn với labelKeyPairs). */
export function labelsOfLines(html: string): Set<string> {
  const labels = new Set<string>();
  for (const line of extractLines(parse(html))) {
    for (const m of line.text.matchAll(/:/g)) {
      const label = labelBefore(line.text.slice(0, m.index));
      if (label !== "") labels.add(label);
    }
  }
  return labels;
}
