import { describe, expect, it } from "vitest";
import { colonLabels, labelBefore } from "@/lib/autoKey/eval/label";

describe("labelBefore", () => {
  it("lấy tối đa 4 từ cuối, bỏ số mục và key", () => {
    expect(labelBefore("1. Họ và tên: ")).toBe("ho va ten");
    expect(labelBefore("{{Emp_Name}} Ngày sinh")).toBe("ngay sinh");
    expect(labelBefore("a b c d e f")).toBe("c d e f");
  });
});
describe("colonLabels", () => {
  it("đánh dấu nhãn có / không có key phía sau", () => {
    expect(colonLabels("Họ tên: {{Emp_Name}} Giới tính: ……")).toEqual([
      { label: "ho ten", hasKey: true },
      { label: "gioi tinh", hasKey: false }, // labelBefore bỏ {{...}} đứng trước
    ]);
  });
});
