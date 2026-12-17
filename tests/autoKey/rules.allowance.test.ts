import { describe, expect, it } from "vitest";
import { parse } from "node-html-parser";
import { extractLines } from "@/lib/autoKey/lines";
import { runRules } from "@/lib/autoKey/rules";
import type { Company } from "@/lib/keyTemplate";

// Một dòng awdiv có một span
const L = (text: string) => `<div class="awdiv"><span class="awspan">${text}</span></div>`;
const run = (text: string, company: Company) => runRules(extractLines(parse(L(text))), company);

describe("runRules: phụ cấp theo công ty", () => {
  it("Spiral: synonyms", () => {
    expect(run("Phụ cấp cơm: …… đồng/tháng", "spiral")[0].key).toBe("Insal_Contract_Value_01");
  });
  it("Acacy: synonyms", () => {
    expect(run("Tiền điện thoại: …… đồng/tháng", "acacy")[0].key).toBe("Insal_Contract_Value_2");
  });
  it("Spiral: khớp theo tên đã bỏ từ thừa khi không có trong synonyms", () => {
    expect(run("Phụ cấp chuyên cần: …… đồng/tháng", "spiral")[0].key).toBe("Insal_Contract_Value_15");
  });
  it("Spiral: tên không có thì unknown", () => {
    const r = run("Phụ cấp abc: …… đồng/tháng", "spiral")[0];
    expect([r.key, r.source]).toEqual([null, "unknown"]);
  });
});
