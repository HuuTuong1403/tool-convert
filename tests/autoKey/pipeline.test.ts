import { afterEach, describe, expect, it, vi } from "vitest";
import { loadFixture } from "../helpers/pipeline";

const MINI = `<html><head><style type="text/css">.awpage{}</style></head><body><div class="awdiv"><span>Ngày sinh:</span></div></body></html>`;

afterEach(() => {
  vi.restoreAllMocks();
  vi.doUnmock("@/lib/autoKey");
  vi.resetModules();
});

describe("processHtml", () => {
  it("autoKey lỗi: dùng HTML của modifyHtml, report null", async () => {
    vi.resetModules();
    vi.doMock("@/lib/autoKey", () => ({ autoKey: vi.fn().mockRejectedValue(new Error("boom")) }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { processHtml } = await import("@/lib/autoKey/pipeline");
    const r = await processHtml(MINI, { isAppendix: false, company: "acacy" });
    expect(r.autoKeyReport).toBeNull();
    expect(r.htmlContent).toContain("Ngày sinh:");
  });

  it("không mock, AI tắt: có report disabled và đánh dấu rule", async () => {
    const old = process.env.AUTOKEY_AI_ENABLED;
    process.env.AUTOKEY_AI_ENABLED = "false";
    try {
      vi.resetModules();
      const { processHtml } = await import("@/lib/autoKey/pipeline");
      const r = await processHtml(loadFixture("ULVTPL.html"), { isAppendix: false, company: "acacy" });
      expect(r.autoKeyReport?.aiStatus).toBe("disabled");
      expect(r.htmlContent).toContain('data-autokey="rule"');
    } finally {
      if (old === undefined) delete process.env.AUTOKEY_AI_ENABLED;
      else process.env.AUTOKEY_AI_ENABLED = old;
    }
  }, 30_000);
});
