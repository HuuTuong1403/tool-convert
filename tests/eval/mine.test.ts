import { describe, it, expect, vi } from "vitest";

// Cho phép giả lập một key chỉ có ở Acacy (bộ key thật chỉ khác nhau ở Insal_Contract_Value_*)
const extra = vi.hoisted(() => ({ acacy: [] as { code: string; name: string }[] }));
vi.mock("@/lib/keyTemplate", async (orig) => {
  const mod = await orig<typeof import("@/lib/keyTemplate")>();
  return {
    ...mod,
    getTemplateKeys: (c: "acacy" | "spiral") =>
      c === "acacy" ? [...mod.getTemplateKeys(c), ...extra.acacy] : mod.getTemplateKeys(c),
  };
});

import { classifySuggestions, applySuggestions, escapeRegex, type MineInput, type Suggestion } from "@/lib/autoKey/eval/mine";
import { findKeyByName, validateRules } from "@/lib/autoKey/config";
import { getTemplateKeys, COMPANIES, type Company } from "@/lib/keyTemplate";
import type { RulesConfig } from "@/lib/autoKey/types";
import realRules from "../../key_rules.json";
import { parse } from "node-html-parser";
import { labelOf } from "@/lib/autoKey/eval/label";
import { runRules } from "@/lib/autoKey/rules";
import { extractLines } from "@/lib/autoKey/lines";

const baseRules = (): RulesConfig => ({
  labels: [
    { pattern: "^ho va ten$", key: "Emp_Name" },
    { pattern: "^noi sinh$", key: "Emp_Birthplace" },
  ],
  allowanceSynonyms: { acacy: {}, spiral: {} },
  mergeFields: {},
  mergeFieldPrefixesToStrip: [],
  contextRules: { probationLineKeywords: [], originalContractPatterns: [] },
});

type E = MineInput["errors"][number];
const err = (label: string, expected: string, o: Partial<E> = {}): E => ({
  type: "thieu", expected, actual: null, source: null, label,
  finalLine: `${label}: {{${expected}}}`, outLine: `${label}: ……`,
  caseName: "mau1", company: "acacy", ...o,
});
const run = (errors: E[], finals: MineInput["finals"] = [], opts?: { min?: number }) =>
  classifySuggestions({ errors, finals }, baseRules(), opts);

describe("classifySuggestions", () => {
  it("ap-dung: nhãn mới chưa có luật", () => {
    const [s] = run([err("ten nguoi lao dong", "Emp_Name")]);
    expect(s).toMatchObject({ kind: "ap-dung", label: "ten nguoi lao dong", key: "Emp_Name", company: "acacy", count: 1, cases: ["mau1"] });
    expect(s.example).toBe("ten nguoi lao dong: {{Emp_Name}}");
  });

  it("chỉ xét sai/thieu có label và expected", () => {
    const out = run([
      err("ten nguoi lao dong", "Emp_Name", { type: "thua" }),
      err("", "Emp_Name"),
      { ...err("abc xyz", "Emp_Name"), expected: null },
    ]);
    expect(out).toEqual([]);
  });

  it("mau-thuan: cùng nhãn, key khác giữa hai mẫu", () => {
    const out = run([
      err("chuc danh", "Emp_Position", { caseName: "mau1" }),
      err("chuc danh", "Insal_Position", { caseName: "mau2" }),
    ]);
    expect(out.map((s) => s.kind)).toEqual(["mau-thuan", "mau-thuan"]);
    expect(out[0].reason).toBeTruthy();
  });

  it("mau-thuan: nhãn khớp luật nhưng key khác", () => {
    const [s] = run([err("noi sinh", "Emp_Address")]);
    expect(s.kind).toBe("mau-thuan");
  });

  it("luat-co-khong-bat: nhãn khớp luật cùng key", () => {
    const [s] = run([err("ho va ten", "Emp_Name")]);
    expect(s.kind).toBe("luat-co-khong-bat");
  });

  it("phu-cap: đề xuất đồng nghĩa phụ cấp", () => {
    const [s] = run([err("phu cap dien thoai", "Insal_Contract_Value_2")]);
    expect(s.kind).toBe("phu-cap");
    expect(s.synonym?.name).toBe("dien thoai");
    expect(findKeyByName(s.synonym!.value, "acacy")).toBe("Insal_Contract_Value_2");
  });

  it("phu-cap: tên rỗng sau khi bỏ từ thừa thì rui-ro", () => {
    const [s] = run([err("phu cap", "Insal_Contract_Value_2")]);
    expect(s.kind).toBe("rui-ro");
    expect(s.reason).toBeTruthy();
  });

  it("key-mot-cong-ty: key không có ở công ty còn lại", () => {
    extra.acacy = [{ code: "Emp_OnlyAcacy", name: "Chỉ Acacy" }];
    try {
      const [s] = run([err("ghi chu rieng", "Emp_OnlyAcacy")]);
      expect(s.kind).toBe("key-mot-cong-ty");
    } finally {
      extra.acacy = [];
    }
  });

  it("rui-ro: nhãn một từ", () => {
    const [s] = run([err("so", "Emp_SocialInsNumber")]);
    expect(s.kind).toBe("rui-ro");
  });

  it("rui-ro: finals có dòng cùng nhãn nhưng không gắn key", () => {
    const finals = [{ caseName: "mau3", company: "spiral" as Company, html: "<div class='awdiv'><span>Mã số thuế: ……</span></div>" }];
    const [s] = run([err("ma so thue", "Emp_TaxNumber")], finals);
    expect(s.kind).toBe("rui-ro");
  });

  it("opts.min: nhóm ít lần gặp thành rui-ro, nêu số lần", () => {
    const [s] = run([err("ten nguoi lao dong", "Emp_Name")], [], { min: 2 });
    expect(s.kind).toBe("rui-ro");
    expect(s.reason).toContain("1");
    const out = run([err("ten nguoi lao dong", "Emp_Name"), err("ten nguoi lao dong", "Emp_Name", { caseName: "mau2" })], [], { min: 2 });
    expect(out[0]).toMatchObject({ kind: "ap-dung", count: 2, cases: ["mau1", "mau2"] });
  });
});

describe("escapeRegex / applySuggestions", () => {
  const sug = (o: Partial<Suggestion>): Suggestion => ({
    kind: "ap-dung", label: "x", key: "Emp_Name", company: "acacy", count: 1, cases: ["m"], example: "", ...o,
  });

  it("escapeRegex thoát ký tự đặc biệt", () => {
    expect(escapeRegex("ong/ba (1).")).toBe("ong/ba \\(1\\)\\.");
    const r = applySuggestions(baseRules(), [sug({ label: "ong/ba (1).", key: "Emp_Title" })]);
    expect(new RegExp(r.labels[2].pattern).test("ong/ba (1).")).toBe(true);
  });

  it("nối vào mục có sẵn, thêm mục mới, không sửa đầu vào", () => {
    const input = baseRules();
    const snapshot = JSON.parse(JSON.stringify(input));
    const r = applySuggestions(input, [
      sug({ label: "ten nguoi lao dong" }),
      sug({ label: "ngay cap", key: "Emp_IdDate" }),
      sug({ kind: "rui-ro", label: "bo qua", key: "Emp_X" }),
    ]);
    expect(r.labels[0].pattern).toBe("^ho va ten$|^ten nguoi lao dong$");
    expect(r.labels[2]).toEqual({ pattern: "^ngay cap$", key: "Emp_IdDate" });
    expect(r.labels).toHaveLength(3);
    expect(input).toEqual(snapshot);
  });

  it("không nối trùng nhánh đã có; cùng nhãn ở hai công ty chỉ thêm một lần", () => {
    const r = applySuggestions(baseRules(), [
      sug({ label: "ho va ten" }), // đã có trong pattern
      sug({ label: "ten nguoi lao dong", company: "acacy" }),
      sug({ label: "ten nguoi lao dong", company: "spiral" }),
      sug({ label: "ngay cap", key: "Emp_IdDate", company: "acacy" }),
      sug({ label: "ngay cap", key: "Emp_IdDate", company: "spiral" }),
    ]);
    expect(r.labels[0].pattern).toBe("^ho va ten$|^ten nguoi lao dong$");
    expect(r.labels[2]).toEqual({ pattern: "^ngay cap$", key: "Emp_IdDate" });
    expect(r.labels).toHaveLength(3);
    // Áp lại lần nữa trên kết quả: không đổi gì.
    expect(applySuggestions(r, [sug({ label: "ten nguoi lao dong" })])).toEqual(r);
  });

  it("nhãn dài ≥ 5 từ: luật khai thác gắn đúng dòng gốc, không gắn nhãn ngắn hơn", () => {
    const fin = "Địa chỉ thường trú của người lao động: {{Emp_PerAddress}}";
    const out = "Địa chỉ thường trú của người lao động: ……";
    const label = labelOf(fin.slice(0, fin.indexOf("{{")));
    expect(label).toBe("dia chi thuong tru cua nguoi lao dong");
    const rules = baseRules();
    const [s] = classifySuggestions({ errors: [err(label, "Emp_PerAddress", { finalLine: fin, outLine: out })], finals: [] }, rules);
    expect(s.kind).toBe("ap-dung");
    const next = applySuggestions(rules, [s]);
    const keysOf = (text: string) =>
      runRules(extractLines(parse(`<div class="awdiv"><span class="awspan">${text}</span></div>`)), "acacy", next).map((r) => r.key);
    expect(keysOf(out)).toEqual(["Emp_PerAddress"]);
    expect(keysOf("Của người lao động: ……")).toEqual([]);
  });

  it("phu-cap ghi vào allowanceSynonyms[company]", () => {
    const r = applySuggestions(baseRules(), [
      sug({ kind: "phu-cap", company: "acacy", key: "Insal_Contract_Value_2", synonym: { name: "dien thoai", value: "Phone Allowance" } }),
    ]);
    expect(r.allowanceSynonyms.acacy["dien thoai"]).toBe("Phone Allowance");
  });

  it("key_rules.json thật sau khi áp vẫn hợp lệ", () => {
    const codes = Object.fromEntries(COMPANIES.map((c) => [c, new Set(getTemplateKeys(c).map((k) => k.code))])) as Record<Company, Set<string>>;
    const before = JSON.stringify(realRules);
    const r = applySuggestions(realRules as unknown as RulesConfig, [sug({ label: "ten day du cua nguoi lao dong", key: "Emp_Name" })]);
    expect(() => validateRules(r, codes)).not.toThrow();
    expect(JSON.stringify(realRules)).toBe(before);
  });
});
