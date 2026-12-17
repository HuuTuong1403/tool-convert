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
 * Với mỗi ":" trong dòng: nhãn đứng trước và việc đoạn sau nó (tới ":" kế tiếp)
 * đã có {{key}} chưa. Nhãn chỉ tính từ sau {{key}} gần nhất đứng trước dấu ":".
 */
export function colonLabels(text: string): { label: string; hasKey: boolean }[] {
  const result: { label: string; hasKey: boolean }[] = [];
  const colons = [...text.matchAll(/:/g)].map((m) => m.index!);
  colons.forEach((pos, i) => {
    const before = text.slice(0, pos);
    const lastKeyEnd = before.lastIndexOf("}}");
    const label = labelBefore(lastKeyEnd >= 0 ? before.slice(lastKeyEnd + 2) : before);
    if (label === "") return;
    const after = text.slice(pos + 1, i + 1 < colons.length ? colons[i + 1] : undefined);
    result.push({ label, hasKey: /\{\{\w+\}\}/.test(after) });
  });
  return result;
}
