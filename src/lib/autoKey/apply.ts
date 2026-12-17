import { parse } from "node-html-parser";
import type { Node as HtmlNode } from "node-html-parser";
import type { Line, Replacement, Segment } from "@/lib/autoKey/types";

const escapeText = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttr = (s: string) => escapeText(s).replace(/"/g, "&quot;");

function buildMarker(rep: Replacement): string {
  const prefix = rep.mode === "append" ? " " : "";
  if (rep.source === "unknown" || rep.key === null) {
    const shown = rep.original !== "" ? rep.original : "[?]";
    return `${prefix}<span data-autokey="unknown">${escapeText(shown)}</span>`;
  }
  return `${prefix}<span data-autokey="${rep.source}" data-autokey-src="${escapeAttr(rep.original)}">{{${escapeText(rep.key)}}}</span>`;
}

// Thay một đoạn [a, b) (toạ độ trong Line.text) của một text node bằng `insertHtml`.
// Cắt trên text đã giải mã rồi mới escape lại để không escape hai lần.
// Trả về node "before" mới (hoặc null nếu rỗng) để các lần sửa sau tiếp tục dùng.
function editNode(
  seg: Segment,
  node: HtmlNode,
  a: number,
  b: number,
  insertHtml: string,
): HtmlNode | null {
  const text = node.text;
  const before = text.slice(0, a - seg.start);
  const after = text.slice(b - seg.start);
  const fragment = escapeText(before) + insertHtml + escapeText(after);
  const created = fragment === "" ? [] : parse(fragment).childNodes;
  const index = seg.el.childNodes.indexOf(node);
  created.forEach((n) => (n.parentNode = seg.el));
  seg.el.childNodes.splice(index, 1, ...created);
  return before !== "" ? created[0] : null;
}

// Áp các Replacement vào DOM tại chỗ. Không đụng tới style của span gốc.
export function applyReplacements(lines: Line[], reps: Replacement[]): void {
  const byLine = new Map<number, Replacement[]>();
  for (const r of reps) {
    const list = byLine.get(r.lineIndex) ?? [];
    list.push(r);
    byLine.set(r.lineIndex, list);
  }

  for (const [lineIndex, list] of byLine) {
    const line = lines[lineIndex];
    if (!line) continue;
    // Giữ tham chiếu node theo segment, vì textIndex bị lệch sau khi splice.
    const nodes = new Map<Segment, HtmlNode | null>(
      line.segments.map((s) => [s, s.el.childNodes[s.textIndex]]),
    );
    // Xử lý từ cuối dòng về đầu để các toạ độ phía trước không bị lệch.
    const sorted = [...list].sort((x, y) => y.start - x.start);

    for (const rep of sorted) {
      const marker = buildMarker(rep);
      if (rep.mode === "append" || rep.end <= rep.start) {
        // Chèn ngay sau ký tự start - 1 (cuối segment chứa nó).
        const seg = line.segments.find((s) => rep.start > s.start && rep.start <= s.end);
        const node = seg && nodes.get(seg);
        if (!seg || !node) continue;
        nodes.set(seg, editNode(seg, node, rep.start, rep.start, marker));
        continue;
      }
      // Duyệt các segment giao với [start, end) từ cuối về đầu.
      const hit = line.segments.filter((s) => s.end > rep.start && s.start < rep.end);
      for (let i = hit.length - 1; i >= 0; i--) {
        const seg = hit[i];
        const node = nodes.get(seg);
        if (!node) continue;
        const a = Math.max(rep.start, seg.start);
        const b = Math.min(rep.end, seg.end);
        nodes.set(seg, editNode(seg, node, a, b, i === 0 ? marker : ""));
      }
    }
  }
}
