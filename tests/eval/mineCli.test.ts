import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawnSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { saveCase } from "@/lib/autoKey/eval/cases";

let tmpCases = "";
let tmpReports = "";
let tmpRules = "";
let rulesFile = "";

function envFor(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    EVAL_CASES_DIR: tmpCases,
    EVAL_REPORTS_DIR: tmpReports,
    AUTOKEY_AI_ENABLED: "false",
    AUTOKEY_RULES_PATH: rulesFile,
  };
  delete env.ANTHROPIC_API_KEY; // không bao giờ gọi API thật trong test
  return env;
}

function mine(...args: string[]) {
  return mineWith(envFor(), "--rules", `"${rulesFile}"`, ...args);
}

function mineWith(env: NodeJS.ProcessEnv, ...args: string[]) {
  return spawnSync("npx", ["tsx", "scripts/mine-rules.ts", ...args], {
    env,
    shell: true,
    encoding: "utf8",
  });
}

function seed(label = "Tên người lao động", key = "Emp_Name") {
  process.env.EVAL_CASES_DIR = tmpCases;
  saveCase({
    rawHtml: `<div class="awdiv"><span>${label}: ……</span></div>`,
    finalHtml: `<div class="awdiv"><span>${label}: {{${key}}}</span></div>`,
    company: "acacy",
    isAppendix: false,
    sourceName: "mau.docx",
  });
  delete process.env.EVAL_CASES_DIR;
}

beforeEach(() => {
  tmpCases = fs.mkdtempSync(path.join(os.tmpdir(), "minecli-cases-"));
  tmpReports = fs.mkdtempSync(path.join(os.tmpdir(), "minecli-reports-"));
  tmpRules = fs.mkdtempSync(path.join(os.tmpdir(), "minecli-rules-"));
  rulesFile = path.join(tmpRules, "key_rules.json");
  fs.copyFileSync(path.join(process.cwd(), "key_rules.json"), rulesFile);
});
afterEach(() => {
  for (const d of [tmpCases, tmpReports, tmpRules]) fs.rmSync(d, { recursive: true, force: true });
});

describe("npm run keys:mine", () => {
  it("không cờ: in đề xuất, ghi báo cáo, không đổi file luật", () => {
    seed();
    const before = fs.readFileSync(rulesFile, "utf8");
    const r = mine();
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("ten nguoi lao dong");
    expect(fs.readdirSync(tmpReports).filter((f) => /^mine-.*\.md$/.test(f))).toHaveLength(1);
    expect(fs.readFileSync(rulesFile, "utf8")).toBe(before);
  }, 120_000);

  it("--rules khác file luật đang nạp: thoát 1, không đổi file", () => {
    seed();
    const other = path.join(tmpRules, "khac.json");
    fs.copyFileSync(rulesFile, other);
    const before = fs.readFileSync(other, "utf8");
    const r = mineWith(envFor(), "--rules", `"${other}"`, "--apply");
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("--rules");
    expect(fs.readFileSync(other, "utf8")).toBe(before);
    expect(fs.readdirSync(tmpReports)).toEqual([]);
  }, 120_000);

  it("--apply: nhãn dài ≥ 5 từ được thêm đầy đủ và recall đầy đủ", () => {
    seed("Địa chỉ thường trú của người lao động", "Emp_PerAddress");
    const r = mine("--apply");
    expect(r.status).toBe(0);
    const rules = JSON.parse(fs.readFileSync(rulesFile, "utf8"));
    const entry = rules.labels.find((l: { key: string }) => l.key === "Emp_PerAddress");
    expect(entry.pattern).toContain("^dia chi thuong tru cua nguoi lao dong$");
    const ev = spawnSync("npx", ["tsx", "scripts/eval-autokey.ts", "--json"], { env: envFor(), shell: true, encoding: "utf8" });
    expect(ev.status).toBe(0);
    expect(JSON.parse(ev.stdout).counts.thieu).toBe(0);
  }, 120_000);
});
