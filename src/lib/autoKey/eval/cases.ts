import fs from "fs";
import path from "path";
import { isCompany, type Company } from "@/lib/keyTemplate";
import { normalize } from "@/lib/autoKey/normalize";

export interface CaseMeta {
  company: Company;
  isAppendix: boolean;
  sourceName: string;
  savedAt: string;
}
export interface EvalCase {
  name: string;
  raw: string;
  final: string;
  meta: CaseMeta;
}

export function casesDir(): string {
  return process.env.EVAL_CASES_DIR ?? path.join(process.cwd(), "eval", "cases");
}

export function reportsDir(): string {
  return process.env.EVAL_REPORTS_DIR ?? path.join(process.cwd(), "eval", "reports");
}

// EVAL_UPLOADS_DIR chỉ dùng cho test; app luôn đọc uploads/ trong thư mục dự án.
export function uploadsDir(): string {
  return process.env.EVAL_UPLOADS_DIR ?? path.join(process.cwd(), "uploads");
}

/**
 * Đọc HTML thô mà /api/convert đã lưu trong uploads/ (tên file `rawFile` do route trả về).
 * Chỉ nhận tên file trần (không "/", "\\", "..", không đường dẫn tuyệt đối). Trả null nếu
 * tên không hợp lệ hoặc file không tồn tại.
 */
export function readUploadedRaw(rawFile: string): string | null {
  if (
    !rawFile ||
    rawFile.includes("/") ||
    rawFile.includes("\\") ||
    rawFile.includes("..") ||
    path.isAbsolute(rawFile) ||
    path.basename(rawFile) !== rawFile
  ) {
    return null;
  }
  const file = path.join(uploadsDir(), rawFile);
  if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return null;
  return fs.readFileSync(file, "utf8");
}

/** Tên file → slug: bỏ đuôi, bỏ dấu, chỉ [a-z0-9-], tối đa 60 ký tự; rỗng → "mau". */
export function slugify(name: string): string {
  const base = name.replace(/\.[A-Za-z0-9]{1,5}$/, "");
  const slug = normalize(base)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return slug || "mau";
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Lưu một mẫu; trả đường dẫn thư mục tương đối so với cwd (dùng "/"). */
export function saveCase(
  input: { rawHtml: string; finalHtml: string; company: Company; isAppendix: boolean; sourceName: string },
  now: Date = new Date(),
): string {
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const root = casesDir();
  fs.mkdirSync(root, { recursive: true });
  const base = `${stamp}-${slugify(input.sourceName)}`;
  let dir = path.join(root, base);
  for (let i = 2; fs.existsSync(dir); i++) dir = path.join(root, `${base}-${i}`);
  fs.mkdirSync(dir);
  const meta: CaseMeta = {
    company: input.company,
    isAppendix: input.isAppendix,
    sourceName: input.sourceName,
    savedAt: now.toISOString(),
  };
  fs.writeFileSync(path.join(dir, "raw.html"), input.rawHtml, "utf-8");
  fs.writeFileSync(path.join(dir, "final.html"), input.finalHtml, "utf-8");
  fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify(meta, null, 2), "utf-8");
  return path.relative(process.cwd(), dir).split(path.sep).join("/");
}

/** Nạp các mẫu; thư mục hỏng bị bỏ qua và ghi vào warnings. */
export function loadCases(filter?: string): { cases: EvalCase[]; warnings: string[] } {
  const root = casesDir();
  const cases: EvalCase[] = [];
  const warnings: string[] = [];
  if (!fs.existsSync(root)) return { cases, warnings };
  const names = fs
    .readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && (filter === undefined || d.name === filter))
    .map((d) => d.name)
    .sort();
  for (const name of names) {
    const dir = path.join(root, name);
    const missing = ["raw.html", "final.html", "meta.json"].filter(
      (f) => !fs.existsSync(path.join(dir, f)),
    );
    if (missing.length) {
      warnings.push(`${name}: thiếu file ${missing.join(", ")}`);
      continue;
    }
    let meta: CaseMeta;
    try {
      meta = JSON.parse(fs.readFileSync(path.join(dir, "meta.json"), "utf-8"));
    } catch {
      warnings.push(`${name}: meta.json không phải JSON hợp lệ`);
      continue;
    }
    if (!meta || !isCompany(meta.company)) {
      warnings.push(`${name}: company không hợp lệ`);
      continue;
    }
    cases.push({
      name,
      raw: fs.readFileSync(path.join(dir, "raw.html"), "utf-8"),
      final: fs.readFileSync(path.join(dir, "final.html"), "utf-8"),
      meta,
    });
  }
  return { cases, warnings };
}
