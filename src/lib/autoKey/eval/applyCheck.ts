import fs from "fs";

export type ApplyResult = "kept" | "restored-invalid" | "restored-drop";

const TOLERANCE = 0.001;

// Ghi luật mới, chạy eval rồi khôi phục nguyên văn file cũ nếu eval lỗi hoặc precision giảm quá ngưỡng.
// `before` / precision null coi như 0.
export function applyWithCheck(
  rulesPath: string,
  nextJson: string,
  runEval: () => { ok: boolean; precision?: number | null },
  before: number | null,
): ApplyResult {
  const original = fs.readFileSync(rulesPath, "utf8");
  fs.writeFileSync(rulesPath, nextJson, "utf8");
  let res: { ok: boolean; precision?: number | null };
  try {
    res = runEval();
  } catch {
    res = { ok: false };
  }
  if (!res.ok) {
    fs.writeFileSync(rulesPath, original, "utf8");
    return "restored-invalid";
  }
  if ((res.precision ?? 0) < (before ?? 0) - TOLERANCE) {
    fs.writeFileSync(rulesPath, original, "utf8");
    return "restored-drop";
  }
  return "kept";
}
