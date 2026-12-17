import fs from "fs";
import os from "os";
import path from "path";

export type ApplyResult = "written" | "invalid" | "drop";

export interface EvalRun {
  ok: boolean;
  precision?: number | null;
  recall?: number | null;
  stderr?: string;
}

const TOLERANCE = 0.001;

/**
 * Ghi luật ứng viên ra file tạm (os.tmpdir), chạy `runEval(đường dẫn file tạm)` rồi xoá file tạm.
 * Không bao giờ chạm vào file luật thật. runEval ném lỗi coi như { ok: false }.
 */
export function evalCandidate(nextJson: string, runEval: (candidatePath: string) => EvalRun): EvalRun {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "autokey-rules-"));
  try {
    const candidate = path.join(dir, "key_rules.json");
    fs.writeFileSync(candidate, nextJson, "utf8");
    try {
      return runEval(candidate);
    } catch (error) {
      return { ok: false, stderr: error instanceof Error ? error.message : String(error) };
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Chấm luật mới trên file tạm; chỉ ghi `rulesPath` (một lần) khi eval chạy được và precision
 * không giảm quá ngưỡng. Eval lỗi ("invalid") hoặc precision giảm ("drop") thì file thật giữ nguyên.
 * `before` / precision null coi như 0.
 */
export function applyWithCheck(
  rulesPath: string,
  nextJson: string,
  runEval: (candidatePath: string) => EvalRun,
  before: number | null,
): { result: ApplyResult; run: EvalRun } {
  const run = evalCandidate(nextJson, runEval);
  if (!run.ok) return { result: "invalid", run };
  if ((run.precision ?? 0) < (before ?? 0) - TOLERANCE) return { result: "drop", run };
  fs.writeFileSync(rulesPath, nextJson, "utf8");
  return { result: "written", run };
}

/** Đường dẫn luật mà process hiện tại đã nạp (AUTOKEY_RULES_PATH hoặc key_rules.json mặc định). */
export function loadedRulesPath(): string {
  return path.resolve(process.env.AUTOKEY_RULES_PATH ?? path.join(process.cwd(), "key_rules.json"));
}

/** Hai đường dẫn có trỏ cùng một file không (Windows không phân biệt hoa thường). */
export function samePath(a: string, b: string): boolean {
  const norm = (p: string) => (process.platform === "win32" ? path.resolve(p).toLowerCase() : path.resolve(p));
  return norm(a) === norm(b);
}
