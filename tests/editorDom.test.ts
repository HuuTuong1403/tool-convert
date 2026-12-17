// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  clampFontSizePt,
  fitWidthPt,
  mergeWidthPlan,
  getFontSizeTargets,
  readFontSizePt,
  stepFontSizes,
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

describe("clampFontSizePt", () => {
  it("giới hạn [4, 72], làm tròn 0.5, NaN trả null", () => {
    expect(clampFontSizePt(3)).toBe(4);
    expect(clampFontSizePt(80)).toBe(72);
    expect(clampFontSizePt(12.3)).toBe(12.5);
    expect(clampFontSizePt(NaN)).toBeNull();
  });
});

describe("readFontSizePt", () => {
  it("đọc pt trực tiếp, đổi px sang pt", () => {
    const el = document.createElement("span");
    document.body.appendChild(el); // computed style cần element nằm trong document
    el.style.fontSize = "11pt";
    expect(readFontSizePt(el)).toBe(11);
    el.style.fontSize = "16px";
    expect(readFontSizePt(el)).toBe(12);
  });
});

describe("getFontSizeTargets", () => {
  const setup = () => {
    const root = document.createElement("div");
    root.innerHTML =
      "<p><span>một</span><span>hai</span><span></span><span>ba</span></p>";
    document.body.appendChild(root);
    const spans = Array.from(root.querySelectorAll("span"));
    return { root, spans };
  };

  it("range collapse trả span chứa con trỏ", () => {
    const { root, spans } = setup();
    const range = document.createRange();
    range.setStart(spans[1].firstChild!, 1);
    range.collapse(true);
    expect(getFontSizeTargets(range, root)).toEqual([spans[1]]);
  });

  it("range trải nhiều span, bỏ span rỗng", () => {
    const { root, spans } = setup();
    const range = document.createRange();
    range.setStart(spans[0].firstChild!, 0);
    range.setEnd(spans[3].firstChild!, 2);
    expect(getFontSizeTargets(range, root)).toEqual([
      spans[0],
      spans[1],
      spans[3],
    ]);
  });

  it("không có span thì rơi về phần tử đích", () => {
    const root = document.createElement("div");
    root.innerHTML = "<p>xin chào</p>";
    const p = root.querySelector("p")!;
    const range = document.createRange();
    range.setStart(p.firstChild!, 1);
    range.collapse(true);
    expect(getFontSizeTargets(range, root)).toEqual([p]);
  });
});

describe("fitWidthPt", () => {
  it("tính width pt vừa nội dung, không thu nhỏ width lớn hơn", () => {
    expect(fitWidthPt(400, "")).toBe(302);
    expect(fitWidthPt(400, "200pt")).toBe(302);
    expect(fitWidthPt(400, "350pt")).toBeNull();
    expect(fitWidthPt(400, "300px")).toBe(302);
    expect(fitWidthPt(400, "500px")).toBeNull();
    expect(fitWidthPt(400, "auto")).toBe(302);
  });
});

describe("mergeWidthPlan", () => {
  it("vừa chỗ trống trên trang: giữ một dòng, width như fitWidthPt", () => {
    expect(mergeWidthPlan(400, "", 500)).toEqual({ width: 302, wrap: false });
    expect(mergeWidthPlan(400, "350pt", 500)).toEqual({ width: null, wrap: false });
  });
  it("dài hơn chỗ trống trên trang: width = chỗ trống, xuống dòng", () => {
    expect(mergeWidthPlan(800, "", 450.6)).toEqual({ width: 450, wrap: true });
    expect(mergeWidthPlan(800, "700pt", 450)).toEqual({ width: 450, wrap: true });
  });
  it("không có trang (maxPt Infinity) thì như cũ", () => {
    expect(mergeWidthPlan(800, "", Infinity)).toEqual({ width: 602, wrap: false });
  });
});

describe("stepFontSizes", () => {
  const mk = (sizes: string[]) =>
    sizes.map((sz) => {
      const el = document.createElement("span");
      el.style.fontSize = sz;
      return el;
    });

  it("mỗi phần tử tự cộng/trừ 0.5pt theo cỡ riêng", () => {
    const els = mk(["16pt", "13pt"]);
    expect(stepFontSizes(els, 0.5)).toBe(true);
    expect(els.map((e) => e.style.fontSize)).toEqual(["16.5pt", "13.5pt"]);
    expect(stepFontSizes(els, -0.5)).toBe(true);
    expect(els.map((e) => e.style.fontSize)).toEqual(["16pt", "13pt"]);
  });

  it("trả false khi không có đích", () => {
    expect(stepFontSizes([], 0.5)).toBe(false);
  });

  it("trả false khi mọi phần tử đã ở giới hạn clamp", () => {
    const els = mk(["72pt", "72pt"]);
    expect(stepFontSizes(els, 0.5)).toBe(false);
    expect(els.map((e) => e.style.fontSize)).toEqual(["72pt", "72pt"]);
    const low = mk(["4pt"]);
    expect(stepFontSizes(low, -0.5)).toBe(false);
  });

  it("vẫn trả true khi chỉ một phần tử đổi được", () => {
    const els = mk(["72pt", "20pt"]);
    expect(stepFontSizes(els, 0.5)).toBe(true);
    expect(els.map((e) => e.style.fontSize)).toEqual(["72pt", "20.5pt"]);
  });
});
