import { describe, it, expect } from "vitest";
import rawRules from "../../key_rules.json";
import { templateKeys } from "@/lib/keyTemplate";
import {
  rulesConfig,
  validateRules,
  isValidKey,
  findKeyByEnglishName,
  templateKeyList,
} from "@/lib/autoKey/config";

const codes = new Set(templateKeys.map((k) => k.code));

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
  it("findKeyByEnglishName", () => {
    expect(findKeyByEnglishName("Phone_Allowance")).toBe("Insal_Contract_Value_2");
    expect(findKeyByEnglishName("Meal_Allowance_month")).toBe("Insal_Contract_Value_1");
    expect(findKeyByEnglishName("Petrol Allowance")).toBe("Insal_Contract_Value_14");
    expect(findKeyByEnglishName("Meal Allowance (month)")).toBe("Insal_Contract_Value_1");
    expect(findKeyByEnglishName("Khong co")).toBeNull();
  });
  it("isValidKey", () => {
    expect(isValidKey("Insal_Contract_Value_2_New")).toBe(true);
    expect(isValidKey("Insal_Date_New")).toBe(true);
    expect(isValidKey("Emp_Name_New")).toBe(false);
    expect(isValidKey("Emp_TaxNumber")).toBe(true);
    expect(isValidKey("Insal_Date_Day_New")).toBe(false);
  });
  it("file thật hợp lệ", () => {
    expect(rulesConfig.labels.length).toBeGreaterThanOrEqual(25);
    for (const l of rulesConfig.labels) expect(() => new RegExp(l.pattern)).not.toThrow();
    expect(templateKeyList().length).toBe(templateKeys.length);
  });
});
