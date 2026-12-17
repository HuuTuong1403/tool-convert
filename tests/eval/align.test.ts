import { describe, expect, it } from "vitest";
import { alignLines } from "@/lib/autoKey/eval/align";

describe("alignLines", () => {
  it("ghép dòng giống nhau, bỏ qua dòng chèn thêm", () => {
    const out = ["Họ tên: ……", "Ngày sinh: ……", "Nơi sinh: ……"];
    const fin = ["Họ tên: {{Emp_Name}}", "Dòng mới hoàn toàn khác biệt", "Ngày sinh: {{Emp_Birthday}}", "Nơi sinh: {{Emp_Birthplace}}"];
    expect(alignLines(out, fin)).toEqual([[0, 0], [1, 2], [2, 3]]);
  });
  it("dòng bị sửa vài chữ vẫn ghép, dòng bị xoá không làm lệch dòng sau", () => {
    const out = ["Địa chỉ thường trú của người lao động: ……", "Dòng sẽ bị xoá đi", "Số CCCD: ……"];
    const fin = ["Địa chỉ thường trú người lao động: {{Emp_Address}}", "Số CCCD: {{Emp_Indentity_No}}"];
    expect(alignLines(out, fin)).toEqual([[0, 0], [2, 1]]);
  });
  it("khung rỗng chỉ ghép khi cả hai có key", () => {
    expect(alignLines(["{{Emp_Name}}"], ["{{Emp_Sex}}"])).toEqual([[0, 0]]);
    expect(alignLines(["……"], ["{{Emp_Sex}}"])).toEqual([]);
  });
  it("không ghép chéo thứ tự", () => {
    const pairs = alignLines(["A dong mot: x", "B dong hai: y"], ["B dong hai: y", "A dong mot: x"]);
    expect(pairs).toHaveLength(1);
  });
  it("gióng hai tài liệu 1500 dòng dưới 5000 ms", () => {
    const mk = (n: number, suffix: string) =>
      Array.from({ length: n }, (_, i) => `Điều khoản số ${i} về quyền lợi và nghĩa vụ mục ${(i * 7) % 13} ${suffix}`);
    const a = mk(1500, "gốc");
    const b = mk(1500, "sửa");
    const t = Date.now();
    const pairs = alignLines(a, b);
    expect(Date.now() - t).toBeLessThan(5000);
    expect(pairs.length).toBeGreaterThan(1000);
  });
});
