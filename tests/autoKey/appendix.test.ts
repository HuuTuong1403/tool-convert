import { describe, it, expect } from "vitest";
import { applyAppendix } from "@/lib/autoKey/appendix";
import { isValidKey } from "@/lib/autoKey/config";
import type { Line, Replacement } from "@/lib/autoKey/types";

const rep = (key: string, lineIndex = 0): Replacement => ({
  lineIndex,
  start: 0,
  end: 0,
  key,
  source: "rule",
  original: "",
  mode: "append",
});
const lines = [
  { text: "1.2 Mức lương chính:" },
  { text: "Căn cứ Hợp đồng lao động số: {{Insal_Sign}} ngày" },
] as Line[];
const keys = (ks: string[], li = 0) =>
  applyAppendix(ks.map((k) => rep(k, li)), lines).map((r) => r.key);

describe("applyAppendix", () => {
  it("thêm _New cho các key quy định", () => {
    expect(
      keys(["Insal_Contract_Salary", "Insal_Contract_Value_2", "Insal_WorkingLocation", "Insal_Position", "Insal_Date"]),
    ).toEqual(["Insal_Contract_Salary_New", "Insal_Contract_Value_2_New", "Insal_WorkingLocation_New", "Insal_Position_New", "Insal_Date_New"]);
  });
  it("giữ Insal_Date ở dòng tham chiếu hợp đồng gốc", () => {
    expect(keys(["Insal_Date"], 1)).toEqual(["Insal_Date"]);
  });
  it("không đổi key khác và key đã có _New", () => {
    expect(keys(["Emp_Name", "Insal_Sign", "Insal_Date_Day", "Insal_Begin_Probation", "Insal_Contract_Salary_New"]))
      .toEqual(["Emp_Name", "Insal_Sign", "Insal_Date_Day", "Insal_Begin_Probation", "Insal_Contract_Salary_New"]);
  });
  it("giữ nguyên replacement unknown", () => {
    expect(applyAppendix([{ ...rep("x"), key: null, source: "unknown" }], lines)[0].key).toBeNull();
  });
  it("không sửa mảng đầu vào", () => {
    const input = [rep("Insal_Position")];
    applyAppendix(input, lines);
    expect(input[0].key).toBe("Insal_Position");
  });
  it("key sinh ra luôn hợp lệ theo isValidKey", () => {
    const out = keys(["Insal_Contract_Salary", "Insal_Contract_Value_2", "Insal_WorkingLocation", "Insal_Position", "Insal_Date"]);
    out.forEach((k) => expect(isValidKey(k as string, "acacy")).toBe(true));
  });
});
