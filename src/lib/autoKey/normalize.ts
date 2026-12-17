/** Chuẩn hoá nhãn để so khớp: bỏ dấu, chữ thường, bỏ ký tự đầu dòng, gộp khoảng trắng. */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[•\-–]\s*/, "")
    .trim();
}
