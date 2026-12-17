import { describe, expect, test } from "vitest";
import { autoKey } from "@/lib/autoKey";
import { stripAutoKeyMarks } from "@/lib/autoKey/strip";
import { modifyHtml } from "@/lib/modifyHtml";
import { labelKeyPairs, labelsOfLines, loadFixture, runPipeline } from "../helpers/pipeline";

describe("autoKey golden và hồi quy", () => {
  test("golden ULVTPL vs ULVNPP", async () => {
    const out = labelKeyPairs(await runPipeline(loadFixture("ULVTPL.html"), { company: "acacy", ai: false }));
    const gold = labelKeyPairs(modifyHtml(loadFixture("ULVNPP.golden.html")));
    const tplLabels = labelsOfLines(modifyHtml(loadFixture("ULVTPL.html"))); // nhãn có xuất hiện trong mẫu
    const comparable = [...gold].filter(([label]) => tplLabels.has(label));
    const wrong = comparable.flatMap(([label, keys]) =>
      [...(out.get(label) ?? [])].filter((k) => !keys.has(k)).map((k) => [label, k]),
    );
    const hit = comparable.filter(([label, keys]) => [...(out.get(label) ?? [])].some((k) => keys.has(k)));
    const missing = comparable.filter(([label, keys]) => ![...(out.get(label) ?? [])].some((k) => keys.has(k)));
    console.log("golden", { comparable: comparable.length, hit: hit.length, ratio: hit.length / comparable.length });
    console.log("wrong", JSON.stringify(wrong));
    console.log("missing", JSON.stringify(missing.map(([l, k]) => [l, [...k]])));
    expect(wrong).toEqual([]);
    expect(hit.length / comparable.length).toBeGreaterThanOrEqual(0.9);
  });

  test("appendix golden: các key _New khớp", async () => {
    const gold = labelKeyPairs(modifyHtml(loadFixture("appendix.golden.html")));
    const out = labelKeyPairs(
      await runPipeline(loadFixture("appendix.golden.html"), { company: "acacy", ai: false, isAppendix: true }),
    );
    for (const [label, keys] of gold) for (const k of keys) expect(out.get(label)).toContain(k); // key gõ sẵn không bị đổi
  });

  test.each(["regress-1.html", "regress-2.html", "regress-3.html", "ULVNPP.golden.html"])("hồi quy %s", async (f) => {
    const before = modifyHtml(loadFixture(f)).match(/\{\{\w+\}\}/g) ?? [];
    const after = stripAutoKeyMarks(await runPipeline(loadFixture(f), { company: "acacy", ai: false })).match(/\{\{\w+\}\}/g) ?? [];
    expect(after.length).toBeGreaterThanOrEqual(before.length);
    for (const t of new Set(before)) expect(after).toContain(t);
  });

  test("hiệu năng file lớn", async () => {
    const html = modifyHtml(loadFixture("large.html"));
    const t = performance.now();
    await autoKey(html, { company: "acacy", ai: false });
    const ms = performance.now() - t;
    console.log("large.html ms", Math.round(ms));
    expect(ms).toBeLessThan(5000);
  });

  test("report và chạy lại cho cùng kết quả", async () => {
    const first = await autoKey(modifyHtml(loadFixture("ULVTPL.html")), { company: "acacy", ai: false });
    expect(first.report.rule).toBeGreaterThan(10);
    expect(first.report.aiStatus).toBe("disabled");
    const second = await autoKey(first.html, { company: "acacy", ai: false });
    expect(second.html).toBe(first.html);
  });
});
