// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  deleteAcrossSpans,
  deleteSelectionAcrossSpans,
  mergeSpanTexts,
  normalizeEditedLine,
} from "@/lib/editorDom";

describe("mergeSpanTexts", () => {
  it("chỉ giữ một khoảng trắng ở chỗ nối", () => {
    expect(mergeSpanTexts(["Ngày", " sinh ", ": "])).toBe("Ngày sinh :");
    expect(mergeSpanTexts(["Số CCCD", ":", "{{Emp_Indentity_No}}"])).toBe(
      "Số CCCD : {{Emp_Indentity_No}}"
    );
    expect(mergeSpanTexts(["a  ", "  b\t", "c"])).toBe("a b c");
    expect(mergeSpanTexts(["a  b"])).not.toMatch(/ {2}/);
  });

  it("không đụng tới chữ bên trong {{...}}", () => {
    expect(mergeSpanTexts(["x", "{{A  B}}"])).toBe("x {{A  B}}");
  });
});

describe("deleteAcrossSpans", () => {
  it("Backspace ở đầu span không dời chữ giữa các span", () => {
    document.body.innerHTML = `<div id="r"><div class="awdiv"><span class="awspan" style="left:0pt">Ngày sinh </span><span class="awspan" style="left:127.6pt">: x</span></div></div>`;
    const [a, b] = document.querySelectorAll<HTMLElement>(".awspan");
    const range = document.createRange();
    range.setStart(b.firstChild!, 0);
    range.collapse(true);
    const next = deleteAcrossSpans(document.getElementById("r")!, range, "backward");
    expect(a.textContent).toBe("Ngày sinh");
    expect(b.style.left).toBe("127.6pt");
    expect(document.querySelectorAll(".awdiv span").length).toBe(2);
    expect(next).not.toBeNull();
    const mid = document.createRange();
    mid.setStart(b.firstChild!, 1);
    mid.collapse(true);
    expect(deleteAcrossSpans(document.getElementById("r")!, mid, "backward")).toBeNull();
  });

  it("Delete ở cuối span xoá ký tự đầu span sau, xoá span nếu hết chữ", () => {
    document.body.innerHTML = `<div id="r"><div class="awdiv"><span class="awspan">ab</span><span class="awspan">c</span></div></div>`;
    const [a, b] = document.querySelectorAll<HTMLElement>(".awspan");
    const range = document.createRange();
    range.setStart(a.firstChild!, 2);
    range.collapse(true);
    const next = deleteAcrossSpans(document.getElementById("r")!, range, "forward");
    expect(next).not.toBeNull();
    expect(a.textContent).toBe("ab");
    expect(document.querySelectorAll(".awspan").length).toBe(1);
    expect(b.isConnected).toBe(false);
  });
});

describe("deleteSelectionAcrossSpans", () => {
  it("xoá phần chọn trong từng span, giữ nguyên số span", () => {
    document.body.innerHTML = `<div id="r"><div class="awdiv"><span class="awspan">abcd</span><span class="awspan">efgh</span></div></div>`;
    const [a, b] = document.querySelectorAll<HTMLElement>(".awspan");
    const range = document.createRange();
    range.setStart(a.firstChild!, 2);
    range.setEnd(b.firstChild!, 2);
    const next = deleteSelectionAcrossSpans(document.getElementById("r")!, range);
    expect(next).not.toBeNull();
    expect(a.textContent).toBe("ab");
    expect(b.textContent).toBe("gh");
  });
});

describe("normalizeEditedLine", () => {
  it("gỡ span thừa, bỏ br, giữ span data-autokey", () => {
    document.body.innerHTML = `<div class="awdiv"><span class="awspan">Ngày<span style="font-size:11pt">sinh</span><span data-autokey="rule">{{Emp_Birthday}}</span><br></span></div>`;
    normalizeEditedLine(document.querySelector<HTMLElement>(".awdiv")!);
    const s = document.querySelector(".awspan")!;
    expect(s.innerHTML).toBe(`Ngàysinh<span data-autokey="rule">{{Emp_Birthday}}</span>`);
  });

  it("giữ caret đúng offset sau khi gỡ span thừa", () => {
    document.body.innerHTML = `<div class="awdiv"><span class="awspan">ab<span style="font-size:11pt">cd</span>ef</span></div>`;
    const line = document.querySelector<HTMLElement>(".awdiv")!;
    const inner = line.querySelector("span span")!;
    const r = document.createRange();
    r.setStart(inner.firstChild!, 2);
    r.collapse(true);
    const sel = document.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(r);

    expect(normalizeEditedLine(line)).toBe(true);
    const after = sel.getRangeAt(0);
    expect(after.startContainer.textContent).toBe("abcdef");
    expect(after.startOffset).toBe(4);
  });

  it("dòng sạch thì không đụng DOM hay selection", () => {
    document.body.innerHTML = `<div class="awdiv"><span class="awspan">abc<span data-autokey="rule">{{K}}</span></span></div>`;
    const line = document.querySelector<HTMLElement>(".awdiv")!;
    const text = line.querySelector(".awspan")!.firstChild!;
    const r = document.createRange();
    r.setStart(text, 1);
    r.collapse(true);
    const sel = document.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(r);
    const html = line.innerHTML;

    expect(normalizeEditedLine(line)).toBe(false);
    expect(line.innerHTML).toBe(html);
    expect(sel.getRangeAt(0).startContainer).toBe(text);
    expect(sel.getRangeAt(0).startOffset).toBe(1);
  });
});
