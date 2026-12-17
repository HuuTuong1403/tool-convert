// Đề xuất luật mới từ các mẫu đã chấm (chỉ luật, không gọi AI). Xem spec §6.
import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { modifyHtml } from "@/lib/modifyHtml";
import { autoKey } from "@/lib/autoKey";
import { rulesConfig } from "@/lib/autoKey/config";
import { stripAutoKeyMarks } from "@/lib/autoKey/strip";
import { loadCases, reportsDir } from "@/lib/autoKey/eval/cases";
import { scoreCase, summarize, type CaseScore } from "@/lib/autoKey/eval/score";
import {
  applySuggestions,
  classifySuggestions,
  type MineInput,
  type Suggestion,
  type SuggestionKind,
} from "@/lib/autoKey/eval/mine";
import { applyWithCheck, evalCandidate, loadedRulesPath, samePath, type EvalRun } from "@/lib/autoKey/eval/applyCheck";

const USAGE = "Cách dùng: npm run keys:mine -- [--min <N>] [--apply] [--rules <đường dẫn>]";
const TOLERANCE = 0.001;

function parseArgs(argv: string[]) {
  const opts = { min: 1, apply: false, rules: undefined as string | undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") opts.apply = true;
    else if (a === "--min" && argv[i + 1] !== undefined) {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 1) return null;
      opts.min = n;
    } else if (a === "--rules" && argv[i + 1] !== undefined) opts.rules = argv[++i];
    else return null;
  }
  return opts;
}

const GROUPS: { kind: SuggestionKind; title: string }[] = [
  { kind: "ap-dung", title: "Áp dụng" },
  { kind: "phu-cap", title: "Phụ cấp" },
  { kind: "mau-thuan", title: "Mâu thuẫn" },
  { kind: "rui-ro", title: "Rủi ro" },
  { kind: "luat-co-khong-bat", title: "Luật có mà không bắt" },
  { kind: "key-mot-cong-ty", title: "Key một công ty" },
];

function formatSuggestion(s: Suggestion): string[] {
  const lines = [`${s.label} → ${s.key} (${s.company}) ×${s.count} [${s.cases.join(", ")}]`];
  lines.push(`  ví dụ: ${s.example}`);
  if (s.reason) lines.push(`  lý do: ${s.reason}`);
  return lines;
}

function render(suggestions: Suggestion[], markdown: boolean): string {
  const out: string[] = [];
  for (const g of GROUPS) {
    const items = suggestions.filter((s) => s.kind === g.kind);
    out.push(markdown ? `## ${g.title}` : `== ${g.title} ==`);
    if (items.length === 0) out.push(markdown ? "(không có)" : "  (không có)");
    for (const s of items) out.push(...formatSuggestion(s).map((l) => (markdown ? l.replace(/^ {2}/, "  ") : `  ${l}`)));
    out.push("");
  }
  return out.join("\n");
}

const pad = (n: number) => String(n).padStart(2, "0");
function stamp(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}
const pct = (v: number | null) => (v === null ? "-" : `${(v * 100).toFixed(1)}%`);

// Chạy eval --json ở process con với luật ứng viên (file tạm) qua AUTOKEY_RULES_PATH.
function runEvalChild(candidatePath: string): EvalRun {
  const env = { ...process.env, AUTOKEY_RULES_PATH: candidatePath };
  const r = spawnSync("npx", ["tsx", "scripts/eval-autokey.ts", "--json"], { env, shell: true, encoding: "utf8" });
  if (r.status !== 0) return { ok: false, stderr: r.stderr };
  try {
    const j = JSON.parse(r.stdout.trim().split(/\r?\n/).pop() ?? "");
    return { ok: true, precision: j.precision, recall: j.recall };
  } catch {
    return { ok: false, stderr: r.stderr || r.stdout };
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts) {
    console.log(USAGE);
    process.exit(1);
  }

  // Luật dùng để phân loại / tính precision "trước" là luật process này đã nạp; --rules chỉ được trỏ đúng file đó.
  const rulesPath = loadedRulesPath();
  if (opts.rules !== undefined && !samePath(opts.rules, rulesPath)) {
    console.error(
      `--rules (${path.resolve(opts.rules)}) khác file luật đang nạp (${rulesPath}). ` +
        "Đặt AUTOKEY_RULES_PATH cùng đường dẫn với --rules, hoặc bỏ --rules.",
    );
    process.exit(1);
  }

  const { cases, warnings } = loadCases();
  for (const w of warnings) console.warn(`Cảnh báo: ${w}`);
  if (cases.length === 0) {
    console.log("Chưa có mẫu trong eval/cases/");
    return;
  }

  const input: MineInput = { errors: [], finals: [] };
  const scores: CaseScore[] = [];
  for (const c of cases) {
    const res = await autoKey(modifyHtml(c.raw), { company: c.meta.company, isAppendix: c.meta.isAppendix, ai: false });
    const score = scoreCase(res.html, c.final);
    scores.push(score);
    for (const e of score.errors) input.errors.push({ ...e, caseName: c.name, company: c.meta.company });
    input.finals.push({ caseName: c.name, company: c.meta.company, html: stripAutoKeyMarks(c.final) });
  }
  const before = summarize(scores);

  const suggestions = classifySuggestions(input, rulesConfig, { min: opts.min });
  console.log(render(suggestions, false));

  const dir = reportsDir();
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `mine-${stamp(new Date())}.md`);
  fs.writeFileSync(file, `# Đề xuất luật\n\n${render(suggestions, true)}`, "utf-8");
  console.log(`Đã ghi báo cáo: ${file}`);

  if (!opts.apply) return;

  const sel = suggestions.filter((s) => s.kind === "ap-dung" || s.kind === "phu-cap");
  if (sel.length === 0) {
    console.log("Không có đề xuất để áp dụng.");
    return;
  }

  // Luật ứng viên luôn được chấm trên file tạm; file luật thật chỉ được ghi một lần khi đã đạt.
  const original = fs.readFileSync(rulesPath, "utf8");
  const toJson = (list: Suggestion[]) => JSON.stringify(applySuggestions(JSON.parse(original), list), null, 2) + "\n";

  const { result, run: last } = applyWithCheck(rulesPath, toJson(sel), runEvalChild, before.precision);

  if (result === "invalid") {
    console.error(last.stderr || "Eval lỗi với luật mới.");
    console.error(`Không ghi ${rulesPath}.`);
    process.exit(1);
  }
  if (result === "drop") {
    console.log(`Precision giảm (${pct(before.precision)} → ${pct(last.precision ?? null)}); không ghi file luật.`);
    const base = (before.precision ?? 0) - TOLERANCE;
    for (const s of sel) {
      // Bỏ riêng đề xuất s: nếu precision hết giảm thì s là nguyên nhân.
      const probe = evalCandidate(toJson(sel.filter((x) => x !== s)), runEvalChild);
      if (probe.ok && (probe.precision ?? 0) >= base) {
        console.log(`Đề xuất làm giảm precision: ${s.label} → ${s.key} (${s.company})`);
      }
    }
    return;
  }
  console.log(`Precision: ${pct(before.precision)} → ${pct(last.precision ?? null)}`);
  console.log(`Recall: ${pct(before.recall)} → ${pct(last.recall ?? null)}`);
  console.log(`Đã ghi ${rulesPath}. Xem thay đổi bằng git diff key_rules.json`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
