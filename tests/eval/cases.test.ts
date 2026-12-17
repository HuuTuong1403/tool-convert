import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { loadCases, saveCase, slugify } from "@/lib/autoKey/eval/cases";

const input = {
  rawHtml: "<p>raw</p>",
  finalHtml: "<p>final</p>",
  company: "acacy" as const,
  isAppendix: false,
  sourceName: "Hợp đồng.docx",
};

let tmp = "";
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "evalcase-"));
  process.env.EVAL_CASES_DIR = tmp;
});
afterEach(() => {
  delete process.env.EVAL_CASES_DIR;
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("slugify", () => {
  it("bỏ đuôi, bỏ dấu, chỉ [a-z0-9-]", () => {
    expect(slugify("Hợp đồng LĐ (v2).docx")).toBe("hop-dong-ld-v2");
  });
  it("rỗng thì trả mau", () => {
    expect(slugify("…")).toBe("mau");
  });
});

describe("saveCase / loadCases", () => {
  const now = new Date(2026, 11, 17, 9, 5, 7);

  it("lưu đủ 3 file, trùng tên thì thêm hậu tố -2", () => {
    const rel = saveCase(input, now);
    const abs = path.resolve(rel);
    expect(path.basename(abs)).toBe("20261217-090507-hop-dong");
    expect(rel).not.toContain("\\");
    for (const f of ["raw.html", "final.html", "meta.json"]) {
      expect(fs.existsSync(path.join(abs, f))).toBe(true);
    }
    const meta = JSON.parse(fs.readFileSync(path.join(abs, "meta.json"), "utf-8"));
    expect(meta).toMatchObject({ company: "acacy", isAppendix: false, sourceName: "Hợp đồng.docx" });
    expect(typeof meta.savedAt).toBe("string");

    const rel2 = saveCase(input, now);
    expect(path.basename(rel2)).toBe("20261217-090507-hop-dong-2");
  });

  it("loadCases trả mẫu, bỏ qua thư mục hỏng kèm warning, hỗ trợ filter", () => {
    const name = path.basename(saveCase(input, now));
    fs.mkdirSync(path.join(tmp, "thieu"));
    fs.writeFileSync(path.join(tmp, "thieu", "raw.html"), "x");
    fs.mkdirSync(path.join(tmp, "sai"));
    fs.writeFileSync(path.join(tmp, "sai", "raw.html"), "x");
    fs.writeFileSync(path.join(tmp, "sai", "final.html"), "y");
    fs.writeFileSync(
      path.join(tmp, "sai", "meta.json"),
      JSON.stringify({ company: "xyz", isAppendix: false, sourceName: "a", savedAt: "t" }),
    );

    const { cases, warnings } = loadCases();
    expect(cases.map((c) => c.name)).toEqual([name]);
    expect(cases[0].raw).toBe("<p>raw</p>");
    expect(cases[0].final).toBe("<p>final</p>");
    expect(warnings).toHaveLength(2);
    expect(warnings.some((w) => w.startsWith("thieu:"))).toBe(true);
    expect(warnings.some((w) => w.startsWith("sai:"))).toBe(true);

    expect(loadCases(name).cases).toHaveLength(1);
  });
});
