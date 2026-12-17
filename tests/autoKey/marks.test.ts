import { describe, expect, it } from "vitest";
import { summaryText, nextMarkIndex } from "@/components/AutoKeyBar";
import { isAppendixFilename } from "@/lib/autoKey/normalize";

describe("AutoKeyBar helpers", () => {
  it("summaryText", () => {
    expect(
      summaryText({ rule: 15, ai: 3, unknown: 2, aiStatus: "ok", unknowns: [] })
    ).toBe("Đã gắn 18 key (15 luật · 3 AI) · 2 chỗ cần xem");
  });
  it("nextMarkIndex", () => {
    expect(nextMarkIndex(3, 2, 1)).toBe(0);
    expect(nextMarkIndex(3, 0, -1)).toBe(2);
    expect(nextMarkIndex(3, -1, 1)).toBe(0);
    expect(nextMarkIndex(0, -1, 1)).toBe(-1);
  });
  it("isAppendixFilename", () => {
    expect(isAppendixFilename("1791-Carlsberg_Phu luc hop dong_4 PC.docx")).toBe(true);
    expect(isAppendixFilename("VNMGTPhuluchopdongDCCDPC.docx")).toBe(true);
    expect(isAppendixFilename("ULVTPLHopdonglaodong1126.docx")).toBe(false);
  });
});
