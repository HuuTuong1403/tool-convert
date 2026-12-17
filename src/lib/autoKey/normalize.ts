/** Chuẩn hoá nhãn để so khớp: bỏ dấu, chữ thường, bỏ ký tự đầu dòng, gộp khoảng trắng. */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/_/g, " ")
    // Bullet font Symbol/Wingdings của Word (vd. U+F0A7) nằm ở vùng Private Use, coi như khoảng trắng
    .replace(/[\uE000-\uF8FF]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[•\-–]\s*/, "")
    .trim();
}

/** Tên file có phải mẫu Phụ lục không: normalize rồi bỏ dấu cách, chứa "phuluc". */
export function isAppendixFilename(name: string): boolean {
  return normalize(name).replace(/\s+/g, "").includes("phuluc");
}

const SECTION_NUMBER = /^\d+(\.\d+)*\.?\s*/;

/**
 * Tên nhãn dùng để so khớp luật (`key_rules.json` labels): normalize, bỏ số mục đầu nhãn.
 * Runtime (rules.ts) và eval (eval/label.ts) dùng chung hàm này để nhãn không lệch nhau.
 */
export function labelName(raw: string): string {
  return normalize(normalize(raw).replace(SECTION_NUMBER, ""));
}
