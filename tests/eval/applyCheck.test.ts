import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { applyWithCheck, evalCandidate, samePath, type EvalRun } from "@/lib/autoKey/eval/applyCheck";

let dir = "";
let file = "";
const original = '{\r\n  "labels": []\r\n}\n';
const next = '{"labels":[{"pattern":"x","key":"Emp_Name"}]}\n';

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "applycheck-"));
  file = path.join(dir, "key_rules.json");
  fs.writeFileSync(file, original, "utf8");
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

// Giả lập eval ở process con: ghi lại file ứng viên nhận được và nội dung của nó lúc chạy.
function fakeEval(res: EvalRun | (() => never)) {
  const seen: { path: string; content: string; realFile: string }[] = [];
  const run = (candidatePath: string): EvalRun => {
    seen.push({
      path: candidatePath,
      content: fs.readFileSync(candidatePath, "utf8"),
      realFile: fs.readFileSync(file, "utf8"),
    });
    return typeof res === "function" ? res() : res;
  };
  return { run, seen };
}

describe("applyWithCheck", () => {
  it("eval lỗi: không ghi file thật, eval chạy trên file tạm", () => {
    const ev = fakeEval({ ok: false, stderr: "hỏng" });
    const { result, run } = applyWithCheck(file, next, ev.run, 0.9);
    expect(result).toBe("invalid");
    expect(run.stderr).toBe("hỏng");
    expect(fs.readFileSync(file, "utf8")).toBe(original);
    expect(ev.seen).toHaveLength(1);
    expect(samePath(ev.seen[0].path, file)).toBe(false);
    expect(ev.seen[0].content).toBe(next);
    expect(ev.seen[0].realFile).toBe(original); // lúc eval chạy, file thật chưa bị đụng tới
    expect(fs.existsSync(ev.seen[0].path)).toBe(false); // file tạm đã xoá
  });

  it("eval ném lỗi: coi như invalid, không ghi, file tạm vẫn bị xoá", () => {
    const ev = fakeEval(() => {
      throw new Error("spawn lỗi");
    });
    expect(applyWithCheck(file, next, ev.run, 0.9).result).toBe("invalid");
    expect(fs.readFileSync(file, "utf8")).toBe(original);
    expect(fs.existsSync(ev.seen[0].path)).toBe(false);
  });

  it("precision giảm: không ghi file thật", () => {
    const ev = fakeEval({ ok: true, precision: 0.89 });
    expect(applyWithCheck(file, next, ev.run, 0.9).result).toBe("drop");
    expect(fs.readFileSync(file, "utf8")).toBe(original);
    expect(ev.seen[0].realFile).toBe(original);
    expect(fs.existsSync(ev.seen[0].path)).toBe(false);
  });

  it("precision không giảm: ghi nội dung mới vào file thật (sau khi eval xong)", () => {
    const ev = fakeEval({ ok: true, precision: 0.9 });
    const { result, run } = applyWithCheck(file, next, ev.run, 0.9);
    expect(result).toBe("written");
    expect(run.precision).toBe(0.9);
    expect(ev.seen[0].realFile).toBe(original);
    expect(fs.readFileSync(file, "utf8")).toBe(next);
  });
});

describe("evalCandidate", () => {
  it("chỉ dùng file tạm, trả kết quả eval, xoá file tạm", () => {
    const ev = fakeEval({ ok: true, precision: 0.5 });
    expect(evalCandidate(next, ev.run)).toEqual({ ok: true, precision: 0.5 });
    expect(ev.seen[0].content).toBe(next);
    expect(fs.existsSync(ev.seen[0].path)).toBe(false);
    expect(fs.readFileSync(file, "utf8")).toBe(original);
  });
});
