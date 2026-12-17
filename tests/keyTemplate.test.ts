import { describe, expect, it } from "vitest";
import { getTemplateKeys, isCompany } from "@/lib/keyTemplate";

describe("getTemplateKeys", () => {
  it("đúng số lượng key mỗi công ty", () => {
    expect(getTemplateKeys("acacy")).toHaveLength(145);
    expect(getTemplateKeys("spiral")).toHaveLength(129);
  });

  it("không trùng mã và không có Insal_Contract_Name_*", () => {
    for (const c of ["acacy", "spiral"] as const) {
      const codes = getTemplateKeys(c).map((k) => k.code);
      expect(new Set(codes).size).toBe(codes.length);
      expect(codes.some((x) => x.startsWith("Insal_Contract_Name_"))).toBe(false);
    }
  });

  it("tên Insal_Contract_Value_2 khác nhau theo công ty", () => {
    const name = (c: "acacy" | "spiral") =>
      getTemplateKeys(c).find((k) => k.code === "Insal_Contract_Value_2")?.name;
    expect(name("acacy")).toBe("Giá trị: Phone Allowance");
    expect(name("spiral")).toBe("Giá trị: 1 Months");
  });

  it("isCompany", () => {
    expect(isCompany("acacy")).toBe(true);
    expect(isCompany("spiral")).toBe(true);
    expect(isCompany("Acacy")).toBe(false);
    expect(isCompany(undefined)).toBe(false);
  });
});
