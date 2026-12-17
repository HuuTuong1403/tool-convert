import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import type { NextRequest } from "next/server";
import { POST as evalPost } from "@/app/api/eval-case/route";
import { POST as formatPost } from "@/app/api/format-html/route";

const req = (b: unknown) =>
  new Request("http://x", { method: "POST", body: JSON.stringify(b) }) as unknown as NextRequest;

let tmp = "";
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "evalapi-"));
  process.env.EVAL_CASES_DIR = tmp;
});
afterEach(() => {
  delete process.env.EVAL_CASES_DIR;
  vi.unstubAllEnvs();
  fs.rmSync(tmp, { recursive: true, force: true });
});

describe("POST /api/eval-case", () => {
  it("thiếu company: 400", async () => {
    const r = await evalPost(req({ rawHtml: "<p>a</p>", finalHtml: "<p>b</p>" }));
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "Vui lòng chọn công ty (acacy | spiral)" });
  });
  it("finalHtml rỗng: 400", async () => {
    const r = await evalPost(req({ rawHtml: "<p>a</p>", finalHtml: "", company: "acacy" }));
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "Thiếu HTML để lưu mẫu" });
  });
  it("đủ dữ liệu: 200 và file tồn tại", async () => {
    const r = await evalPost(
      req({ rawHtml: "<p>a</p>", finalHtml: "<p>b</p>", company: "spiral", isAppendix: true, sourceName: "x.docx" }),
    );
    expect(r.status).toBe(200);
    const { dir } = await r.json();
    expect(path.resolve(dir).startsWith(path.resolve(tmp))).toBe(true);
    expect(fs.existsSync(path.join(dir, "final.html"))).toBe(true);
  });
});

describe("format-html trả rawHtml", () => {
  it("không formatOnly: có rawHtml đúng bằng HTML gửi lên", async () => {
    vi.stubEnv("AUTOKEY_AI_ENABLED", "false");
    const html = "<div><p>Họ và tên:</p></div>";
    const r = await formatPost(req({ htmlContent: html, company: "acacy" }));
    expect(r.status).toBe(200);
    expect((await r.json()).rawHtml).toBe(html);
  });
  it("formatOnly: không có rawHtml", async () => {
    const r = await formatPost(req({ htmlContent: "<p>x</p>", formatOnly: true }));
    expect("rawHtml" in (await r.json())).toBe(false);
  });
});
