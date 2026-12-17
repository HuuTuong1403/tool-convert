// Sinh keys/<công ty>.json từ Key_<Công ty>.xlsx (chạy: npm run keys:build)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as XLSX from "xlsx";

const SKIP_PREFIX = "Insal_Contract_Name_";

/**
 * rows: mảng dòng (gồm cả dòng tiêu đề). Trim, bỏ dòng trống, bỏ dòng trùng,
 * bỏ Insal_Contract_Name_*; throw nếu một mã có hai mô tả khác nhau.
 */
export function buildKeys(rows) {
  const map = new Map();
  for (const row of rows.slice(1)) {
    const code = String(row[0] ?? "").trim();
    const name = String(row[1] ?? "").trim();
    if (!code || code.startsWith(SKIP_PREFIX)) continue;
    const prev = map.get(code);
    if (prev !== undefined && prev !== name) {
      throw new Error(`Mã ${code} xung đột mô tả: "${prev}" và "${name}"`);
    }
    map.set(code, name);
  }
  return [...map].map(([code, name]) => ({ code, name }));
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function main() {
  const companies = { acacy: "Key_Acacy.xlsx", spiral: "Key_Spiral.xlsx" };
  const out = {};
  for (const [company, file] of Object.entries(companies)) {
    const wb = XLSX.read(fs.readFileSync(path.join(root, file)));
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
    out[company] = buildKeys(rows);
  }
  // Chỉ ghi sau khi cả hai công ty build xong
  fs.mkdirSync(path.join(root, "keys"), { recursive: true });
  for (const [company, keys] of Object.entries(out)) {
    fs.writeFileSync(path.join(root, "keys", `${company}.json`), JSON.stringify(keys, null, 2) + "\n");
    console.log(`${company}: ${keys.length} key`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
