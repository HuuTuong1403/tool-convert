import { describe, expect, it } from "vitest";
import { dice, lineSkeleton } from "@/lib/autoKey/eval/skeleton";

describe("lineSkeleton", () => {
  it("bỏ key, chuỗi chấm, [?], gộp khoảng trắng", () => {
    expect(lineSkeleton("Họ tên: {{Emp_Name}}")).toBe("ho ten:");
    expect(lineSkeleton("Họ tên: ……………")).toBe("ho ten:");
    expect(lineSkeleton("Họ tên: .......  [?]")).toBe("ho ten:");
  });
});
describe("dice", () => {
  it("giống hệt = 1, khác hẳn = 0, gần giống > 0.8", () => {
    expect(dice("ho ten:", "ho ten:")).toBe(1);
    expect(dice("", "")).toBe(1);
    expect(dice("abc", "xyz")).toBe(0);
    expect(dice("ngay sinh cua nguoi lao dong:", "ngay sinh nguoi lao dong:")).toBeGreaterThan(0.8);
  });
});
