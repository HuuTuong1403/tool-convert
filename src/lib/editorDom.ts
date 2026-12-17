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
  extraTags: string[] = []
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
  let element = node.nodeType === Node.ELEMENT_NODE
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
  offset: number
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
    : { node: inner[inner.length - 1], offset: inner[inner.length - 1].data.length };
}

function locateOffset(
  nodes: Text[],
  target: number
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
  offset: number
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
  root: HTMLElement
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
    selectedIndexes[selectedIndexes.length - 1] + 1
  );

  const lineCount = nodes.filter(
    (node) =>
      node.nodeType === Node.ELEMENT_NODE &&
      LINE_TAGS.includes((node as HTMLElement).tagName)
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
  root: HTMLElement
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
