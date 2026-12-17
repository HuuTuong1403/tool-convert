import { describe, expect, it } from "vitest";
import { parse } from "node-html-parser";
import { extractLines } from "@/lib/autoKey/lines";
import { runRules } from "@/lib/autoKey/rules";

const one = (s: string) =>
  runRules(extractLines(parse(`<div class="awdiv"><span class="awspan">${s}</span></div>`)));

describe("runRules: ngày tháng", () => {
  it("ngày/tháng/năm giữ chỗ bằng cụm chữ", () => {
    expect(
      one("Vào ngày ngày hiệu lực tháng tháng hiệu lực năm năm hiệu lực, Chúng tôi gồm có:").map((r) => [
        r.original,
        r.key,
      ]),
    ).toEqual([
      ["ngày hiệu lực", "Insal_Date_Day"],
      ["tháng hiệu lực", "Insal_Date_Month"],
      ["năm hiệu lực", "Insal_Date_Year"],
    ]);
  });

  it("ngày/tháng/năm giữ chỗ bằng […]", () => {
    expect(one("Hôm nay, ngày […] tháng […] năm […], Tôi cam kết").map((r) => r.key)).toEqual([
      "Insal_Date_Day",
      "Insal_Date_Month",
      "Insal_Date_Year",
    ]);
  });

  it("đã là số thì bỏ qua", () => {
    expect(one("Vào ngày 01 tháng 10 năm 2026")).toEqual([]);
  });

  it("từ ngày … đến ngày …", () => {
    expect(one("Thời hạn: Từ ngày …… đến ngày ……").map((r) => r.key)).toEqual([
      "Insal_Apply_Date",
      "Insal_End_Date",
    ]);
  });

  it("dòng thử việc", () => {
    expect(one("Thử việc: Từ ngày [...] đến ngày [...]").map((r) => r.key)).toEqual([
      "Insal_Begin_Probation",
      "Insal_End_Probation",
    ]);
  });

  it("lớp merge field thắng", () => {
    expect(one("Từ ngày «Ngày_hiệu_lực_» đến ngày: «Ngày_hết_hạn»").map((r) => r.key)).toEqual([
      "Insal_Apply_Date",
      "Insal_End_Date",
    ]);
  });
});
