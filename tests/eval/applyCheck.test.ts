import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { applyWithCheck } from "@/lib/autoKey/eval/applyCheck";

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

describe("applyWithCheck", () => {
  it("eval lỗi: khôi phục đúng từng byte", () => {
    expect(applyWithCheck(file, next, () => ({ ok: false }), 0.9)).toBe("restored-invalid");
    expect(fs.readFileSync(file, "utf8")).toBe(original);
  });

  it("precision giảm: khôi phục", () => {
    expect(applyWithCheck(file, next, () => ({ ok: true, precision: 0.89 }), 0.9)).toBe("restored-drop");
    expect(fs.readFileSync(file, "utf8")).toBe(original);
  });

  it("precision không giảm: giữ nội dung mới", () => {
    expect(applyWithCheck(file, next, () => ({ ok: true, precision: 0.9 }), 0.9)).toBe("kept");
    expect(fs.readFileSync(file, "utf8")).toBe(next);
  });
});
