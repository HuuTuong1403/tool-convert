import { describe, expect, it } from "vitest";
import { parse } from "node-html-parser";
import { extractLines } from "@/lib/autoKey/lines";
import { applyReplacements } from "@/lib/autoKey/apply";
import { stripAutoKeyMarks } from "@/lib/autoKey/strip";
import type { Line, Replacement } from "@/lib/autoKey/types";

const run = (html: string, reps: (lines: Line[]) => Replacement[]) => {
  const root = parse(html);
  const lines = extractLines(root);
  applyReplacements(lines, reps(lines));
  return root.toString();
};

describe("applyReplacements + stripAutoKeyMarks", () => {
  const out = run(
    `<div class="awdiv"><span class="awspan" style="left:0pt">Ngày sinh</span><span class="awspan" style="left:127.6pt">:</span></div>`,
    () => [{ lineIndex: 0, start: 10, end: 10, key: "Emp_Birthday", source: "rule", original: "", mode: "append" }],
  );

  it("append chèn sau dấu hai chấm, giữ nguyên style span", () => {
    expect(out).toBe(
      `<div class="awdiv"><span class="awspan" style="left:0pt">Ngày sinh</span><span class="awspan" style="left:127.6pt">: <span data-autokey="rule" data-autokey-src="">{{Emp_Birthday}}</span></span></div>`,
    );
  });

  it("giữ nguyên entity quanh chỗ chèn (không escape hai lần)", () => {
    const amp = run(
      `<div class="awdiv"><span class="awspan">A &amp; B «Lương_HĐLĐ» &lt;x&gt;</span></div>`,
      () => [{ lineIndex: 0, start: 6, end: 18, key: "Insal_Contract_Salary", source: "rule", original: "«Lương_HĐLĐ»", mode: "replace" }],
    );
    expect(amp).toContain(
      `A &amp; B <span data-autokey="rule" data-autokey-src="«Lương_HĐLĐ»">{{Insal_Contract_Salary}}</span> &lt;x&gt;`,
    );
  });

  it("vắt qua nhiều span", () => {
    const multi = run(
      `<div class="awdiv"><span class="awspan">Tại……</span><span class="awspan">……</span></div>`,
      () => [{ lineIndex: 0, start: 3, end: 7, key: null, source: "unknown", original: "…………", mode: "replace" }],
    );
    expect(multi).toBe(
      `<div class="awdiv"><span class="awspan">Tại<span data-autokey="unknown">…………</span></span><span class="awspan"></span></div>`,
    );
  });

  it("unknown rỗng chèn [?]", () => {
    expect(
      run(`<div class="awdiv"><span class="awspan">Tại:</span></div>`, () => [
        { lineIndex: 0, start: 4, end: 4, key: null, source: "unknown", original: "", mode: "append" },
      ]),
    ).toContain(`Tại: <span data-autokey="unknown">[?]</span>`);
  });

  it("nhiều chỗ thay trong cùng một span", () => {
    const r = run(`<div class="awdiv"><span class="awspan">a «X» b «Y» c</span></div>`, () => [
      { lineIndex: 0, start: 2, end: 5, key: "Emp_A", source: "rule", original: "«X»", mode: "replace" },
      { lineIndex: 0, start: 8, end: 11, key: "Emp_B", source: "rule", original: "«Y»", mode: "replace" },
    ]);
    expect(r).toBe(
      `<div class="awdiv"><span class="awspan">a <span data-autokey="rule" data-autokey-src="«X»">{{Emp_A}}</span> b <span data-autokey="rule" data-autokey-src="«Y»">{{Emp_B}}</span> c</span></div>`,
    );
  });

  it("strip", () => {
    expect(stripAutoKeyMarks(out)).toBe(
      `<div class="awdiv"><span class="awspan" style="left:0pt">Ngày sinh</span><span class="awspan" style="left:127.6pt">: {{Emp_Birthday}}</span></div>`,
    );
    expect(stripAutoKeyMarks(`a: <span data-autokey="unknown">[?]</span>`)).toBe("a: ");
    expect(stripAutoKeyMarks(`<span data-autokey="unknown">«X»</span>`)).toBe("«X»");
    expect(stripAutoKeyMarks(stripAutoKeyMarks(out))).toBe(stripAutoKeyMarks(out));
  });
});
