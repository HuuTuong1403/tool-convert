import { describe, expect, it } from "vitest";
import { filterInlineStyle, rewriteAwpageRule } from "@/lib/cleanHtml";
import { modifyHtml } from "@/lib/modifyHtml";
import { formatHtml } from "@/lib/formatHtml";
import { loadFixture } from "./helpers/pipeline";

describe("filterInlineStyle", () => {
  it("bỏ transform, line-height, letter-spacing", () => {
    expect(
      filterInlineStyle(
        "font-size:11pt; left:54pt; top:0.47pt; line-height:12.18pt; letter-spacing:0.49pt; transform:matrix(0.89,0,0,1,0,0); -webkit-transform:matrix(1,0,0,1,0,0)"
      )
    ).toBe("font-size:11pt; left:54pt; top:0.47pt");
  });
  it("giữ text-transform và transform-origin, bỏ clip", () => {
    expect(
      filterInlineStyle("text-transform:uppercase; transform-origin:0 0; clip:rect(0,0,0,0)")
    ).toBe("text-transform:uppercase; transform-origin:0 0");
  });
  it("trả null khi rỗng, không phân biệt hoa thường", () => {
    expect(filterInlineStyle("LINE-HEIGHT:1;Letter-Spacing:2pt")).toBeNull();
  });
});

describe("rewriteAwpageRule", () => {
  it("dạng gọn", () => {
    const compact =
      ".awpage { position:relative; border:solid 1pt black; margin:10pt auto 10pt auto; overflow:hidden; }@media print { .awpage { page-break-after:always; margin:0pt; padding:0pt; } }";
    const out = rewriteAwpageRule(compact);
    expect(out).toMatch(/\.awpage \{[^}]*margin:0 auto[^}]*\}/);
    expect(out.split("@media")[0]).not.toMatch(/border/);
    expect(out).toContain(
      "@media print { .awpage { page-break-after:always; margin:0pt; padding:0pt; } }"
    );
  });
  it("dạng dài của Aspose bản cũ", () => {
    expect(
      rewriteAwpageRule(
        ".awpage { position: relative; border-top-color: black; border-top-style: solid; margin-top: 10pt; margin-right: auto; overflow-x: hidden; }"
      )
    ).toMatch(/^\.awpage \{ position: ?relative; ?overflow-x: ?hidden; ?margin:0 auto; ?\}$/);
  });
});

describe("tích hợp", () => {
  const html = modifyHtml(loadFixture("ULVNPP.golden.html"));
  it("không còn transform/line-height/letter-spacing", () => {
    expect(html).not.toMatch(/(?:^|[;\s"])(?:-\w+-)?transform\s*:/);
    expect(html).not.toMatch(/line-height|letter-spacing/);
  });
  it("formatHtml idempotent", () => {
    expect(formatHtml(formatHtml(html))).toBe(formatHtml(html));
  });
  it("giữ hành vi bọc key cũ", () => {
    expect(html).toContain("{{Emp_Name}}");
  });
});
