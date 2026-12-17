import { describe, expect, it } from "vitest";
import { buildKeys } from "../scripts/build-keys.mjs";

const H = ["Khóa", "Mô tả"];

describe("buildKeys", () => {
  it("bỏ dòng trùng, trim, bỏ Insal_Contract_Name_*", () => {
    expect(
      buildKeys([
        H,
        [" Emp_Name ", "Tên"],
        ["Emp_Name", "Tên"],
        ["Insal_Contract_Name_1", "Tên: A"],
        ["", ""],
        ["Insal_Contract_Value_1", "Giá trị: A"],
      ]),
    ).toEqual([
      { code: "Emp_Name", name: "Tên" },
      { code: "Insal_Contract_Value_1", name: "Giá trị: A" },
    ]);
  });

  it("throw khi một mã có hai mô tả", () => {
    expect(() => buildKeys([H, ["Emp_Name", "A"], ["Emp_Name", "B"]])).toThrow(/Emp_Name/);
  });
});
