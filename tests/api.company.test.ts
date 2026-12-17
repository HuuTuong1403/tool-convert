import { describe, expect, it } from "vitest";
import type { NextRequest } from "next/server";
import { POST as formatPost } from "@/app/api/format-html/route";
import { POST as convertPost } from "@/app/api/convert/route";

const ERR = "Vui lòng chọn công ty (acacy | spiral)";
const req = (b: unknown) =>
  new Request("http://x", { method: "POST", body: JSON.stringify(b) }) as unknown as NextRequest;

describe("API yêu cầu company", () => {
  it("format-html thiếu company: 400", async () => {
    const r = await formatPost(req({ htmlContent: "<div></div>" }));
    expect(r.status).toBe(400);
    expect((await r.json()).error).toBe(ERR);
  });
  it("format-html company sai: 400", async () => {
    const r = await formatPost(req({ htmlContent: "<div></div>", company: "abc" }));
    expect(r.status).toBe(400);
  });
  it("format-html formatOnly không cần company: 200", async () => {
    const r = await formatPost(req({ htmlContent: "<p>x</p>", formatOnly: true }));
    expect(r.status).toBe(200);
  });
  it("convert thiếu company: 400 trước khi gọi GroupDocs", async () => {
    const r = await convertPost(req({ filename: "x.docx" }));
    expect(r.status).toBe(400);
    expect((await r.json()).error).toBe(ERR);
  });
});
