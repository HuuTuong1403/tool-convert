import { labelName } from "../normalize";

// Chỗ trống đứng trước nhãn: chuỗi chấm / gạch hoặc "[…]" (giống BLANK_TOKEN của rules.ts).
const LEADERS = /[.…_-]{2,}|\[[\s….]*\]/g;

/**
 * Nhãn của phần đứng trước một token, đúng chuỗi mà runtime (rules.ts) đem so với pattern:
 * bỏ đuôi (khoảng trắng, chuỗi chấm, ":"), chỉ giữ phần sau ":" hoặc "}}" gần nhất
 * (không lấy chữ của trường trước), bỏ chỗ trống còn sót, rồi labelName (normalize + bỏ số mục).
 */
export function labelOf(prefix: string): string {
  let rest = prefix;
  for (;;) {
    const next = rest.replace(/[\s:]+$/, "").replace(/(?:[.…_-]{2,}|\[[\s….]*\])$/, "");
    if (next === rest) break;
    rest = next;
  }
  const brace = rest.lastIndexOf("}}");
  const cut = Math.max(rest.lastIndexOf(":") + 1, brace >= 0 ? brace + 2 : 0);
  return labelName(rest.slice(cut).replace(LEADERS, " "));
}

/**
 * Với mỗi ":" trong dòng: nhãn đứng trước (labelOf) và việc đoạn sau nó
 * (tới ":" kế tiếp) đã có {{key}} chưa.
 */
export function colonLabels(text: string): { label: string; hasKey: boolean }[] {
  const result: { label: string; hasKey: boolean }[] = [];
  const colons = [...text.matchAll(/:/g)].map((m) => m.index!);
  colons.forEach((pos, i) => {
    const label = labelOf(text.slice(0, pos));
    if (label === "") return;
    const after = text.slice(pos + 1, i + 1 < colons.length ? colons[i + 1] : undefined);
    result.push({ label, hasKey: /\{\{\w+\}\}/.test(after) });
  });
  return result;
}
