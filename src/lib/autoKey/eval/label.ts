import { normalize } from "../normalize";

/** Nhãn của một token: tối đa 4 từ đứng ngay trước, bỏ ":" và số mục, rồi normalize. */
export function labelBefore(prefix: string): string {
  const words = prefix
    .replace(/\{\{\w+\}\}/g, " ")
    .replace(/:/g, " ")
    .split(/\s+/)
    .filter((w) => w !== "" && !/^\d+(\.\d+)*\.?$/.test(w));
  return normalize(words.slice(-4).join(" "));
}

/**
 * Nhãn của phần đứng trước một token: bỏ đuôi (khoảng trắng, chuỗi chấm, ":"),
 * chỉ giữ phần sau ":" hoặc "}}" gần nhất, bỏ chuỗi chấm còn sót, rồi labelBefore.
 */
export function labelOf(prefix: string): string {
  let rest = prefix;
  for (;;) {
    const next = rest.replace(/[\s:]+$/, "").replace(/[.…_-]{2,}$/, "");
    if (next === rest) break;
    rest = next;
  }
  const cut = Math.max(rest.lastIndexOf(":"), rest.lastIndexOf("}}") + 1);
  return labelBefore(rest.slice(cut + 1 > 0 && cut > 0 ? cut + 1 : 0).replace(/[.…_-]{2,}/g, " "));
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
