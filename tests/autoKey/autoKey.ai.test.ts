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

  it("đổi unknown sang ai, blank không có key thì giữ nguyên", async () => {
    const r = await autoKey(html, {
      aiOptions: { env, client: client([{ id: "b0", key: "Emp_Birthplace" }, { id: "b1", key: null }]) },
    });
    expect(r.report).toMatchObject({ rule: 0, ai: 1, unknown: 0, aiStatus: "ok" });
    expect(r.html).toContain(`data-autokey="ai" data-autokey-src="«Xyz»">{{Emp_Birthplace}}`);
    expect(r.html).toContain("Ghi chú […]");
    expect((await autoKey(r.html, { ai: false })).html).toBe(r.html);
  });

  it("AI lỗi thì skipped và HTML vẫn là kết quả của luật", async () => {
    const bad = { messages: { parse: vi.fn().mockRejectedValue(new Error("timeout")) } } as any;
    const r = await autoKey(html, { aiOptions: { env, client: bad } });
    expect(r.report.aiStatus).toBe("skipped");
    expect(r.report.aiSkipReason).toMatch(/timeout/);
  });
});
