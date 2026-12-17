import { describe, expect, it, vi } from "vitest";
import { autoKey } from "@/lib/autoKey";

const env = { ANTHROPIC_API_KEY: "k", AUTOKEY_AI_ENABLED: "true" };
const html =
  `<div class="awdiv"><span class="awspan" style="left:0pt">Dân tộc: «Xyz»</span></div>` +
  `<div class="awdiv"><span class="awspan" style="left:0pt">Ghi chú […]</span></div>`;
const client = (suggestions: { id: string; key: string | null }[]) =>
  ({ beta: { messages: { parse: vi.fn().mockResolvedValue({ stop_reason: "end_turn", parsed_output: { suggestions } }) } } }) as any;

describe("autoKey với AI (mock)", () => {
  it("ai: false không thêm marker unknown nào ngoài luật", async () => {
    const r = await autoKey(html, { company: "acacy", ai: false });
    expect(r.report).toMatchObject({ rule: 0, ai: 0, unknown: 1, aiStatus: "disabled" });
  });

  it("đổi unknown sang ai, blank AI trả null thì thành unknown", async () => {
    const r = await autoKey(html, {
      company: "acacy",
      aiOptions: { env, client: client([{ id: "b0", key: "Emp_Birthplace" }, { id: "b1", key: null }]) },
    });
    expect(r.report).toMatchObject({ rule: 0, ai: 1, unknown: 1, aiStatus: "ok" });
    expect(r.report.unknowns).toEqual([{ lineText: "Ghi chú […]", original: "[…]" }]);
    expect(r.html).toContain(`data-autokey="ai" data-autokey-src="«Xyz»">{{Emp_Birthplace}}`);
    expect(r.html).toContain(`<span data-autokey="unknown">[…]</span>`);
    expect((await autoKey(r.html, { company: "acacy", ai: false })).html).toBe(r.html);
  });

  it("AI lỗi thì skipped và HTML vẫn là kết quả của luật", async () => {
    const bad = { beta: { messages: { parse: vi.fn().mockRejectedValue(new Error("timeout")) } } } as any;
    const r = await autoKey(html, { company: "acacy", aiOptions: { env, client: bad } });
    expect(r.report.aiStatus).toBe("skipped");
    expect(r.report.aiSkipReason).toMatch(/timeout/);
  });

  it("AI trả key không hợp lệ: chỗ có chữ thành unknown, chạy lại giống hệt", async () => {
    const r = await autoKey(html, {
      company: "acacy",
      aiOptions: { env, client: client([{ id: "b0", key: "Emp_Khong_Co" }, { id: "b1", key: "Khac" }]) },
    });
    expect(r.report).toMatchObject({ ai: 0, unknown: 2, aiStatus: "ok" });
    expect(r.html).not.toContain("Emp_Khong_Co");
    expect((await autoKey(r.html, { company: "acacy", ai: false })).html).toBe(r.html);
  });

  it("blank rỗng sau ':' mà AI trả null: không đánh dấu", async () => {
    const h = `<div class="awdiv"><span class="awspan">Điều 1:</span></div>`;
    const r = await autoKey(h, { company: "acacy", aiOptions: { env, client: client([{ id: "b0", key: null }]) } });
    expect(r.report).toMatchObject({ unknown: 0, aiStatus: "ok" });
    expect(r.html).not.toContain("data-autokey");
  });

  it("AI skipped: blank có chữ vẫn được đánh dấu unknown", async () => {
    const bad = { beta: { messages: { parse: vi.fn().mockRejectedValue(new Error("x")) } } } as any;
    const r = await autoKey(html, { company: "acacy", aiOptions: { env, client: bad } });
    expect(r.report).toMatchObject({ unknown: 2, aiStatus: "skipped" });
  });

  it("AI disabled (thiếu key): blank có chữ được đánh dấu, blank rỗng thì không", async () => {
    const r = await autoKey(html + `<div class="awdiv"><span class="awspan">Điều 1:</span></div>`, {
      company: "acacy",
      aiOptions: { env: {} },
    });
    expect(r.report).toMatchObject({ unknown: 2, aiStatus: "disabled" });
    expect(r.html).toContain(`<span data-autokey="unknown">[…]</span>`);
  });

  it("AI trả key _New: không nhận, blank thành unknown", async () => {
    const r = await autoKey(html, {
      company: "acacy",
      aiOptions: { env, client: client([{ id: "b0", key: "Insal_Position_New" }, { id: "b1", key: "Insal_Position_New" }]) },
    });
    expect(r.report).toMatchObject({ ai: 0, unknown: 2, aiStatus: "ok" });
    expect(r.html).not.toContain("Insal_Position_New");
  });

  it("key chỉ có ở Spiral: Acacy loại (unknown), Spiral nhận", async () => {
    const c = () => client([{ id: "b0", key: "Insal_Contract_Value_01" }, { id: "b1", key: null }]);
    const a = await autoKey(html, { company: "acacy", aiOptions: { env, client: c() } });
    expect(a.report).toMatchObject({ ai: 0, unknown: 2 });
    expect(a.html).not.toContain("Insal_Contract_Value_01");
    const s = await autoKey(html, { company: "spiral", aiOptions: { env, client: c() } });
    expect(s.report).toMatchObject({ ai: 1 });
    expect(s.html).toContain("{{Insal_Contract_Value_01}}");
  });
});
