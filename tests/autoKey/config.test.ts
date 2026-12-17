import { describe, it, expect } from "vitest";
import rawRules from "../../key_rules.json";
import { COMPANIES, getTemplateKeys, type Company } from "@/lib/keyTemplate";
import {
  rulesConfig,
  validateRules,
  isValidKey,
  isTemplateKey,
  findKeyByName,
  findKeyByStrippedName,
  templateKeyList,
} from "@/lib/autoKey/config";

const codes = Object.fromEntries(
  COMPANIES.map((c) => [c, new Set(getTemplateKeys(c).map((k) => k.code))]),
) as Record<Company, Set<string>>;

describe("config", () => {
  it("ném lỗi khi key không tồn tại", () => {
    expect(() =>
      validateRules({ ...rawRules, labels: [{ pattern: "^x$", key: "Emp_Khong_Co" }] }, codes),
    ).toThrow("key_rules.json: key không tồn tại: Emp_Khong_Co");
  });
  it("kiểm tra cả mergeFields", () => {
    expect(() =>
      validateRules({ ...rawRules, mergeFields: { a: "Sai_Key" } }, codes),
    ).toThrow("Sai_Key");
  });
  it("ném lỗi khi labels chứa key chỉ có ở một công ty", () => {
    const fake = {
      acacy: new Set(["Emp_Name", "Insal_Contract_Value_1"]),
      spiral: new Set(["Emp_Name"]),
    };
    expect(() =>
      validateRules({ ...rawRules, mergeFields: {}, labels: [{ pattern: "^x$", key: "Insal_Contract_Value_1" }] }, fake),
    ).toThrow("Insal_Contract_Value_1");
  });
  it("findKeyByName", () => {
    expect(findKeyByName("Phone_Allowance", "acacy")).toBe("Insal_Contract_Value_2");
    expect(findKeyByName("Meal_Allowance_month", "acacy")).toBe("Insal_Contract_Value_1");
    expect(findKeyByName("Petrol Allowance", "acacy")).toBe("Insal_Contract_Value_14");
    expect(findKeyByName("Meal Allowance (month)", "acacy")).toBe("Insal_Contract_Value_1");
    expect(findKeyByName("Khong co", "acacy")).toBeNull();
    expect(findKeyByName("Phone Allowance", "spiral")).toBeNull();
    expect(findKeyByName("Phụ cấp cơm", "spiral")).toBe("Insal_Contract_Value_01");
  });
  it("findKeyByStrippedName", () => {
    expect(findKeyByStrippedName("chuyen can", "spiral")).toBe("Insal_Contract_Value_15");
    expect(findKeyByStrippedName("Phụ cấp chuyên cần", "spiral")).toBe("Insal_Contract_Value_15");
    expect(findKeyByStrippedName("abc", "spiral")).toBeNull();
  });
  it("findKeyByStrippedName trả null khi mơ hồ", () => {
    const keys = [
      { code: "A", name: "Giá trị: Phụ cấp xe" },
      { code: "B", name: "Giá trị: Hỗ trợ xe" },
    ];
    expect(findKeyByStrippedName("xe", "spiral", keys)).toBeNull();
    expect(findKeyByStrippedName("xe", "spiral", [keys[0]])).toBe("A");
  });
  it("findKeyByStrippedName chỉ xét key Insal_Contract_Value_* của công ty (I-1)", () => {
    const acacyPc = findKeyByStrippedName("Phụ cấp chức vụ", "acacy");
    expect(acacyPc ?? "").not.toMatch(/^Insal_Insurance_/);
    expect(findKeyByStrippedName("Các khoản bổ sung", "acacy") ?? "").not.toMatch(/^Insal_Insurance_/);
    expect(findKeyByStrippedName("Các khoản bổ sung", "spiral") ?? "").not.toMatch(/^Insal_Insurance_/);
    expect(findKeyByStrippedName("Phụ cấp chức vụ", "spiral")).toBe("Insal_Contract_Value_20");
  });
  it("isValidKey", () => {
    expect(isValidKey("Insal_Contract_Value_2_New", "acacy")).toBe(true);
    expect(isValidKey("Insal_Date_New", "acacy")).toBe(true);
    expect(isValidKey("Emp_Name_New", "acacy")).toBe(false);
    expect(isValidKey("Emp_TaxNumber", "acacy")).toBe(true);
    expect(isValidKey("Insal_Date_Day_New", "acacy")).toBe(false);
    expect(isValidKey("Insal_Contract_Value_01_New", "spiral")).toBe(true);
  });
  it("isTemplateKey theo công ty", () => {
    expect(isTemplateKey("Insal_Contract_Value_01", "spiral")).toBe(true);
    expect(isTemplateKey("Insal_Contract_Value_01", "acacy")).toBe(false);
  });
  it("file thật hợp lệ", () => {
    expect(rulesConfig.labels.length).toBeGreaterThanOrEqual(25);
    for (const l of rulesConfig.labels) expect(() => new RegExp(l.pattern)).not.toThrow();
    expect(templateKeyList("acacy").length).toBe(145);
  });
});
