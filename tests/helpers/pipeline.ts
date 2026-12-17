import fs from "node:fs";
import path from "node:path";

/** Đọc fixture trong tests/fixtures dạng UTF-8, bỏ BOM đầu file (Aspose xuất kèm BOM). */
export function loadFixture(name: string): string {
  const raw = fs.readFileSync(path.resolve(__dirname, "..", "fixtures", name), "utf8");
  return raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
}
