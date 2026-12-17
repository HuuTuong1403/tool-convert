# Eval auto-key và script rút luật — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lưu cặp (HTML thô, HTML hoàn chỉnh) từ editor, chấm auto-key bằng cách gióng theo dòng, và đề xuất / áp dụng luật mới vào `key_rules.json`.

**Architecture:** Logic thuần nằm trong `src/lib/autoKey/eval/` (label, skeleton, align, score, cost, mine). Phần đọc / ghi file nằm trong `cases.ts`, chỉ được dùng bởi route `POST /api/eval-case` và hai script CLI chạy bằng `tsx`. Script rút luật kiểm tra lại luật mới bằng cách chạy eval trong process con, vì `config.ts` nạp `key_rules.json` lúc import.

**Tech Stack:** Next.js 15 route handler, TypeScript strict, node-html-parser, Vitest, tsx (mới).

**Spec:** `docs/superpowers/specs/2026-12-17-autokey-eval-mining-design.md`

## Global Constraints

- `eval/cases/` và `eval/reports/` nằm trong `.gitignore`; không commit mẫu thật hay báo cáo.
- Thư mục mẫu: `process.env.EVAL_CASES_DIR ?? <cwd>/eval/cases`; thư mục báo cáo: `process.env.EVAL_REPORTS_DIR ?? <cwd>/eval/reports`.
- Ngưỡng gióng dòng `0.8` (Dice bigram ký tự); nhóm AI 30 chỗ trống; giá Sonnet 5.5 $2 / $10 mỗi 1M token input / output; ước tính token = ký tự / 3.5; output ≈ 15 token mỗi chỗ trống.
- Precision tổng giảm hơn `0.001` sau `--apply` thì khôi phục `key_rules.json`.
- Thông báo lỗi route: `"Vui lòng chọn công ty (acacy | spiral)"`, `"Thiếu HTML để lưu mẫu"`.
- Text hiển thị / báo cáo bằng tiếng Việt; comment code tiếng Việt.
- Eval chỉ-luật không gọi mạng; `--ai` chỉ gọi API khi có `--yes`.
- Không đổi hành vi auto-key / convert cho người dùng (ngoài trường `rawHtml` thêm vào response).
- Không đọc `.env*`; không commit `uploads/`, `.env*`, `.agents/`, `.claude/`, `skills-lock.json`, file `.docx` ở gốc repo.

## Review Focus

- Bản hoàn chỉnh bị sửa nhiều (gộp span, sửa chữ, thêm / xoá dòng): các dòng vẫn gióng đúng, dòng không ghép được không bị tính là sai — test ở Task 2.
- Cùng một key xuất hiện nhiều lần trên một dòng hoặc ở nhiều dòng giống nhau (chữ ký hai bên): đếm đúng / thiếu theo LCS, không ghép chéo — test ở Task 3.
- Thư mục mẫu hỏng (thiếu `meta.json`, JSON lỗi, company sai): `loadCases` bỏ qua kèm cảnh báo, không làm sập eval — test ở Task 4.
- Nhãn có ký tự đặc biệt của regex (`ong/ba`, `(1)`, `.`): sau `--apply` luật mới khớp đúng nhãn đã chuẩn hoá và `validateRules` vẫn qua — test ở Task 7.
- `--apply` làm `key_rules.json` lỗi hoặc làm giảm precision: file được khôi phục giống hệt từng byte — test ở Task 8.

---

### Task 1: Nền tảng — gitignore, tsx, `labelBefore`, khung chữ dòng

**Files:**
- Modify: `.gitignore`, `package.json` (devDependency `tsx`)
- Create: `src/lib/autoKey/eval/label.ts`, `src/lib/autoKey/eval/skeleton.ts`
- Modify: `tests/helpers/pipeline.ts` (import `labelBefore` từ module mới, xoá bản cũ)
- Test: `tests/eval/label.test.ts`, `tests/eval/skeleton.test.ts`

**Interfaces:**
- Produces:
  - `labelBefore(prefix: string): string` — y hệt bản trong `tests/helpers/pipeline.ts` hiện tại (tối đa 4 từ cuối, bỏ `{{...}}`, `:`, số mục, rồi `normalize`).
  - `colonLabels(text: string): { label: string; hasKey: boolean }[]` — với mỗi `:` trong `text`: `label = labelBefore(text.slice(0, viTriDauHaiCham))`; `hasKey` = đoạn từ sau `:` tới `:` kế tiếp (hoặc cuối dòng) có `{{\w+}}`. Bỏ phần tử có `label` rỗng.
  - `lineSkeleton(text: string): string` — `normalize(text)`, bỏ `{{\w+}}`, `[?]`, mọi chuỗi gồm ≥ 2 ký tự trong tập `. … _ -`, gộp khoảng trắng, trim.
  - `dice(a: string, b: string): number` — hệ số Dice trên multiset bigram ký tự; hai chuỗi bằng nhau (kể cả rỗng) → `1`; một chuỗi có < 2 ký tự còn chuỗi kia khác nó → `0`.

- [ ] **Step 1: Thêm `.gitignore` và tsx**

Thêm vào `.gitignore`:
```
# eval auto-key (template khách hàng)
/eval/cases/
/eval/reports/
```
Chạy `npm install -D tsx`.

- [ ] **Step 2: Viết test thất bại**

```ts
// tests/eval/label.test.ts
import { describe, expect, it } from "vitest";
import { colonLabels, labelBefore } from "@/lib/autoKey/eval/label";

describe("labelBefore", () => {
  it("lấy tối đa 4 từ cuối, bỏ số mục và key", () => {
    expect(labelBefore("1. Họ và tên: ")).toBe("ho va ten");
    expect(labelBefore("{{Emp_Name}} Ngày sinh")).toBe("ngay sinh");
    expect(labelBefore("a b c d e f")).toBe("c d e f");
  });
});
describe("colonLabels", () => {
  it("đánh dấu nhãn có / không có key phía sau", () => {
    expect(colonLabels("Họ tên: {{Emp_Name}} Giới tính: ……")).toEqual([
      { label: "ho ten", hasKey: true },
      { label: "gioi tinh", hasKey: false }, // labelBefore bỏ {{...}} đứng trước
    ]);
  });
});
```

```ts
// tests/eval/skeleton.test.ts
import { describe, expect, it } from "vitest";
import { dice, lineSkeleton } from "@/lib/autoKey/eval/skeleton";

describe("lineSkeleton", () => {
  it("bỏ key, chuỗi chấm, [?], gộp khoảng trắng", () => {
    expect(lineSkeleton("Họ tên: {{Emp_Name}}")).toBe("ho ten:");
    expect(lineSkeleton("Họ tên: ……………")).toBe("ho ten:");
    expect(lineSkeleton("Họ tên: .......  [?]")).toBe("ho ten:");
  });
});
describe("dice", () => {
  it("giống hệt = 1, khác hẳn = 0, gần giống > 0.8", () => {
    expect(dice("ho ten:", "ho ten:")).toBe(1);
    expect(dice("", "")).toBe(1);
    expect(dice("abc", "xyz")).toBe(0);
    expect(dice("ngay sinh cua nguoi lao dong:", "ngay sinh nguoi lao dong:")).toBeGreaterThan(0.8);
  });
});
```

- [ ] **Step 3: Chạy test, thấy FAIL** — `npx vitest run tests/eval` → lỗi không tìm thấy module.

- [ ] **Step 4: Viết `label.ts`, `skeleton.ts`; sửa `tests/helpers/pipeline.ts` import `labelBefore`**

- [ ] **Step 5: Chạy test** — `npx vitest run tests/eval tests/autoKey/autoKey.golden.test.ts` → PASS (golden vẫn qua).

- [ ] **Step 6: Commit**
```bash
git add .gitignore package.json package-lock.json src/lib/autoKey/eval tests/eval tests/helpers/pipeline.ts
git commit -m "feat(eval): label and line skeleton helpers, tsx"
```

---

### Task 2: Gióng dòng

**Files:**
- Create: `src/lib/autoKey/eval/align.ts`
- Test: `tests/eval/align.test.ts`

**Interfaces:**
- Consumes: `lineSkeleton`, `dice` (Task 1).
- Produces: `alignLines(outTexts: string[], finalTexts: string[], threshold = 0.8): [number, number][]` — trả các cặp `[iOut, iFinal]`, tăng dần theo cả hai chỉ số. Hai dòng ghép được khi `dice(lineSkeleton(a), lineSkeleton(b)) >= threshold`; riêng khi cả hai khung rỗng thì chỉ ghép khi cả hai dòng đều chứa `{{\w+}}`. Chọn tập cặp có tổng độ giống lớn nhất (quy hoạch động O(n·m); tính trước bigram của mỗi dòng).

- [ ] **Step 1: Viết test thất bại**

```ts
import { describe, expect, it } from "vitest";
import { alignLines } from "@/lib/autoKey/eval/align";

describe("alignLines", () => {
  it("ghép dòng giống nhau, bỏ qua dòng chèn thêm", () => {
    const out = ["Họ tên: ……", "Ngày sinh: ……", "Nơi sinh: ……"];
    const fin = ["Họ tên: {{Emp_Name}}", "Dòng mới hoàn toàn khác biệt", "Ngày sinh: {{Emp_Birthday}}", "Nơi sinh: {{Emp_Birthplace}}"];
    expect(alignLines(out, fin)).toEqual([[0, 0], [1, 2], [2, 3]]);
  });
  it("dòng bị sửa vài chữ vẫn ghép, dòng bị xoá không làm lệch dòng sau", () => {
    const out = ["Địa chỉ thường trú của người lao động: ……", "Dòng sẽ bị xoá đi", "Số CCCD: ……"];
    const fin = ["Địa chỉ thường trú người lao động: {{Emp_Address}}", "Số CCCD: {{Emp_Indentity_No}}"];
    expect(alignLines(out, fin)).toEqual([[0, 0], [2, 1]]);
  });
  it("khung rỗng chỉ ghép khi cả hai có key", () => {
    expect(alignLines(["{{Emp_Name}}"], ["{{Emp_Sex}}"])).toEqual([[0, 0]]);
    expect(alignLines(["……"], ["{{Emp_Sex}}"])).toEqual([]);
  });
  it("không ghép chéo thứ tự", () => {
    const pairs = alignLines(["A dong mot: x", "B dong hai: y"], ["B dong hai: y", "A dong mot: x"]);
    expect(pairs).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Chạy test, thấy FAIL** — `npx vitest run tests/eval/align.test.ts`.
- [ ] **Step 3: Viết `alignLines`.**
- [ ] **Step 4: Chạy test, PASS.**
- [ ] **Step 5: Commit** — `git add src/lib/autoKey/eval/align.ts tests/eval/align.test.ts && git commit -m "feat(eval): line alignment"`

---

### Task 3: Chấm điểm

**Files:**
- Create: `src/lib/autoKey/eval/score.ts`
- Test: `tests/eval/score.test.ts`

**Interfaces:**
- Consumes: `extractLines` (`@/lib/autoKey/lines`), `parse` (node-html-parser), `alignLines` (Task 2), `labelBefore` (Task 1), `stripAutoKeyMarks`.
- Produces:
```ts
export type OccSource = "rule" | "ai" | "san-co";
export interface KeyOcc { key: string; source: OccSource; index: number } // index: vị trí "{{" trong text dòng
export interface LineKeys { text: string; keys: KeyOcc[] }
export function keyOccurrences(html: string): LineKeys[];
// Mỗi dòng của extractLines(parse(html)). text = text dòng sau khi gỡ marker (stripAutoKeyMarks trên text, nên "[?]" của unknown biến mất).
// Nguồn: key nằm trong phần tử data-autokey="rule" | "ai" → nguồn đó; không nằm trong marker → "san-co".
// Chỉ tính key thuộc chính dòng đó (không lấy phần của div.awdiv lồng bên trong, giống extractLines).

export interface Counts { dung: number; sai: number; thieu: number; thua: number; khongSo: number }
export interface CaseError {
  type: "sai" | "thieu" | "thua";
  expected: string | null; actual: string | null; source: OccSource | null;
  label: string; finalLine: string; outLine: string;
}
export interface Score {
  counts: Counts;
  bySource: Record<OccSource, { dung: number; sai: number; thua: number }>;
  precision: number | null; recall: number | null;
}
export interface CaseScore extends Score { errors: CaseError[] }
export function scoreCase(outHtml: string, finalHtml: string): CaseScore;
export function summarize(scores: Score[]): Score;
```
  - Trên mỗi cặp dòng: LCS theo `key`; phần chung → `dung` (cộng `bySource[src].dung`); phần còn lại ghép theo thứ tự → `sai`; dư bên final → `thieu` (source `null`); dư bên out → `thua`.
  - `label`: với `sai` / `thieu` là `labelBefore(finalLine.slice(0, occ.index))` của key mong đợi; với `thua` là `labelBefore(outLine.slice(0, occ.index))`.
  - `khongSo`: tổng số key trên các dòng (cả hai bên) không ghép được.
  - `precision = dung / (dung + sai + thua)`, `recall = dung / (dung + sai + thieu)`; mẫu số 0 → `null`.
  - `finalHtml` có thể còn marker (an toàn: gỡ bằng `stripAutoKeyMarks` trước khi tách dòng).

- [ ] **Step 1: Viết test thất bại**

Helper trong test: `const div = (inner: string) => \`<div class="awdiv">${inner}</div>\``; `const mark = (src: string, key: string) => \`<span data-autokey="${src}" data-autokey-src="">{{${key}}}</span>\``.

```ts
it("nguồn rule / ai / sẵn có", () => {
  const lines = keyOccurrences(div(`Họ tên: ${mark("rule", "Emp_Name")} Giới tính: ${mark("ai", "Emp_Sex")} {{Emp_Code}}`));
  expect(lines[0].keys.map((k) => [k.key, k.source])).toEqual([["Emp_Name", "rule"], ["Emp_Sex", "ai"], ["Emp_Code", "san-co"]]);
  expect(lines[0].text).not.toContain("data-autokey");
});
it("đủ loại đúng / sai / thiếu / thừa / không so được", () => {
  const out = div(`Họ tên: ${mark("rule", "Emp_Name")}`) + div(`Ngày sinh: ${mark("ai", "Emp_Sex")}`) + div(`Nơi sinh: ……`) + div(`Ghi chú: ${mark("rule", "Emp_Note")}`) + div(`Dòng chỉ có ở out ${mark("rule", "Emp_X")}`);
  const fin = div(`Họ tên: {{Emp_Name}}`) + div(`Ngày sinh: {{Emp_Birthday}}`) + div(`Nơi sinh: {{Emp_Birthplace}}`) + div(`Ghi chú:`) + div(`Một dòng hoàn toàn mới {{Emp_Y}}`);
  const s = scoreCase(out, fin);
  expect(s.counts).toEqual({ dung: 1, sai: 1, thieu: 1, thua: 1, khongSo: 2 });
  expect(s.bySource.rule).toEqual({ dung: 1, sai: 0, thua: 1 });
  expect(s.bySource.ai).toEqual({ dung: 0, sai: 1, thua: 0 });
  expect(s.precision).toBeCloseTo(1 / 3);
  expect(s.recall).toBeCloseTo(1 / 3);
  expect(s.errors.find((e) => e.type === "thieu")).toMatchObject({ expected: "Emp_Birthplace", label: "noi sinh", source: null });
});
it("key lặp trên một dòng và hai dòng giống nhau không ghép chéo", () => {
  const out = div(`Bên A: ${mark("rule", "Emp_Name")} Bên B: ……`) + div(`Ký tên ${mark("rule", "Emp_Name")}`) + div(`Ký tên ……`);
  const fin = div(`Bên A: {{Emp_Name}} Bên B: {{Emp_Name}}`) + div(`Ký tên {{Emp_Name}}`) + div(`Ký tên {{Emp_Name}}`);
  expect(scoreCase(out, fin).counts).toEqual({ dung: 2, sai: 0, thieu: 2, thua: 0, khongSo: 0 });
});
it("mẫu số 0 cho null; summarize cộng dồn", () => {
  const empty = scoreCase(div("Không có key"), div("Không có key"));
  expect(empty.precision).toBeNull();
  expect(empty.recall).toBeNull();
  const t = summarize([scoreCase(div(`A: ${mark("rule", "Emp_Name")}`), div("A: {{Emp_Name}}")), empty]);
  expect(t.counts.dung).toBe(1);
  expect(t.precision).toBe(1);
});
```

- [ ] **Step 2: FAIL** — `npx vitest run tests/eval/score.test.ts`.
- [ ] **Step 3: Viết `score.ts`.**
- [ ] **Step 4: PASS.**
- [ ] **Step 5: Commit** — `git commit -m "feat(eval): per-line key scoring"` (kèm 2 file).

---

### Task 4: Lưu / nạp mẫu và route `POST /api/eval-case`

**Files:**
- Create: `src/lib/autoKey/eval/cases.ts`, `src/app/api/eval-case/route.ts`
- Modify: `src/app/api/convert/route.ts`, `src/app/api/format-html/route.ts` (thêm `rawHtml` vào response thành công; không thêm ở nhánh `formatOnly`)
- Test: `tests/eval/cases.test.ts`, `tests/api.evalCase.test.ts`; sửa `tests/api.company.test.ts` nếu nó so khớp toàn bộ body format-html.

**Interfaces:**
- Consumes: `isCompany`, `Company` (`@/lib/keyTemplate`).
- Produces:
```ts
export interface CaseMeta { company: Company; isAppendix: boolean; sourceName: string; savedAt: string }
export interface EvalCase { name: string; raw: string; final: string; meta: CaseMeta }
export function casesDir(): string;     // EVAL_CASES_DIR ?? <cwd>/eval/cases
export function reportsDir(): string;   // EVAL_REPORTS_DIR ?? <cwd>/eval/reports
export function slugify(name: string): string; // bỏ đuôi file, bỏ dấu, chỉ [a-z0-9-], gộp "-", tối đa 60 ký tự; rỗng → "mau"
export function saveCase(
  input: { rawHtml: string; finalHtml: string; company: Company; isAppendix: boolean; sourceName: string },
  now?: Date,
): string; // tạo <casesDir>/<YYYYMMDD-HHmmss>-<slug>[-2|-3…]/{raw.html, final.html, meta.json}; trả đường dẫn tương đối so với cwd, dùng "/"
export function loadCases(filter?: string): { cases: EvalCase[]; warnings: string[] };
// filter: chỉ thư mục có tên đúng bằng filter. Thư mục thiếu file / meta JSON lỗi / company sai → bỏ qua, thêm warning "<tên>: <lý do>". Sắp xếp theo tên.
```
- Route: body `{ rawHtml, finalHtml, company, isAppendix, sourceName }`. Kiểm tra company trước (400 + thông báo company), rồi HTML rỗng / không phải chuỗi (400 `"Thiếu HTML để lưu mẫu"`). Thành công 200 `{ dir }`. Lỗi ghi file 500 `{ error: "Không lưu được mẫu", details }`.
- Response convert / format-html thêm `rawHtml` = chuỗi đã truyền vào `processHtml`.

- [ ] **Step 1: Viết test thất bại**

`tests/eval/cases.test.ts` (dùng `fs.mkdtempSync(path.join(os.tmpdir(), "evalcase-"))`, gán `process.env.EVAL_CASES_DIR` trong `beforeEach`, xoá trong `afterEach`):
- `slugify("Hợp đồng LĐ (v2).docx")` → `"hop-dong-ld-v2"`; `slugify("…")` → `"mau"`.
- `saveCase(input, new Date(2026, 11, 17, 9, 5, 7))` → thư mục tên `20261217-090507-<slug>` có đủ 3 file, `meta.json` có `company`, `isAppendix`, `sourceName`, `savedAt`; gọi lần hai cùng `now` → hậu tố `-2`.
- `loadCases()` trả mẫu vừa lưu; thêm một thư mục chỉ có `raw.html`, và một thư mục có `meta.json` với `company: "xyz"` → hai warning, không throw; `loadCases("<tên>")` chỉ trả một mẫu.

`tests/api.evalCase.test.ts` (gọi thẳng `POST` của route với `new Request(...)`, giống `tests/api.company.test.ts`):
- thiếu company → 400, body `{ error: "Vui lòng chọn công ty (acacy | spiral)" }`;
- company đúng, `finalHtml: ""` → 400 `{ error: "Thiếu HTML để lưu mẫu" }`;
- đủ dữ liệu → 200, `dir` bắt đầu bằng đường dẫn thư mục tạm (tương đối), file tồn tại.
- format-html (không formatOnly, company hợp lệ, AI tắt qua `AUTOKEY_AI_ENABLED=false`) → body có `rawHtml` đúng bằng HTML gửi lên; formatOnly → không có `rawHtml`.

- [ ] **Step 2: FAIL** — `npx vitest run tests/eval/cases.test.ts tests/api.evalCase.test.ts`.
- [ ] **Step 3: Viết `cases.ts`, route, thêm `rawHtml` vào hai route cũ.**
- [ ] **Step 4: PASS**; chạy thêm `npx vitest run tests/api.company.test.ts`.
- [ ] **Step 5: Commit** — `git commit -m "feat(eval): save/load eval cases and /api/eval-case"`.

---

### Task 5: Nút "Lưu làm mẫu chấm điểm" trong editor

**Files:**
- Modify: `src/app/page.tsx`, `src/components/ConversionHandler.tsx`, `src/components/HTMLEditor.tsx`

**Interfaces:**
- Consumes: response `rawHtml` (Task 4), route `/api/eval-case` (Task 4).
- Produces: kiểu `htmlData` (ở `page.tsx` và `HTMLEditorProps.htmlData`) thêm `rawHtml?: string`, `isAppendix?: boolean`, `sourceName?: string`.
  - Convert: `ConversionHandler` chuyển `rawHtml` từ response vào `onConversionSuccess`; `page.tsx` đặt `isAppendix` (state hiện tại) và `sourceName = uploadedFile.originalName`.
  - Nhập HTML: `rawHtml` từ response, `isAppendix` hiện tại, `sourceName = "html-input"`.
  - `handleHtmlSave` giữ nguyên các trường này (đã spread `htmlData`).

- [ ] **Step 1: Thêm nút cạnh nút Download**, nhãn "Lưu làm mẫu chấm điểm", icon `lucide-react` `FlaskConical`.
  - `disabled` khi thiếu `htmlData.rawHtml` hoặc `htmlData.company`; `title` khi disabled: `"Chỉ lưu được mẫu vừa convert hoặc vừa nhập HTML"`.
  - Khi bấm: `const html = getLatestHtml()`; đếm `data-autokey="unknown"` trong `html`; N > 0 → `confirm(\`Còn ${N} chỗ chưa gắn key, vẫn lưu?\`)`, huỷ thì dừng.
  - Gửi `POST /api/eval-case` `{ rawHtml, finalHtml: stripAutoKeyMarks(html), company, isAppendix: htmlData.isAppendix ?? false, sourceName: htmlData.sourceName ?? htmlData.outputFilename }`.
  - OK → `alert(\`Đã lưu mẫu: ${data.dir}\`)`; lỗi → `alert(data.error ?? "Không lưu được mẫu")`.

- [ ] **Step 2: Kiểm tra** — `npx tsc --noEmit`, `npm run lint` (không thêm warning mới), `npm test` PASS.

- [ ] **Step 3: Kiểm tra tay** (nếu có thể chạy dev server với `AUTOKEY_AI_ENABLED=false` và `EVAL_CASES_DIR` trỏ vào thư mục tạm): chế độ nhập HTML với HTML tổng hợp → bấm nút → thấy alert và 3 file trong thư mục tạm. Dọn thư mục tạm sau đó.

- [ ] **Step 4: Commit** — `git commit -m "feat(editor): save current template as eval case"`.

---

### Task 6: CLI `npm run eval` và ước tính chi phí AI

**Files:**
- Create: `src/lib/autoKey/eval/cost.ts`, `scripts/eval-autokey.ts`
- Modify: `src/lib/autoKey/aiSuggest.ts` (export `buildSystem` dưới tên `buildAiSystemPrompt(company: Company): string`, `aiSuggest` dùng lại nó), `package.json` (`"eval": "tsx scripts/eval-autokey.ts"`)
- Test: `tests/eval/cost.test.ts`, `tests/eval/cli.test.ts`

**Interfaces:**
- Consumes: `loadCases`, `reportsDir` (Task 4); `scoreCase`, `summarize` (Task 3); `autoKey`, `modifyHtml`, `extractLines`, `runRules`, `detectBlanks`.
- Produces:
```ts
// cost.ts
export function estimateAiCost(
  cases: { blanks: number; blankJsonChars: number }[],
  systemChars: number,
): { blanks: number; calls: number; inputTokens: number; outputTokens: number; usd: number };
// calls = Σ ceil(blanks / 30); inputTokens = round((calls*systemChars + Σ blankJsonChars) / 3.5);
// outputTokens = 15 * Σ blanks; usd = inputTokens*2/1e6 + outputTokens*10/1e6.
```
- CLI `scripts/eval-autokey.ts`, cờ: `--case <tên>`, `--ai`, `--yes`, `--json`.
  1. `loadCases(filter)`; in từng warning; không có mẫu → in `"Chưa có mẫu trong eval/cases/"`, thoát 0.
  2. `--ai` không kèm `--yes`: với mỗi mẫu tính blanks bằng `detectBlanks(extractLines(parse(modifyHtml(raw))), runRules(lines, company))`, `blankJsonChars` = độ dài `JSON.stringify` các `{id, original, context}`; in ước tính `estimateAiCost` (systemChars theo company của từng mẫu, lấy max), in `"Chạy lại kèm --yes để gọi API thật."`, thoát 0.
  3. Chấm từng mẫu: `out = (await autoKey(modifyHtml(raw), { company, isAppendix, ai: aiMode })).html`; `scoreCase(out, final)`.
  4. `--json`: chỉ in `JSON.stringify({ precision, recall, counts })` của tổng ra stdout, không ghi báo cáo, thoát 0.
  5. Ngược lại: in bảng (mỗi mẫu: tên, company, đúng, sai, thiếu, thừa, không so được, precision, recall — dạng %, `null` in `-`); dòng tổng; precision theo nguồn; so với báo cáo `eval-*.json` mới nhất cùng `mode` trong `reportsDir()` (in `Δ precision`, `Δ recall` theo điểm %, hoặc `"Chưa có báo cáo trước để so"`). Ghi `reportsDir()/eval-<YYYYMMDD-HHmmss>.json` đúng cấu trúc spec §5.4 (mỗi error kèm `type, expected, actual, source, label, finalLine, outLine`).
  6. Tham số lạ → in hướng dẫn, thoát 1.

- [ ] **Step 1: Viết test thất bại**

`tests/eval/cost.test.ts`:
```ts
const r = estimateAiCost([{ blanks: 91, blankJsonChars: 29035 }, { blanks: 0, blankJsonChars: 0 }], 7000);
expect(r.calls).toBe(4);
expect(r.blanks).toBe(91);
expect(r.inputTokens).toBe(Math.round((4 * 7000 + 29035) / 3.5));
expect(r.outputTokens).toBe(1365);
expect(r.usd).toBeCloseTo(r.inputTokens * 2e-6 + 1365 * 1e-5);
```

`tests/eval/cli.test.ts` (timeout 60s; `spawnSync("npx", ["tsx", "scripts/eval-autokey.ts", ...args], { env: { ...process.env, EVAL_CASES_DIR: tmpCases, EVAL_REPORTS_DIR: tmpReports, AUTOKEY_AI_ENABLED: "false" }, shell: true, encoding: "utf8" })`), tạo một mẫu tổng hợp bằng `saveCase` với raw `<div class="awdiv"><span>Họ và tên: ……</span></div>` và final `<div class="awdiv"><span>Họ và tên: {{Emp_Name}}</span></div>`, company `acacy`:
- `--json` → exit 0, stdout parse được, `counts.dung === 1`, `precision === 1`.
- không cờ → exit 0, có đúng một file `eval-*.json` trong `tmpReports`, chạy lần hai in `Δ precision`.
- `--ai` (không `--yes`) → exit 0, stdout chứa `"--yes"`, không gọi mạng (env không có `ANTHROPIC_API_KEY` thật — xoá biến này trong env của process con).
- thư mục mẫu rỗng → stdout chứa `"Chưa có mẫu"`.

- [ ] **Step 2: FAIL.**
- [ ] **Step 3: Viết `cost.ts`, export `buildAiSystemPrompt`, viết CLI, thêm npm script.**
- [ ] **Step 4: PASS** — `npx vitest run tests/eval tests/autoKey/aiSuggest.test.ts`.
- [ ] **Step 5: Commit** — `git commit -m "feat(eval): npm run eval CLI with AI cost estimate"`.

---

### Task 7: Phân loại và áp dụng đề xuất luật

**Files:**
- Create: `src/lib/autoKey/eval/mine.ts`
- Test: `tests/eval/mine.test.ts`

**Interfaces:**
- Consumes: `CaseError` (Task 3), `colonLabels` (Task 1), `getTemplateKeys`, `findKeyByName`, `findKeyByStrippedName`, `stripAllowanceNoise`, `normalize`, `extractLines`, `RulesConfig`.
- Produces:
```ts
export type SuggestionKind = "ap-dung" | "phu-cap" | "mau-thuan" | "luat-co-khong-bat" | "key-mot-cong-ty" | "rui-ro";
export interface Suggestion {
  kind: SuggestionKind; label: string; key: string; company: Company;
  count: number; cases: string[]; example: string;   // example = finalLine của lần gặp đầu
  synonym?: { name: string; value: string };         // chỉ với "phu-cap": allowanceSynonyms[company][name] = value
  reason?: string;                                    // lý do cho mau-thuan / rui-ro / luat-co-khong-bat
}
export interface MineInput {
  errors: (CaseError & { caseName: string; company: Company })[];
  finals: { caseName: string; company: Company; html: string }[];
}
export function classifySuggestions(input: MineInput, rules: RulesConfig, opts?: { min?: number }): Suggestion[];
export function applySuggestions<T extends { labels: { pattern: string; key: string }[]; allowanceSynonyms: Record<string, Record<string, string>> }>(rules: T, suggestions: Suggestion[]): T; // trả bản sao, không sửa đầu vào
export function escapeRegex(s: string): string;
```
- Quy tắc `classifySuggestions` (spec §6.2): chỉ xét lỗi `sai` / `thieu` có `label` khác rỗng và `expected` khác null; gom theo `(label, expected, company)`; xét theo thứ tự:
  1. **mau-thuan**: có nhóm khác cùng `label` (bất kể company) nhưng key khác; hoặc có mục `rules.labels` mà `new RegExp(pattern).test(label)` và `key` khác.
  2. **luat-co-khong-bat**: có mục `rules.labels` khớp `label` và cùng key; hoặc key là `Insal_Contract_Value_*` và `findKeyByStrippedName(label, company) === key`.
  3. **phu-cap**: key là `Insal_Contract_Value_*`. `name = stripAllowanceNoise(label)` đã gộp khoảng trắng / trim; `value` = tên key trong `getTemplateKeys(company)` bỏ tiền tố `"Giá trị: "`; nếu `findKeyByName(value, company) !== key` hoặc `name` rỗng → xếp **rui-ro** với `reason`.
  4. **key-mot-cong-ty**: key không có trong `getTemplateKeys` của công ty còn lại.
  5. **rui-ro**: `label` chỉ có 1 từ; hoặc trong `finals` (bất kể company) có dòng mà `colonLabels` trả `{ label, hasKey: false }`.
  6. **ap-dung**: còn lại.
  - Sau đó: nhóm `ap-dung` / `phu-cap` có `count < (opts.min ?? 1)` → **rui-ro** (`reason` nêu số lần gặp).
- `applySuggestions`: chỉ dùng `ap-dung` và `phu-cap`.
  - `ap-dung`: mục `labels` đầu tiên cùng `key` → `pattern += "|^" + escapeRegex(label) + "$"`; không có → thêm `{ pattern: "^" + escapeRegex(label) + "$", key }` vào cuối.
  - `phu-cap`: `allowanceSynonyms[company][name] = value`.

- [ ] **Step 1: Viết test thất bại** — dựng `rules` tối giản trong test, ví dụ `{ labels: [{ pattern: "^ho va ten$", key: "Emp_Name" }, { pattern: "^noi sinh$", key: "Emp_Birthplace" }], allowanceSynonyms: { acacy: {}, spiral: {} }, mergeFields: {}, mergeFieldPrefixesToStrip: [], contextRules: { probationLineKeywords: [], originalContractPatterns: [] } }` và lỗi tổng hợp. Mỗi loại ít nhất một ca:
  - `ap-dung`: `{ label: "ten nguoi lao dong", expected: "Emp_Name", company: "acacy" }`.
  - `mau-thuan`: nhãn `"chuc danh"` → `Emp_Position` ở mẫu 1 và key khác ở mẫu 2; nhãn khớp `^noi sinh$` nhưng expected `Emp_Address`.
  - `luat-co-khong-bat`: nhãn `"ho va ten"` → `Emp_Name`.
  - `phu-cap`: nhãn `"phu cap dien thoai"` → `Insal_Contract_Value_2`, company `acacy` → `synonym.name === "dien thoai"`, `findKeyByName(synonym.value, "acacy") === "Insal_Contract_Value_2"`. (Kiểm tra lại mã key phụ cấp điện thoại Acacy trong `keys/acacy.json` trước khi viết test.)
  - `key-mot-cong-ty`: một key chỉ có trong `keys/spiral.json`, không phải `Insal_Contract_Value_*` (tìm bằng cách so hai file JSON; nếu không có key nào như vậy thì dùng nhánh test với `getTemplateKeys` bị `vi.mock`).
  - `rui-ro`: nhãn 1 từ `"so"`; nhãn `"ma so thue"` mà `finals` có dòng `"Mã số thuế: ……"` không key; `opts.min = 2` với nhóm 1 lần gặp.
  - `escapeRegex("ong/ba (1).")` → `"ong/ba \\(1\\)\\."`; sau `applySuggestions`, `new RegExp(pattern).test("ong/ba (1).")` là true.
  - `applySuggestions` nối vào mục `Emp_Name` có sẵn (`"^ho va ten$|^ten nguoi lao dong$"`), thêm mục mới cho key chưa có, không sửa object đầu vào.
  - Áp `applySuggestions` lên nội dung thật của `key_rules.json` với một đề xuất `ap-dung` hợp lệ rồi `validateRules(result, codes)` không throw (`codes` dựng từ `getTemplateKeys`).

- [ ] **Step 2: FAIL** — `npx vitest run tests/eval/mine.test.ts`.
- [ ] **Step 3: Viết `mine.ts`** (export thêm `codesByCompany` từ `config.ts` nếu test cần, hoặc dựng lại trong test).
- [ ] **Step 4: PASS.**
- [ ] **Step 5: Commit** — `git commit -m "feat(eval): classify and apply rule suggestions"`.

---

### Task 8: CLI `npm run keys:mine`, tài liệu, kiểm tra cuối

**Files:**
- Create: `scripts/mine-rules.ts`, `src/lib/autoKey/eval/applyCheck.ts`
- Modify: `package.json` (`"keys:mine": "tsx scripts/mine-rules.ts"`), `src/lib/autoKey/config.ts` (`AUTOKEY_RULES_PATH`), `CLAUDE.md`, `README.md`
- Test: `tests/eval/mineCli.test.ts`, `tests/eval/applyCheck.test.ts`

**Interfaces:**
- Consumes: `loadCases`, `reportsDir` (Task 4); `scoreCase` (Task 3); `classifySuggestions`, `applySuggestions` (Task 7); `rulesConfig` (`@/lib/autoKey/config`); CLI eval `--json` (Task 6).
- Cờ: `--min <N>` (mặc định 1), `--apply`, `--rules <đường dẫn>` (mặc định `<cwd>/key_rules.json`; dùng cho test).
- Luồng:
  1. Nạp mẫu; chấm chỉ-luật trong process (như eval); gom `errors` kèm `caseName`, `company`; `finals` = HTML final đã qua `stripAutoKeyMarks`.
  2. `classifySuggestions(input, rulesConfig, { min })`; in theo nhóm, thứ tự: Áp dụng, Phụ cấp, Mâu thuẫn, Rủi ro, Luật có mà không bắt, Key một công ty. Mỗi dòng: `nhãn → key (company) ×count [mẫu…]` và một dòng ví dụ. Nhóm rỗng in `(không có)`. Ghi cùng nội dung (markdown) ra `reportsDir()/mine-<YYYYMMDD-HHmmss>.md`.
  3. Không có `--apply` → thoát 0.
  4. `--apply`: không có đề xuất áp dụng được → in `"Không có đề xuất để áp dụng."`, thoát 0. Ngược lại:
     - `original = readFileSync(rulesPath, "utf8")`; `before` = precision tổng ở bước 1.
     - Ghi `JSON.stringify(applySuggestions(JSON.parse(original), sel), null, 2) + "\n"`.
     - Chạy `npx tsx scripts/eval-autokey.ts --json` (process con, cùng env). Exit ≠ 0 hoặc không parse được → ghi lại `original`, in stderr của process con, thoát 1.
     - `after.precision < before - 0.001` → với từng đề xuất `s` trong `sel`: ghi rules áp dụng `sel` trừ `s`, chạy lại `--json`; đề xuất nào khi bỏ đi làm precision ≥ `before - 0.001` thì in là "đề xuất làm giảm precision". Cuối cùng ghi lại `original`, thoát 0.
     - Ngược lại giữ file, in precision / recall trước → sau và `"Xem thay đổi bằng git diff key_rules.json"`.
  - Khi `--rules` khác mặc định, process con nhận đường dẫn qua biến môi trường `AUTOKEY_RULES_PATH`; `config.ts` đọc file này nếu biến được đặt (bằng `fs.readFileSync` + `JSON.parse`), ngược lại import JSON như cũ. Ghi rõ trong comment rằng biến chỉ dùng cho script / test.

- [ ] **Step 1: Viết test thất bại** — `tests/eval/mineCli.test.ts` (timeout 120s), env `EVAL_CASES_DIR`, `EVAL_REPORTS_DIR` tạm, `AUTOKEY_AI_ENABLED=false`, bản sao `key_rules.json` trong thư mục tạm truyền qua `--rules` và `AUTOKEY_RULES_PATH`:
  - Mẫu tổng hợp acacy: raw `<div class="awdiv"><span>Tên người lao động: ……</span></div>`, final cùng dòng với `{{Emp_Name}}`.
  - Không cờ → exit 0, stdout chứa `"ten nguoi lao dong"` trong nhóm Áp dụng, có file `mine-*.md`, file rules không đổi.
  - `--apply` → exit 0, file rules có `^ten nguoi lao dong$` trong mục `Emp_Name`; chạy `eval --json` với `AUTOKEY_RULES_PATH` đó cho `counts.thieu === 0`.
  - Khôi phục file (`tests/eval/applyCheck.test.ts`), test hàm `applyWithCheck` với `runEval` giả và file rules tạm:
    - `runEval` trả `{ ok: false }` → kết quả `"restored-invalid"`, file giống hệt `original` từng byte;
    - trả `{ ok: true, precision: before - 0.01 }` → `"restored-drop"`, file giống hệt `original`;
    - trả `{ ok: true, precision: before }` → `"kept"`, file là nội dung mới.
- [ ] **Step 2: FAIL.**
- [ ] **Step 3: Viết `src/lib/autoKey/eval/applyCheck.ts`** với `applyWithCheck(rulesPath: string, nextJson: string, runEval: () => { ok: boolean; precision?: number | null }, before: number | null): "kept" | "restored-invalid" | "restored-drop"` (ghi `nextJson`, gọi `runEval`, khôi phục khi lỗi hoặc precision giảm hơn 0.001; `before` / precision `null` coi như 0). Viết `scripts/mine-rules.ts` dùng nó (phần thử bỏ từng đề xuất chạy sau khi nhận `"restored-drop"`), hỗ trợ `AUTOKEY_RULES_PATH` trong `config.ts`, npm script.
- [ ] **Step 4: PASS** — `npx vitest run tests/eval`.
- [ ] **Step 5: Tài liệu** — `CLAUDE.md`: thêm lệnh `npm run eval`, `npm run keys:mine` vào khối lệnh; mô tả ngắn thư mục `src/lib/autoKey/eval/`, `eval/` (git-ignore), route `eval-case`, nút lưu mẫu; dòng spec / plan mới trong bảng Key Documents. `README.md`: mục "Chấm điểm auto-key" (lưu mẫu → `npm run eval` → `npm run keys:mine [--apply]`), nhắc `eval/` không commit.
- [ ] **Step 6: Kiểm tra cuối** — `npm test` PASS; `npx tsc --noEmit` sạch; `npm run lint` không có warning mới; `rm -rf .next && npm run build` thành công.
- [ ] **Step 7: Commit** — `git commit -m "feat(eval): keys:mine CLI with --apply safety, docs"`.
