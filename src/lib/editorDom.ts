// Các helper làm việc trực tiếp với DOM của preview trong HTMLEditor

const STYLE_TARGET_TAGS = [
  "P",
  "DIV",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "LI",
  "TD",
  "TH",
  "BLOCKQUOTE",
  "SPAN",
];

const BLOCK_SELECTOR = "div,p,td,th,li,blockquote,h1,h2,h3,h4,h5,h6";

const LINE_TAGS = [
  "DIV",
  "P",
  "LI",
  "TD",
  "TH",
  "TR",
  "BLOCKQUOTE",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
];

const TOKEN_PATTERN = /\{\{[^{}]*\}\}/g;

// Aspose xuất HTML theo đơn vị pt, 1pt = 1.333px
export const pxToPt = (px: number) => px * 0.75;

export function findTargetElement(
  node: Node | null,
  root: HTMLElement | null,
  extraTags: string[] = [],
): HTMLElement | null {
  if (!node || !root) return null;

  const tags = extraTags.length
    ? [...STYLE_TARGET_TAGS, ...extraTags]
    : STYLE_TARGET_TAGS;

  let element: Element | null =
    node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as Element);

  while (element && element !== root) {
    if (tags.includes(element.tagName)) {
      return element as HTMLElement;
    }
    element = element.parentElement;
  }

  return null;
}

// Giới hạn cỡ chữ trong [4, 72]pt, làm tròn đến 0.5; không phải số thì trả null
export function clampFontSizePt(n: number): number | null {
  if (Number.isNaN(n)) return null;
  const clamped = Math.min(72, Math.max(4, n));
  return Math.round(clamped * 2) / 2;
}

// Đọc cỡ chữ (pt) của phần tử: ưu tiên style inline đuôi pt, không thì đổi từ computed (px)
export function readFontSizePt(el: HTMLElement): number {
  const inline = el.style.fontSize;
  if (inline.endsWith("pt")) {
    const value = parseFloat(inline);
    if (!Number.isNaN(value)) return value;
  }
  const px = parseFloat(getComputedStyle(el).fontSize);
  return Math.round(pxToPt(px) * 2) / 2;
}

// Tăng/giảm cỡ chữ của từng phần tử theo cỡ riêng (±delta pt, clamp). Trả false khi
// không có đích hoặc không phần tử nào đổi (đã ở giới hạn) để nút giữ-lặp dừng lại.
export function stepFontSizes(targets: HTMLElement[], delta: number): boolean {
  let changed = false;
  for (const el of targets) {
    const current = readFontSizePt(el);
    const next = clampFontSizePt(current + delta);
    if (next === null || next === current) continue;
    el.style.fontSize = `${next}pt`;
    changed = true;
  }
  return changed;
}

// Các phần tử cần đổi cỡ chữ: mọi span có chữ trong vùng chọn, hoặc span chứa con trỏ
export function getFontSizeTargets(
  range: Range,
  root: HTMLElement,
): HTMLElement[] {
  if (!range.collapsed) {
    const spans = Array.from(root.querySelectorAll("span")).filter(
      (span) => range.intersectsNode(span) && (span.textContent ?? "") !== "",
    );
    if (spans.length) return spans as HTMLElement[];
  } else {
    let node: Node | null = range.startContainer;
    while (node && node !== root) {
      if (
        node.nodeType === Node.ELEMENT_NODE &&
        (node as Element).tagName === "SPAN"
      ) {
        return [node as HTMLElement];
      }
      node = node.parentNode;
    }
  }
  const target = findTargetElement(range.commonAncestorContainer, root);
  return target ? [target] : [];
}

export function getTextNodes(root: Node): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];

  let current = walker.nextNode();
  while (current) {
    nodes.push(current as Text);
    current = walker.nextNode();
  }

  return nodes;
}

function closestBlock(node: Node, root: HTMLElement): HTMLElement {
  let element =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as HTMLElement)
      : node.parentElement;

  while (element && element !== root) {
    if (element.matches(BLOCK_SELECTOR)) return element;
    element = element.parentElement;
  }

  return root;
}

// Chuyển vị trí caret (có thể đang trỏ vào element) về text node tương ứng
function resolveCaretTextNode(
  container: Node,
  offset: number,
): { node: Text; offset: number } | null {
  if (container.nodeType === Node.TEXT_NODE) {
    return { node: container as Text, offset };
  }

  const children = container.childNodes;
  const atOffset = children[offset];
  const candidate = atOffset ?? children[offset - 1];
  if (!candidate) return null;

  if (candidate.nodeType === Node.TEXT_NODE) {
    const text = candidate as Text;
    return { node: text, offset: atOffset ? 0 : text.data.length };
  }

  const inner = getTextNodes(candidate);
  if (!inner.length) return null;

  return atOffset
    ? { node: inner[0], offset: 0 }
    : {
        node: inner[inner.length - 1],
        offset: inner[inner.length - 1].data.length,
      };
}

function locateOffset(
  nodes: Text[],
  target: number,
): { node: Text; offset: number } | null {
  let consumed = 0;

  for (const node of nodes) {
    const length = node.data.length;
    if (target <= consumed + length) {
      return { node, offset: target - consumed };
    }
    consumed += length;
  }

  return null;
}

/**
 * Tìm token dạng {{Key}} chứa vị trí caret và trả về Range bao trọn token.
 * Text của cả block được ghép lại nên token bị cắt qua nhiều span.awspan
 * vẫn được nhận diện.
 */
export function findTokenRangeAtCaret(
  root: HTMLElement,
  container: Node,
  offset: number,
): Range | null {
  const caret = resolveCaretTextNode(container, offset);
  if (!caret) return null;

  const block = closestBlock(caret.node, root);
  const textNodes = getTextNodes(block);

  let fullText = "";
  let caretIndex = -1;

  for (const node of textNodes) {
    if (node === caret.node) {
      caretIndex = fullText.length + caret.offset;
    }
    fullText += node.data;
  }

  if (caretIndex < 0) return null;

  TOKEN_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = TOKEN_PATTERN.exec(fullText)) !== null) {
    const start = match.index;
    const end = start + match[0].length;

    if (caretIndex < start || caretIndex > end) continue;

    const from = locateOffset(textNodes, start);
    const to = locateOffset(textNodes, end);
    if (!from || !to) return null;

    const range = document.createRange();
    range.setStart(from.node, from.offset);
    range.setEnd(to.node, to.offset);
    return range;
  }

  return null;
}

/**
 * Trả về danh sách các node con liền kề của cùng một thẻ cha mà selection
 * đang trải qua. Chỉ trả về khi selection phủ từ 2 dòng (block) trở lên;
 * chọn nhiều span trong cùng một dòng không tính là nhiều dòng.
 */
export function getSelectedLineNodes(
  range: Range,
  root: HTMLElement,
): { parent: HTMLElement; nodes: ChildNode[] } | null {
  if (range.collapsed) return null;

  const ancestor = range.commonAncestorContainer;
  const parent = (
    ancestor.nodeType === Node.ELEMENT_NODE
      ? (ancestor as HTMLElement)
      : ancestor.parentElement
  ) as HTMLElement | null;

  if (!parent || !root.contains(parent)) return null;

  const children = Array.from(parent.childNodes);
  const selectedIndexes = children
    .map((node, index) => (range.intersectsNode(node) ? index : -1))
    .filter((index) => index >= 0);

  if (!selectedIndexes.length) return null;

  const nodes = children.slice(
    selectedIndexes[0],
    selectedIndexes[selectedIndexes.length - 1] + 1,
  );

  const lineCount = nodes.filter(
    (node) =>
      node.nodeType === Node.ELEMENT_NODE &&
      LINE_TAGS.includes((node as HTMLElement).tagName),
  ).length;

  if (lineCount < 2) return null;

  return { parent, nodes };
}

interface CaretPositionLike {
  offsetNode: Node;
  offset: number;
}

export function caretRangeFromPoint(x: number, y: number): Range | null {
  const doc = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => CaretPositionLike | null;
  };

  if (typeof doc.caretRangeFromPoint === "function") {
    return doc.caretRangeFromPoint(x, y);
  }

  if (typeof doc.caretPositionFromPoint === "function") {
    const position = doc.caretPositionFromPoint(x, y);
    if (!position) return null;

    const range = document.createRange();
    range.setStart(position.offsetNode, position.offset);
    range.collapse(true);
    return range;
  }

  return null;
}

/**
 * Tìm span.awspan gần nhất để dùng làm mẫu khi cần tạo element mới.
 * Ưu tiên span trước caret trong cùng block, sau đó lùi dần sang các block trước.
 */
export function findTemplateSpan(
  block: HTMLElement,
  caretIndex: number,
  root: HTMLElement,
): { span: HTMLElement; sameBlock: boolean } | null {
  const children = Array.from(block.childNodes);
  const limit = Math.min(caretIndex, children.length);

  for (let i = limit - 1; i >= 0; i--) {
    const node = children[i];
    if (
      node.nodeType === Node.ELEMENT_NODE &&
      (node as HTMLElement).classList.contains("awspan")
    ) {
      return { span: node as HTMLElement, sameBlock: true };
    }
  }

  const insideBlock = block.querySelectorAll<HTMLElement>("span.awspan");
  if (insideBlock.length) {
    return { span: insideBlock[insideBlock.length - 1], sameBlock: true };
  }

  let previous = block.previousElementSibling;
  while (previous) {
    const spans = previous.querySelectorAll<HTMLElement>("span.awspan");
    if (spans.length) {
      return { span: spans[spans.length - 1], sameBlock: false };
    }
    previous = previous.previousElementSibling;
  }

  const parent = block.parentElement;
  if (parent && parent !== root && root.contains(parent)) {
    return findTemplateSpan(parent, 0, root);
  }

  return null;
}

/**
 * Nối nội dung các span khi gộp (§11.1): mỗi chỗ nối chỉ còn đúng một khoảng
 * trắng, mọi chuỗi khoảng trắng (dấu cách, nbsp, tab) thành một dấu cách,
 * bỏ khoảng trắng ở cuối. Không đụng tới chữ bên trong {{...}}.
 */
export function mergeSpanTexts(parts: string[]): string {
  const joined = parts.join(" ");
  let result = "";
  let last = 0;
  const pattern = new RegExp(TOKEN_PATTERN.source, "g");
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(joined)) !== null) {
    result += joined.slice(last, match.index).replace(/\s+/g, " ") + match[0];
    last = match.index + match[0].length;
  }
  result += joined.slice(last).replace(/\s+/g, " ");

  return result.replace(/ +$/, "");
}

// Span của dòng chứa node: ưu tiên .awspan, nếu không có thì span gần nhất
function closestLineSpan(node: Node, root: HTMLElement): HTMLElement | null {
  const element =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as HTMLElement)
      : node.parentElement;
  const span =
    element?.closest<HTMLElement>(".awspan") ??
    element?.closest<HTMLElement>("span") ??
    null;
  return span && span !== root && root.contains(span) ? span : null;
}

function lastNonEmptyText(span: HTMLElement): Text | null {
  const nodes = getTextNodes(span).filter((n) => n.data.length > 0);
  return nodes.length ? nodes[nodes.length - 1] : null;
}

function firstNonEmptyText(span: HTMLElement): Text | null {
  return getTextNodes(span).find((n) => n.data.length > 0) ?? null;
}

function siblingSpan(
  span: HTMLElement,
  direction: "backward" | "forward",
): HTMLElement | null {
  let sibling =
    direction === "backward"
      ? span.previousElementSibling
      : span.nextElementSibling;
  while (sibling && sibling.tagName !== "SPAN") {
    sibling =
      direction === "backward"
        ? sibling.previousElementSibling
        : sibling.nextElementSibling;
  }
  return sibling as HTMLElement | null;
}

/**
 * Xoá một ký tự qua ranh giới giữa hai span (§11.2) mà không dời chữ giữa các
 * span, để trình duyệt không tự bọc chữ vào span mới làm dòng rớt xuống.
 * Trả về range caret mới, hoặc null nếu caret không ở ranh giới span.
 */
export function deleteAcrossSpans(
  root: HTMLElement,
  range: Range,
  direction: "backward" | "forward",
): Range | null {
  if (!range.collapsed || !root.contains(range.startContainer)) return null;

  const span = closestLineSpan(range.startContainer, root);
  if (!span) return null;

  // Caret phải ở đúng đầu span (Backspace) hoặc cuối span (Delete)
  const probe = document.createRange();
  probe.selectNodeContents(span);
  if (direction === "backward") {
    probe.setEnd(range.startContainer, range.startOffset);
  } else {
    probe.setStart(range.startContainer, range.startOffset);
  }
  if (probe.toString() !== "") return null;

  const neighbor = siblingSpan(span, direction);
  if (!neighbor) return null;

  const target =
    direction === "backward"
      ? lastNonEmptyText(neighbor)
      : firstNonEmptyText(neighbor);
  if (!target) return null;

  const caret = document.createRange();

  if (direction === "backward") {
    target.deleteData(target.data.length - 1, 1);
    if (!neighbor.textContent) {
      neighbor.remove();
      caret.setStart(firstNonEmptyText(span) ?? span, 0);
    } else {
      const end = lastNonEmptyText(neighbor);
      if (end) caret.setStart(end, end.data.length);
      else caret.setStart(neighbor, neighbor.childNodes.length);
    }
  } else {
    target.deleteData(0, 1);
    if (!neighbor.textContent) neighbor.remove();
    caret.setStart(range.startContainer, range.startOffset);
  }

  caret.collapse(true);
  return caret;
}

/**
 * Xoá vùng chọn trải qua nhiều span: chỉ xoá phần chữ được chọn trong từng
 * span, không gộp hay dời chữ. Trả về caret mới, hoặc null nếu vùng chọn
 * không trải qua nhiều span.
 */
export function deleteSelectionAcrossSpans(
  root: HTMLElement,
  range: Range,
): Range | null {
  if (range.collapsed || !root.contains(range.commonAncestorContainer)) {
    return null;
  }

  const startSpan = closestLineSpan(range.startContainer, root);
  const endSpan = closestLineSpan(range.endContainer, root);
  if (!startSpan || !endSpan || startSpan === endSpan) return null;

  // Chỉ lấy span cấp ngoài (không lấy span lồng bên trong .awspan)
  const spans = Array.from(root.querySelectorAll<HTMLElement>("span")).filter(
    (el) => !el.parentElement?.closest("span") && range.intersectsNode(el),
  );
  if (spans.length < 2) return null;

  // Lập sẵn các range con trước khi xoá để vị trí không bị lệch
  const parts = spans.map((el) => {
    const part = range.cloneRange();
    if (!el.contains(range.startContainer)) part.setStart(el, 0);
    if (!el.contains(range.endContainer)) {
      part.setEnd(el, el.childNodes.length);
    }
    return part;
  });

  parts.forEach((part) => part.deleteContents());

  const caret = parts[0].cloneRange();
  caret.collapse(true);
  return caret;
}

/** Offset ký tự của caret thu gọn tính từ đầu `line`, null nếu caret ngoài dòng. */
export function getCaretCharOffset(line: HTMLElement): number | null {
  const selection = document.getSelection();
  if (!selection || !selection.rangeCount) return null;

  const range = selection.getRangeAt(0);
  if (!range.collapsed || !line.contains(range.startContainer)) return null;

  const probe = document.createRange();
  probe.selectNodeContents(line);
  probe.setEnd(range.startContainer, range.startOffset);
  return probe.toString().length;
}

/** Đặt lại caret thu gọn tại offset ký tự trong `line`. Trả về range đã đặt. */
export function setCaretCharOffset(
  line: HTMLElement,
  offset: number,
): Range | null {
  const target = locateOffset(getTextNodes(line), offset);
  const selection = document.getSelection();
  if (!target || !selection) return null;

  const range = document.createRange();
  range.setStart(target.node, target.offset);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  return range;
}

const STRAY_SPAN = "span:not([class]):not([data-autokey])";

function spanNeedsNormalize(span: HTMLElement): boolean {
  if (span.querySelector(STRAY_SPAN)) return true;
  if ((span.lastChild as Element | null)?.tagName === "BR") return true;
  for (let n = span.firstChild; n; n = n.nextSibling) {
    if (
      n.nodeType === Node.TEXT_NODE &&
      n.nextSibling?.nodeType === Node.TEXT_NODE
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Dọn dòng vừa sửa (§11.2, lớp 2): gỡ span thừa do trình duyệt tự bọc, gộp
 * text node liền kề, bỏ <br> cuối span. Giữ nguyên span có class hoặc
 * data-autokey. Dòng không cần dọn thì không đụng tới DOM hay selection;
 * khi có dọn thì caret được giữ đúng offset ký tự.
 * Trả về true nếu đã thay đổi DOM.
 */
export function normalizeEditedLine(line: HTMLElement): boolean {
  const spans = line.matches(".awspan")
    ? [line]
    : Array.from(line.querySelectorAll<HTMLElement>(".awspan"));
  const dirty = spans.filter(spanNeedsNormalize);
  if (!dirty.length) return false;

  const caret = getCaretCharOffset(line);

  for (const span of dirty) {
    span.querySelectorAll<HTMLElement>(STRAY_SPAN).forEach((inner) => {
      inner.replaceWith(...Array.from(inner.childNodes));
    });

    while (span.lastChild && (span.lastChild as Element).tagName === "BR") {
      span.lastChild.remove();
    }

    span.normalize();
  }

  if (caret !== null) setCaretCharOffset(line, caret);
  return true;
}

// Tính width (pt) để div chứa vừa nội dung đã đo (px), không thu nhỏ width đang lớn hơn.
// Trả null nếu width hiện tại đã đủ rộng (không cần đổi).
export function fitWidthPt(
  measuredPx: number,
  currentWidth: string,
): number | null {
  const need = Math.ceil(pxToPt(measuredPx)) + 2;
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*(pt|px)\s*$/i.exec(currentWidth);
  if (!m) return need;
  const value = parseFloat(m[1]);
  const currentPt = m[2].toLowerCase() === "px" ? pxToPt(value) : value;
  return currentPt < need ? need : null;
}

// Kế hoạch width sau khi gộp span. maxPt là chỗ trống còn lại trên awpage
// (từ mép trái div tới mép phải trang). Nội dung dài hơn chỗ trống thì
// width = chỗ trống và cho xuống dòng (white-space: pre-line); vừa thì giữ một dòng.
export function mergeWidthPlan(
  measuredPx: number,
  currentWidth: string,
  maxPt: number,
): { width: number | null; wrap: boolean } {
  const need = Math.ceil(pxToPt(measuredPx)) + 2;
  if (Number.isFinite(maxPt) && need > maxPt) {
    return { width: Math.floor(maxPt), wrap: true };
  }
  return { width: fitWidthPt(measuredPx, currentWidth), wrap: false };
}
