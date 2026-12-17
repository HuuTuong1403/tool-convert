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
let uploads = "";
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "evalapi-"));
  uploads = fs.mkdtempSync(path.join(os.tmpdir(), "evalapi-uploads-"));
  process.env.EVAL_CASES_DIR = tmp;
  process.env.EVAL_UPLOADS_DIR = uploads;
});
afterEach(() => {
  delete process.env.EVAL_CASES_DIR;
  delete process.env.EVAL_UPLOADS_DIR;
  vi.unstubAllEnvs();
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.rmSync(uploads, { recursive: true, force: true });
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

describe("POST /api/eval-case với rawFile", () => {
  const RAW_FILE_ERROR = { error: "File HTML gốc không hợp lệ hoặc không còn trong uploads/" };

  it("rawFile hợp lệ: đọc raw từ uploads/ và lưu đúng nội dung", async () => {
    fs.writeFileSync(path.join(uploads, "123-hop dong.html"), "<p>raw từ uploads</p>", "utf8");
    const r = await evalPost(req({ rawFile: "123-hop dong.html", finalHtml: "<p>b</p>", company: "acacy" }));
    expect(r.status).toBe(200);
    const { dir } = await r.json();
    expect(fs.readFileSync(path.join(dir, "raw.html"), "utf8")).toBe("<p>raw từ uploads</p>");
  });

  it("rawFile không tồn tại: 400", async () => {
    const r = await evalPost(req({ rawFile: "khong-co.html", finalHtml: "<p>b</p>", company: "acacy" }));
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual(RAW_FILE_ERROR);
  });

  it("chặn path traversal / đường dẫn tuyệt đối: 400 và không đọc file ngoài uploads/", async () => {
    // File bí mật nằm cạnh uploads/ (cùng thư mục cha)
    const secret = path.join(path.dirname(uploads), `secret-${path.basename(uploads)}.html`);
    fs.writeFileSync(secret, "<p>bí mật</p>", "utf8");
    fs.mkdirSync(path.join(uploads, "sub"));
    fs.writeFileSync(path.join(uploads, "sub", "a.html"), "<p>a</p>", "utf8");
    try {
      for (const rawFile of [
        `../${path.basename(secret)}`,
        `..\\${path.basename(secret)}`,
        secret,
        "sub/a.html",
        "sub\\a.html",
        "..",
        "",
        123,
      ]) {
        const r = await evalPost(req({ rawFile, finalHtml: "<p>b</p>", company: "acacy" }));
        expect(r.status, String(rawFile)).toBe(400);
      }
      expect(fs.readdirSync(tmp)).toEqual([]);
    } finally {
      fs.rmSync(secret, { force: true });
    }
  });

  it("rawHtml được ưu tiên hơn rawFile", async () => {
    const r = await evalPost(req({ rawHtml: "<p>a</p>", rawFile: "../x", finalHtml: "<p>b</p>", company: "acacy" }));
    expect(r.status).toBe(200);
  });
});

describe("format-html không trả rawHtml", () => {
  it("không formatOnly: không có rawHtml (client tự giữ HTML đã gửi)", async () => {
    vi.stubEnv("AUTOKEY_AI_ENABLED", "false");
    const html = "<div><p>Họ và tên:</p></div>";
    const r = await formatPost(req({ htmlContent: html, company: "acacy" }));
    expect(r.status).toBe(200);
    expect("rawHtml" in (await r.json())).toBe(false);
  });
  it("formatOnly: không có rawHtml", async () => {
    const r = await formatPost(req({ htmlContent: "<p>x</p>", formatOnly: true }));
    expect("rawHtml" in (await r.json())).toBe(false);
  });
});
