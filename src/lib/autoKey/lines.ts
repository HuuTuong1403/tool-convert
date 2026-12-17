import { HTMLElement, TextNode } from "node-html-parser";
import type { Line, Segment } from "@/lib/autoKey/types";

const BLOCK_SELECTOR = "p, li, td, div";

// Chọn các phần tử đại diện cho một dòng văn bản.
function pickContainers(root: HTMLElement): HTMLElement[] {
  const awdivs = root.querySelectorAll("div.awdiv");
  if (awdivs.length > 0) return awdivs;
  return root
    .querySelectorAll(BLOCK_SELECTOR)
    .filter((el) => el.querySelector(BLOCK_SELECTOR) === null);
}

function buildLine(container: HTMLElement, index: number): Line {
  const segments: Segment[] = [];
  let text = "";

  const walk = (el: HTMLElement, taken: boolean) => {
    el.childNodes.forEach((child, textIndex) => {
      if (child instanceof TextNode) {
        const value = child.text; // đã giải mã entity
        if (!taken && value.length > 0) {
          segments.push({ el, textIndex, start: text.length, end: text.length + value.length });
        }
        text += value;
      } else if (child instanceof HTMLElement) {
        // awdiv lồng nhau: phần chữ trong awdiv con thuộc dòng của chính nó,
        // nếu không một TextNode sẽ nằm ở nhiều dòng và bị sửa nhiều lần.
        if (child.classList.contains("awdiv")) return;
        walk(child, taken || child.hasAttribute("data-autokey"));
      }
    });
  };
  walk(container, container.hasAttribute("data-autokey"));

  return { index, container, text, segments };
}

export function extractLines(root: HTMLElement): Line[] {
  return pickContainers(root).map((el, i) => buildLine(el, i));
}

// Segment chứa ký tự tại vị trí offset (nửa mở [start, end)).
export function segmentAt(line: Line, offset: number): Segment | undefined {
  return line.segments.find((s) => offset >= s.start && offset < s.end);
}

// Các khoảng của Line.text đã được gắn key (nằm trong phần tử data-autokey),
// tức là phần không thuộc segment nào. Các lớp sau không được xử lý lại.
export function takenRanges(line: Line): [number, number][] {
  const ranges: [number, number][] = [];
  let pos = 0;
  for (const s of line.segments) {
    if (s.start > pos) ranges.push([pos, s.start]);
    pos = s.end;
  }
  if (pos < line.text.length) ranges.push([pos, line.text.length]);
  return ranges;
}
