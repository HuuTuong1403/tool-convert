import { describe, expect, it } from "vitest";
import { colonLabels, labelOf } from "@/lib/autoKey/eval/label";
import { labelName } from "@/lib/autoKey/normalize";

describe("colonLabels", () => {
  it("đánh dấu nhãn có / không có key phía sau", () => {
    expect(colonLabels("Họ tên: {{Emp_Name}} Giới tính: ……")).toEqual([
      { label: "ho ten", hasKey: true },
      { label: "gioi tinh", hasKey: false }, // không lấy chữ của trường trước "}}"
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

  it("giữ nguyên toàn bộ nhãn dài (không cắt 4 từ), giống nhãn runtime", () => {
    const raw = "Địa chỉ thường trú của người lao động";
    expect(labelOf(`${raw}: `)).toBe("dia chi thuong tru cua nguoi lao dong");
    expect(labelOf(`${raw}: `)).toBe(labelName(raw));
  });

  it("trường hợp cạnh: rỗng, chỉ có chỗ trống, [...] và số mục nhiều cấp", () => {
    expect(labelOf("")).toBe("");
    expect(labelOf("……: ")).toBe("");
    expect(labelOf("{{Emp_Name}} ")).toBe("");
    expect(labelOf("Họ tên: [……] Giới tính: ")).toBe("gioi tinh");
    expect(labelOf("2.1. Chức danh: ")).toBe("chuc danh");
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
