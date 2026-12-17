import { describe, expect, it, vi } from "vitest";
import { autoKey } from "@/lib/autoKey";

const env = { ANTHROPIC_API_KEY: "k", AUTOKEY_AI_ENABLED: "true" };
const html =
  `<div class="awdiv"><span class="awspan" style="left:0pt">Dân tộc: «Xyz»</span></div>` +
  `<div class="awdiv"><span class="awspan" style="left:0pt">Ghi chú […]</span></div>`;
const client = (suggestions: { id: string; key: string | null }[]) =>
  ({ messages: { parse: vi.fn().mockResolvedValue({ stop_reason: "end_turn", parsed_output: { suggestions } }) } }) as any;

describe("autoKey với AI (mock)", () => {
  it("ai: false không thêm marker unknown nào ngoài luật", async () => {
    const r = await autoKey(html, { ai: false });
    expect(r.report).toMatchObject({ rule: 0, ai: 0, unknown: 1, aiStatus: "disabled" });
  });

  it("đổi unknown sang ai, blank AI trả null thì thành unknown", async () => {
    const r = await autoKey(html, {
      aiOptions: { env, client: client([{ id: "b0", key: "Emp_Birthplace" }, { id: "b1", key: null }]) },
    });
    expect(r.report).toMatchObject({ rule: 0, ai: 1, unknown: 1, aiStatus: "ok" });
    expect(r.report.unknowns).toEqual([{ lineText: "Ghi chú […]", original: "[…]" }]);
    expect(r.html).toContain(`data-autokey="ai" data-autokey-src="«Xyz»">{{Emp_Birthplace}}`);
    expect(r.html).toContain(`<span data-autokey="unknown">[…]</span>`);
    expect((await autoKey(r.html, { ai: false })).html).toBe(r.html);
  });

  it("AI lỗi thì skipped và HTML vẫn là kết quả của luật", async () => {
    const bad = { messages: { parse: vi.fn().mockRejectedValue(new Error("timeout")) } } as any;
    const r = await autoKey(html, { aiOptions: { env, client: bad } });
    expect(r.report.aiStatus).toBe("skipped");
    expect(r.report.aiSkipReason).toMatch(/timeout/);
  });

  it("AI trả key không hợp lệ: chỗ có chữ thành unknown, chạy lại giống hệt", async () => {
    const r = await autoKey(html, {
      aiOptions: { env, client: client([{ id: "b0", key: "Emp_Khong_Co" }, { id: "b1", key: "Khac" }]) },
    });
    expect(r.report).toMatchObject({ ai: 0, unknown: 2, aiStatus: "ok" });
    expect(r.html).not.toContain("Emp_Khong_Co");
    expect((await autoKey(r.html, { ai: false })).html).toBe(r.html);
  });

  it("blank rỗng sau ':' mà AI trả null: không đánh dấu", async () => {
    const h = `<div class="awdiv"><span class="awspan">Điều 1:</span></div>`;
    const r = await autoKey(h, { aiOptions: { env, client: client([{ id: "b0", key: null }]) } });
    expect(r.report).toMatchObject({ unknown: 0, aiStatus: "ok" });
    expect(r.html).not.toContain("data-autokey");
  });

  it("AI skipped: không đánh dấu blank nào", async () => {
    const bad = { messages: { parse: vi.fn().mockRejectedValue(new Error("x")) } } as any;
    const r = await autoKey(html, { aiOptions: { env, client: bad } });
    expect(r.report.unknown).toBe(1); // chỉ «Xyz» của luật
  });
});
