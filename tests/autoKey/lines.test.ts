import { describe, expect, it } from "vitest";
import { parse } from "node-html-parser";
import { extractLines, segmentAt, takenRanges } from "@/lib/autoKey/lines";

describe("extractLines", () => {
  it("mỗi awdiv là một dòng, giải mã entity, ánh xạ ký tự -> span", () => {
    const root = parse(
      `<div class="awdiv"><span class="awspan" style="left:0pt">Ngày sinh</span><span class="awspan" style="left:127.6pt">:</span></div><div class="awdiv"><span class="awspan">A &amp; B</span></div>`,
    );
    const lines = extractLines(root);
    expect(lines.map((l) => l.text)).toEqual(["Ngày sinh:", "A & B"]);
    expect(lines.map((l) => l.index)).toEqual([0, 1]);
    expect(segmentAt(lines[0], 9)!.el.getAttribute("style")).toBe("left:127.6pt");
    expect(segmentAt(lines[0], 0)!.el.getAttribute("style")).toBe("left:0pt");
    expect(segmentAt(lines[0], 10)).toBeUndefined();
    expect(segmentAt(lines[0], -1)).toBeUndefined();
  });

  it("không có awdiv thì dùng p/li/td/div lá", () => {
    expect(
      extractLines(parse("<p>Họ và tên: […]</p><p>Ngày sinh:</p>")).map((l) => l.text),
    ).toEqual(["Họ và tên: […]", "Ngày sinh:"]);
    const lines = extractLines(parse("<div><p>a</p><ul><li>b</li></ul><table><tr><td>c</td></tr></table></div>"));
    expect(lines.map((l) => l.text)).toEqual(["a", "b", "c"]);
  });

  it("bỏ qua TextNode trong data-autokey nhưng giữ chữ trong text", () => {
    const root = parse(
      `<div class="awdiv"><span>Tên: </span><span data-autokey="rule">{{Name}}</span><span> hết</span></div>`,
    );
    const [line] = extractLines(root);
    expect(line.text).toBe("Tên: {{Name}} hết");
    expect(line.segments).toHaveLength(2);
    expect(segmentAt(line, 7)).toBeUndefined();
    expect(takenRanges(line)).toEqual([[5, 13]]);
  });

  it("awdiv lồng nhau: mỗi TextNode chỉ thuộc đúng một dòng (awdiv gần nhất)", () => {
    const root = parse(
      `<div class="awdiv awpage"><div class="awdiv"><span>Số: </span><div class="awdiv"><span>{{A}}</span></div><span>hết</span></div></div>`,
    );
    const lines = extractLines(root);
    expect(lines.map((l) => l.text)).toEqual(["", "Số: hết", "{{A}}"]);
    const all = lines.flatMap((l) => l.segments.map((s) => s.el.childNodes[s.textIndex]));
    expect(new Set(all).size).toBe(all.length);
  });
});
