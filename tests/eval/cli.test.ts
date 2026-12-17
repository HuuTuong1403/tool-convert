import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { saveCase } from "@/lib/autoKey/eval/cases";

let tmpCases = "";
let tmpReports = "";

function run(...args: string[]) {
  return runWith({ AUTOKEY_AI_ENABLED: "false" }, ...args);
}

function runWith(extra: Record<string, string>, ...args: string[]) {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    EVAL_CASES_DIR: tmpCases,
    EVAL_REPORTS_DIR: tmpReports,
  };
  delete env.AUTOKEY_AI_ENABLED;
  Object.assign(env, extra);
  delete env.ANTHROPIC_API_KEY; // không bao giờ gọi API thật trong test
  return spawnSync("npx", ["tsx", "scripts/eval-autokey.ts", ...args], { env, shell: true, encoding: "utf8" });
}

function seed() {
  process.env.EVAL_CASES_DIR = tmpCases;
  saveCase({
    rawHtml: '<div class="awdiv"><span>Họ và tên: ……</span></div>',
    finalHtml: '<div class="awdiv"><span>Họ và tên: {{Emp_Name}}</span></div>',
    company: "acacy",
    isAppendix: false,
    sourceName: "mau.docx",
  });
  delete process.env.EVAL_CASES_DIR;
}

beforeEach(() => {
  tmpCases = fs.mkdtempSync(path.join(os.tmpdir(), "evalcli-cases-"));
  tmpReports = fs.mkdtempSync(path.join(os.tmpdir(), "evalcli-reports-"));
});
afterEach(() => {
  fs.rmSync(tmpCases, { recursive: true, force: true });
  fs.rmSync(tmpReports, { recursive: true, force: true });
});

describe("npm run eval", () => {
  it("--json in tổng điểm, không ghi báo cáo", () => {
    seed();
    const r = run("--json");
    expect(r.status).toBe(0);
    const out = JSON.parse(r.stdout);
    expect(out.counts.dung).toBe(1);
    expect(out.precision).toBe(1);
    expect(fs.readdirSync(tmpReports)).toHaveLength(0);
  }, 60_000);

  it("không cờ ghi một báo cáo; lần hai in Δ precision", () => {
    seed();
    const first = run();
    expect(first.status).toBe(0);
    const files = fs.readdirSync(tmpReports).filter((f) => /^eval-.*\.json$/.test(f));
    expect(files).toHaveLength(1);
    const report = JSON.parse(fs.readFileSync(path.join(tmpReports, files[0]), "utf-8"));
    expect(report.mode).toBe("rules");
    expect(report.cases[0].company).toBe("acacy");
    const second = run();
    expect(second.status).toBe(0);
    expect(second.stdout).toContain("Δ precision");
  }, 60_000);

  it("--ai không kèm --yes chỉ in ước tính", () => {
    seed();
    const r = run("--ai");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("--yes");
    expect(fs.readdirSync(tmpReports)).toHaveLength(0);
  }, 60_000);

  it("--ai --yes không có key: exit 1, không ghi báo cáo", () => {
    seed();
    // AUTOKEY_AI_ENABLED để trống: chỉ thiếu key mới làm aiSuggest trả "disabled"
    const r = runWith({}, "--ai", "--yes");
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("ANTHROPIC_API_KEY");
    expect(fs.readdirSync(tmpReports)).toHaveLength(0);
  }, 60_000);

  it("thư mục mẫu rỗng", () => {
    const r = run();
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("Chưa có mẫu");
  }, 60_000);

  it("tham số lạ thoát 1", () => {
    const r = run("--bogus");
    expect(r.status).toBe(1);
  }, 60_000);
});
