import { describe, it, expect } from "vitest";
import { keyOccurrences, scoreCase, summarize } from "@/lib/autoKey/eval/score";

const div = (inner: string) => `<div class="awdiv">${inner}</div>`;
const mark = (src: string, key: string) => `<span data-autokey="${src}" data-autokey-src="">{{${key}}}</span>`;

describe("score", () => {
  it("nguồn rule / ai / sẵn có", () => {
    const lines = keyOccurrences(div(`Họ tên: ${mark("rule", "Emp_Name")} Giới tính: ${mark("ai", "Emp_Sex")} {{Emp_Code}}`));
    expect(lines[0].keys.map((k) => [k.key, k.source])).toEqual([["Emp_Name", "rule"], ["Emp_Sex", "ai"], ["Emp_Code", "san-co"]]);
    expect(lines[0].text).not.toContain("data-autokey");
    for (const k of lines[0].keys) expect(lines[0].text.slice(k.index, k.index + 2)).toBe("{{");
  });
  it("đủ loại đúng / sai / thiếu / thừa / không so được", () => {
    const out = div(`Họ tên: ${mark("rule", "Emp_Name")}`) + div(`Ngày sinh: ${mark("ai", "Emp_Sex")}`) + div(`Nơi sinh: ……`) + div(`Ghi chú: ${mark("rule", "Emp_Note")}`) + div(`Dòng chỉ có ở out ${mark("rule", "Emp_X")}`);
    const fin = div(`Họ tên: {{Emp_Name}}`) + div(`Ngày sinh: {{Emp_Birthday}}`) + div(`Nơi sinh: {{Emp_Birthplace}}`) + div(`Ghi chú:`) + div(`Một dòng hoàn toàn mới {{Emp_Y}}`);
    const s = scoreCase(out, fin);
    expect(s.counts).toEqual({ dung: 1, sai: 1, thieu: 1, thua: 1, khongSo: 2 });
    expect(s.bySource.rule).toEqual({ dung: 1, sai: 0, thua: 1 });
    expect(s.bySource.ai).toEqual({ dung: 0, sai: 1, thua: 0 });
    expect(s.precision).toBeCloseTo(1 / 3);
    expect(s.recall).toBeCloseTo(1 / 3);
    expect(s.errors.find((e) => e.type === "thieu")).toMatchObject({ expected: "Emp_Birthplace", label: "noi sinh", source: null });
  });
  it("key lặp trên một dòng và hai dòng giống nhau không ghép chéo", () => {
    const out = div(`Bên A: ${mark("rule", "Emp_Name")} Bên B: ……`) + div(`Ký tên ${mark("rule", "Emp_Name")}`) + div(`Ký tên ……`);
    const fin = div(`Bên A: {{Emp_Name}} Bên B: {{Emp_Name}}`) + div(`Ký tên {{Emp_Name}}`) + div(`Ký tên {{Emp_Name}}`);
    expect(scoreCase(out, fin).counts).toEqual({ dung: 2, sai: 0, thieu: 2, thua: 0, khongSo: 0 });
  });
  it("nhãn lỗi dùng labelOf (sau dấu hai chấm / }})", () => {
    const s = scoreCase(div(`Bên A: ${mark("rule", "Emp_Name")} Bên B: ……`), div(`Bên A: {{Emp_Name}} Bên B: {{Emp_Name}}`));
    expect(s.errors[0]).toMatchObject({ type: "thieu", label: "ben b" });
  });
  it("mẫu số 0 cho null; summarize cộng dồn", () => {
    const empty = scoreCase(div("Không có key"), div("Không có key"));
    expect(empty.precision).toBeNull();
    expect(empty.recall).toBeNull();
    const t = summarize([scoreCase(div(`A: ${mark("rule", "Emp_Name")}`), div("A: {{Emp_Name}}")), empty]);
    expect(t.counts.dung).toBe(1);
    expect(t.precision).toBe(1);
  });
});
