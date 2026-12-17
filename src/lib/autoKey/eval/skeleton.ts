import { normalize } from "../normalize";

/**
 * Khung chữ của dòng để gióng dòng giữa HTML gốc và template: bỏ {{key}}, "[?]",
 * chuỗi chấm/gạch (>= 2 ký tự), rồi normalize và gộp khoảng trắng.
 * Phải bỏ key trước khi normalize vì normalize đổi "_" thành khoảng trắng.
 */
export function lineSkeleton(text: string): string {
  const stripped = text
    .replace(/\{\{\w+\}\}/g, " ")
    .replace(/\[\?\]/g, " ")
    .replace(/[.…_-]{2,}/g, " ");
  return normalize(stripped).replace(/\s+/g, " ").trim();
}

export function bigrams(s: string): Map<string, number> {
  const map = new Map<string, number>();
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2);
    map.set(g, (map.get(g) ?? 0) + 1);
  }
  return map;
}

/** Hệ số Dice trên multiset bigram ký tự. */
export function dice(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const ga = bigrams(a);
  const gb = bigrams(b);
  let inter = 0;
  for (const [g, n] of ga) inter += Math.min(n, gb.get(g) ?? 0);
  return (2 * inter) / (a.length - 1 + (b.length - 1));
}
