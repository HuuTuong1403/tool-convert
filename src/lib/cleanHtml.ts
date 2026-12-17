/** Thuộc tính style bị bỏ (khớp chính xác tên, không phân biệt hoa thường). */
const DROPPED_STYLE_PROPS = new Set([
  "transform",
  "-webkit-transform",
  "-moz-transform",
  "-ms-transform",
  "-o-transform",
  "line-height",
  "letter-spacing",
  "clip",
]);

/** Lọc thuộc tính style inline; trả null khi không còn gì. */
export function filterInlineStyle(style: string): string | null {
  const kept: string[] = [];
  for (const part of style.split(";")) {
    const decl = part.trim();
    if (!decl) continue;
    const colon = decl.indexOf(":");
    const name = (colon === -1 ? decl : decl.slice(0, colon)).trim().toLowerCase();
    if (DROPPED_STYLE_PROPS.has(name)) continue;
    kept.push(decl);
  }
  return kept.length ? kept.join("; ") : null;
}

const isDroppedAwpageProp = (name: string) =>
  /^border(-|$)/.test(name) || /^margin(-|$)/.test(name);

/**
 * Viết lại luật `.awpage` ở cấp gốc: bỏ border*, margin* rồi thêm `margin:0 auto`.
 * Luật `.awpage` trong `@media print` (độ sâu > 0) và mọi phần khác giữ nguyên.
 */
export function rewriteAwpageRule(css: string): string {
  let out = "";
  let depth = 0;
  let segStart = 0; // đầu selector ở độ sâu 0
  let i = 0;
  while (i < css.length) {
    const ch = css[i];
    if (ch === "{") {
      if (depth === 0 && css.slice(segStart, i).trim() === ".awpage") {
        const end = css.indexOf("}", i);
        if (end !== -1 && !css.slice(i + 1, end).includes("{")) {
          const kept = css
            .slice(i + 1, end)
            .split(";")
            .map((d) => d.trim())
            .filter((d) => {
              if (!d) return false;
              const name = d.slice(0, Math.max(d.indexOf(":"), 0) || d.length).trim().toLowerCase();
              return !isDroppedAwpageProp(name);
            });
          out += css.slice(segStart, i) + "{ " + [...kept, "margin:0 auto"].join("; ") + "; }";
          i = end + 1;
          segStart = i;
          continue;
        }
      }
      depth++;
    } else if (ch === "}") {
      depth = Math.max(0, depth - 1);
      if (depth === 0) {
        out += css.slice(segStart, i + 1);
        segStart = i + 1;
      }
    }
    i++;
  }
  return out + css.slice(segStart);
}
