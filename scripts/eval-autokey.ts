// Chấm điểm tự gắn key trên các mẫu đã lưu (raw → autoKey so với final). Xem spec §5.
import fs from "fs";
import path from "path";
import { parse } from "node-html-parser";
import { modifyHtml } from "@/lib/modifyHtml";
import { autoKey } from "@/lib/autoKey";
import { extractLines } from "@/lib/autoKey/lines";
import { runRules } from "@/lib/autoKey/rules";
import { detectBlanks } from "@/lib/autoKey/detectBlanks";
import { buildAiSystemPrompt } from "@/lib/autoKey/aiSuggest";
import { loadCases, reportsDir, type EvalCase } from "@/lib/autoKey/eval/cases";
import { scoreCase, summarize, type CaseScore } from "@/lib/autoKey/eval/score";
import { estimateAiCost } from "@/lib/autoKey/eval/cost";

const USAGE = "Cách dùng: npm run eval -- [--case <tên>] [--ai] [--yes] [--json]";

function parseArgs(argv: string[]) {
  const opts = { caseName: undefined as string | undefined, ai: false, yes: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--ai") opts.ai = true;
    else if (a === "--yes") opts.yes = true;
    else if (a === "--json") opts.json = true;
    else if (a === "--case" && argv[i + 1] !== undefined) opts.caseName = argv[++i];
    else return null;
  }
  return opts;
}

const pct = (v: number | null) => (v === null ? "-" : `${(v * 100).toFixed(1)}%`);
const pad = (n: number) => String(n).padStart(2, "0");

function stamp(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function printCost(cases: EvalCase[]) {
  const stats = cases.map((c) => {
    const lines = extractLines(parse(modifyHtml(c.raw)));
    const blanks = detectBlanks(lines, runRules(lines, c.meta.company));
    const json = JSON.stringify(blanks.map(({ id, original, context }) => ({ id, original, context })));
    return { blanks: blanks.length, blankJsonChars: json.length };
  });
  const systemChars = Math.max(...cases.map((c) => buildAiSystemPrompt(c.meta.company).length));
  const e = estimateAiCost(stats, systemChars);
  console.log(`Ước tính gọi AI: ${e.blanks} chỗ trống, ${e.calls} lần gọi`);
  console.log(`  input ~${e.inputTokens} token, output ~${e.outputTokens} token, ~${e.usd.toFixed(4)} USD`);
  console.log("Chạy lại kèm --yes để gọi API thật.");
}

// So với báo cáo eval-*.json mới nhất cùng mode (tên có timestamp nên sort theo tên).
function previousTotals(mode: string): { precision: number | null; recall: number | null } | null {
  const dir = reportsDir();
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir).filter((f) => /^eval-.*\.json$/.test(f)).sort().reverse();
  for (const f of files) {
    try {
      const r = JSON.parse(fs.readFileSync(path.join(dir, f), "utf-8"));
      if (r.mode === mode && r.totals) return { precision: r.totals.precision, recall: r.totals.recall };
    } catch {
      // báo cáo hỏng: bỏ qua
    }
  }
  return null;
}

const delta = (cur: number | null, prev: number | null) =>
  cur === null || prev === null ? "-" : `${((cur - prev) * 100 >= 0 ? "+" : "")}${((cur - prev) * 100).toFixed(1)} điểm`;

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts) {
    console.log(USAGE);
    process.exit(1);
  }

  const { cases, warnings } = loadCases(opts.caseName);
  for (const w of warnings) console.warn(`Cảnh báo: ${w}`);
  if (cases.length === 0) {
    console.log("Chưa có mẫu trong eval/cases/");
    return;
  }

  if (opts.ai && !opts.yes) {
    printCost(cases);
    return;
  }

  const mode = opts.ai ? "ai" : "rules";
  const scored: { c: EvalCase; score: CaseScore; aiStatus: string }[] = [];
  const aiWarnings: string[] = [];
  let aiDisabled = false;
  for (const c of cases) {
    const res = await autoKey(modifyHtml(c.raw), {
      company: c.meta.company,
      isAppendix: c.meta.isAppendix,
      ai: opts.ai,
    });
    const { aiStatus, aiSkipReason } = res.report;
    if (opts.ai) {
      if (aiStatus === "disabled") aiDisabled = true;
      else if (aiStatus === "skipped" || aiSkipReason) {
        aiWarnings.push(`Cảnh báo: ${c.name}: AI ${aiStatus}${aiSkipReason ? ` (${aiSkipReason})` : ""}`);
      }
    }
    scored.push({ c, score: scoreCase(res.html, c.final), aiStatus });
  }
  if (aiDisabled) {
    // Không ghi báo cáo: kết quả chỉ có luật nhưng sẽ bị gắn nhãn "ai", làm sai mốc so sánh.
    console.error(
      "Lỗi: AI đang tắt (thiếu ANTHROPIC_API_KEY hoặc AUTOKEY_AI_ENABLED=false). " +
        "tsx không nạp .env.local; hãy export ANTHROPIC_API_KEY trong shell rồi chạy lại.",
    );
    process.exit(1);
  }
  for (const w of aiWarnings) console.warn(w);
  const totals = summarize(scored.map((s) => s.score));

  if (opts.json) {
    console.log(JSON.stringify({ precision: totals.precision, recall: totals.recall, counts: totals.counts }));
    return;
  }

  console.log(["Mẫu", "Company", "Đúng", "Sai", "Thiếu", "Thừa", "KSS", "Precision", "Recall"].join("\t"));
  for (const { c, score: s } of scored) {
    const k = s.counts;
    console.log([c.name, c.meta.company, k.dung, k.sai, k.thieu, k.thua, k.khongSo, pct(s.precision), pct(s.recall)].join("\t"));
  }
  const t = totals.counts;
  console.log(["TỔNG", "", t.dung, t.sai, t.thieu, t.thua, t.khongSo, pct(totals.precision), pct(totals.recall)].join("\t"));
  console.log("(KSS = không so được)");
  const bs = totals.bySource;
  for (const src of ["rule", "ai", "san-co"] as const) {
    const { dung, sai, thua } = bs[src];
    const den = dung + sai + thua;
    console.log(`Precision nguồn ${src}: ${den === 0 ? "-" : pct(dung / den)} (đúng ${dung}, sai ${sai}, thừa ${thua})`);
  }

  const prev = previousTotals(mode);
  if (prev) {
    console.log(`Δ precision: ${delta(totals.precision, prev.precision)}`);
    console.log(`Δ recall: ${delta(totals.recall, prev.recall)}`);
  } else {
    console.log("Chưa có báo cáo trước để so");
  }

  const dir = reportsDir();
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `eval-${stamp(new Date())}.json`);
  const report = {
    mode,
    totals,
    cases: scored.map(({ c, score: s, aiStatus }) => ({
      name: c.name,
      company: c.meta.company,
      aiStatus,
      counts: s.counts,
      precision: s.precision,
      recall: s.recall,
      errors: s.errors,
    })),
  };
  fs.writeFileSync(file, JSON.stringify(report, null, 2), "utf-8");
  console.log(`Đã ghi báo cáo: ${file}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
