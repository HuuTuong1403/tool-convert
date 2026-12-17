import { describe, expect, it } from "vitest";
import { estimateAiCost } from "@/lib/autoKey/eval/cost";

describe("estimateAiCost", () => {
  it("tính số lần gọi, token và chi phí", () => {
    const r = estimateAiCost([{ blanks: 91, blankJsonChars: 29035 }, { blanks: 0, blankJsonChars: 0 }], 7000);
    expect(r.calls).toBe(4);
    expect(r.blanks).toBe(91);
    expect(r.inputTokens).toBe(Math.round((4 * 7000 + 29035) / 3.5));
    expect(r.outputTokens).toBe(1365);
    expect(r.usd).toBeCloseTo(r.inputTokens * 2e-6 + 1365 * 1e-5);
  });
});
