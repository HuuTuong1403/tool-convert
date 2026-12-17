import { describe, expect, it } from "vitest";
import { colonLabels, labelBefore, labelOf } from "@/lib/autoKey/eval/label";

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
describe("labelOf", () => {
  it("bỏ đuôi chấm / dấu hai chấm, chỉ lấy phần sau ':' hoặc key gần nhất", () => {
    expect(labelOf("Họ tên: {{Emp_Name}} Giới tính: ")).toBe("gioi tinh");
    expect(labelOf("Họ tên: …… Giới tính:")).toBe("gioi tinh");
    expect(labelOf("1. Họ và tên: ")).toBe("ho va ten");
    expect(labelOf("Nơi sinh ……… ")).toBe("noi sinh");
  });
});
describe("colonLabels (nhãn đứng sau chuỗi chấm)", () => {
  it("không có key nào", () => {
    expect(colonLabels("Họ tên: …… Giới tính: ……")).toEqual([
      { label: "ho ten", hasKey: false },
      { label: "gioi tinh", hasKey: false },
    ]);
  });
});
