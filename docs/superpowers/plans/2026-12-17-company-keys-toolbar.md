# Bộ key theo công ty và chỉnh toolbar editor — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mỗi công ty (Acacy, Spiral) có bộ key riêng, sinh ra từ Excel. Người dùng bắt buộc chọn công ty trước khi convert. Toolbar editor có thêm cỡ chữ (pt), nút giữ chuột để lặp, gộp span tự set width; bỏ nhóm Dấu ngoặc và Chiều cao.

**Architecture:**
- Script `scripts/build-keys.mjs` sinh `keys/<company>.json`.
- `src/lib/keyTemplate.ts` cung cấp `getTemplateKeys(company)`.
- `company` đi theo một chiều: page → API → `processHtml` → `autoKey` → các lớp luật, AI, config.
- Phần UI tách logic thuần ra `editorDom.ts` và `holdRepeat.ts` để test được.

**Tech Stack:** Next.js 15.4, React 19, TypeScript strict, Vitest (+jsdom), `xlsx`, `node-html-parser`.

**Spec:** `docs/superpowers/specs/2026-12-17-company-keys-toolbar-design.md`

## Global Constraints

- Mã công ty: `"acacy" | "spiral"`. Nhãn hiển thị: `"Acacy"`, `"Spiral"`.
- Bộ key gồm toàn bộ key trong Excel của công ty, đã bỏ dòng trùng theo mã, **trừ `Insal_Contract_Name_*`**. Số key: Acacy **145**, Spiral **129**.
- Script sinh key exit 1 và không ghi file khi một mã có hai mô tả khác nhau trong cùng file.
- Chọn công ty là bắt buộc, không có giá trị mặc định. Thông báo UI: `"Vui lòng chọn công ty trước khi chuyển đổi"`.
- API thiếu hoặc sai `company`: trả status 400, body `{ error: "Vui lòng chọn công ty (acacy | spiral)" }`. `formatOnly` không cần `company`.
- Cỡ chữ: giới hạn [4, 72] pt, bước 0.5, ô số khởi tạo `13`. Thông báo lỗi: `"Vui lòng nhập cỡ chữ hợp lệ (4–72pt)"`.
- Giữ chuột để lặp: `delay` 400ms, `interval` 80ms.
- Width khi gộp span: `Math.ceil(pxToPt(px)) + 2`; chỉ ghi khi div chưa có width hoặc width hiện tại nhỏ hơn giá trị này.
- `autoKey` lỗi thì vẫn quay về HTML của `modifyHtml`, giữ nguyên như hiện tại.
- Text hiển thị cho người dùng viết bằng tiếng Việt. Comment trong code ưu tiên tiếng Việt.
- Client chỉ được import `keyTemplate.ts`, `autoKey/types`, `strip`, `normalize`. Không import `autoKey/config` ở client.
- Không đọc `.env*`. Không commit `uploads/`.

## Review Focus

1. **Golden Acacy phải giữ nguyên.** Đổi từ `key_template.json` sang `keys/acacy.json` làm danh sách key mà AI và `findKeyByName` dùng to hơn (110 → 145). Golden test với `company: "acacy"` phải giữ đủ 19/19, không thêm kết quả sai. (Task 2, Task 3)
2. **Tên phụ cấp mơ hồ thì không đoán.** Ở Spiral, các tên như "Phụ cấp xăng xe" và "Phụ cấp xăng xe, điện thoại" sau khi bỏ từ thừa có thể khớp nhiều hơn một key. Gặp trường hợp này phải trả `null` (unknown), không được gắn bừa. (Task 2)
3. **Đổi công ty sau khi đã convert.** Editor phải dùng đúng `company` của lần convert đó (lưu trong `htmlData`), không dùng giá trị dropdown hiện tại. (Task 4)
4. **Nhả chuột ngoài nút.** Nhả chuột bên ngoài nút hoặc cửa sổ mất focus thì timer phải dừng, không được chạy mãi. (Task 5)
5. **Gộp span trên dòng đã có width lớn.** Không được thu nhỏ width đã có. Đo bằng `nowrap` xong phải trả lại `white-space` cũ. (Task 7)

---

## File Structure

| File | Trách nhiệm |
| --- | --- |
| `scripts/build-keys.mjs` | Đọc Excel và sinh JSON; export hàm thuần `buildKeys(rows)` |
| `keys/acacy.json`, `keys/spiral.json` | Bộ key của từng công ty (được commit) |
| `src/lib/keyTemplate.ts` | `COMPANIES`, `Company`, `COMPANY_LABELS`, `isCompany`, `getTemplateKeys` |
| `src/lib/autoKey/config.ts` | Tra key và luật theo công ty |
| `src/lib/autoKey/rules.ts` | Các lớp luật nhận `company` |
| `src/lib/autoKey/{index,aiSuggest,pipeline}.ts` | Truyền `company` xuống |
| `src/app/api/{convert,format-html}/route.ts` | Kiểm tra `company`, trả 400 khi sai |
| `src/components/CompanySelect.tsx` | Dropdown chọn công ty |
| `src/lib/holdRepeat.ts`, `src/components/HoldButton.tsx` | Giữ chuột để lặp |
| `src/lib/editorDom.ts` | Thêm `getFontSizeTargets`, `readFontSizePt`, `clampFontSizePt`, `fitWidthPt` |

---

### Task 1: Dữ liệu key theo công ty

**Files:**
- Create: `scripts/build-keys.mjs`, `keys/acacy.json`, `keys/spiral.json`, `tests/buildKeys.test.ts`, `tests/keyTemplate.test.ts`
- Modify: `package.json` (thêm `"keys:build": "node scripts/build-keys.mjs"`), `src/lib/keyTemplate.ts`
- Commit kèm: `Key_Acacy.xlsx`, `Key_Spiral.xlsx` (hiện đang untracked)

**Interfaces:**
- Produces:
  - `buildKeys(rows: unknown[][]): { code: string; name: string }[]`, export từ `scripts/build-keys.mjs`.
    - `rows` là mảng dòng, gồm cả dòng tiêu đề.
    - Throw `Error` có chứa mã bị xung đột khi gặp xung đột.
    - Chỉ ghi file khi chạy trực tiếp: kiểm tra `import.meta.url === pathToFileURL(process.argv[1]).href`.
  - Trong `src/lib/keyTemplate.ts`:
    - `COMPANIES = ["acacy", "spiral"] as const`;
    - `type Company`;
    - `COMPANY_LABELS: Record<Company, string>`;
    - `isCompany(v: unknown): v is Company`;
    - `getTemplateKeys(company: Company): TemplateKey[]`.
  - **Tạm giữ** `export const templateKeys` (đọc từ `key_template.json`) cho đến Task 4, để code cũ vẫn chạy.

- [ ] **Step 1: Viết test lỗi trước**

`tests/buildKeys.test.ts`:
```ts
import { buildKeys } from "../scripts/build-keys.mjs";
const H = ["Khóa", "Mô tả"];
it("bỏ dòng trùng, trim, bỏ Insal_Contract_Name_*", () => {
  expect(buildKeys([H, [" Emp_Name ", "Tên"], ["Emp_Name", "Tên"], ["Insal_Contract_Name_1", "Tên: A"], ["", ""], ["Insal_Contract_Value_1", "Giá trị: A"]]))
    .toEqual([{ code: "Emp_Name", name: "Tên" }, { code: "Insal_Contract_Value_1", name: "Giá trị: A" }]);
});
it("throw khi một mã có hai mô tả", () => {
  expect(() => buildKeys([H, ["Emp_Name", "A"], ["Emp_Name", "B"]])).toThrow(/Emp_Name/);
});
```
Nếu TypeScript báo lỗi import `.mjs`, thêm `scripts/build-keys.d.mts` để khai báo kiểu.

`tests/keyTemplate.test.ts`:
- `getTemplateKeys("acacy").length === 145`, `getTemplateKeys("spiral").length === 129`.
- Không bộ nào có mã trùng hoặc mã bắt đầu bằng `Insal_Contract_Name_`.
- Tên của `Insal_Contract_Value_2`: `"Giá trị: Phone Allowance"` ở Acacy, `"Giá trị: 1 Months"` ở Spiral.
- `isCompany("acacy")`, `isCompany("spiral")` trả `true`; `isCompany("Acacy")`, `isCompany(undefined)` trả `false`.

- [ ] **Step 2: Chạy test, xác nhận đang fail**

Lệnh: `npx vitest run tests/buildKeys.test.ts tests/keyTemplate.test.ts`. Kết quả mong đợi: FAIL (chưa có module).

- [ ] **Step 3: Viết script và `keyTemplate.ts`, rồi chạy `npm run keys:build`**

Script đọc sheet đầu tiên của mỗi file bằng `XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" })`, rồi ghi `JSON.stringify(keys, null, 2) + "\n"`. Nếu một công ty throw thì không ghi file nào cả (ghi sau khi cả hai công ty đều build xong).

- [ ] **Step 4: Chạy test, xác nhận pass**

Lệnh: `npx vitest run tests/buildKeys.test.ts tests/keyTemplate.test.ts`. Kết quả mong đợi: PASS. Sau đó chạy `npm test`: toàn bộ test cũ vẫn pass.

- [ ] **Step 5: Commit**

```bash
git add scripts keys package.json src/lib/keyTemplate.ts tests/buildKeys.test.ts tests/keyTemplate.test.ts Key_Acacy.xlsx Key_Spiral.xlsx
git commit -m "feat(keys): per-company key sets generated from Excel"
```

---

### Task 2: Config và luật theo công ty

**Files:**
- Modify: `key_rules.json`, `src/lib/autoKey/types.ts`, `src/lib/autoKey/config.ts`, `src/lib/autoKey/rules.ts`, `src/lib/autoKey/appendix.ts` (nếu cần đổi chữ ký)
- Test: `tests/autoKey/config.test.ts`, `tests/autoKey/rules.*.test.ts`, `tests/autoKey/rules.allowance.test.ts` (mới)

**Interfaces:**
- Consumes: `Company`, `getTemplateKeys` (Task 1).
- Produces:
  - `RulesConfig.allowanceSynonyms: Record<Company, Record<string, string>>`.
  - `validateRules(rules: unknown, codesByCompany: Record<Company, Set<string>>): RulesConfig`
    - Key trong `mergeFields` và `labels` phải có ở **mọi** công ty.
    - Mỗi giá trị trong `allowanceSynonyms[c]` phải được `findKeyByName(v, c)` tìm ra đúng một key.
  - `isValidKey(key: string, company: Company): boolean`
  - `isTemplateKey(key: string, company: Company): boolean`
  - `templateKeyList(company: Company): { code: string; name: string }[]`
  - `findKeyByName(name: string, company: Company): string | null`
    - Đổi tên từ `findKeyByEnglishName`.
    - Index các key có tên bắt đầu bằng `Giá trị:`, cache theo công ty.
    - Giữ nguyên ba mức so khớp exact / loose / base.
  - `findKeyByStrippedName(label: string, company: Company): string | null`
    - Bỏ từ thừa `\b(tien|phu cap|ho tro)\b` ở cả nhãn lẫn tên key (sau khi bỏ `Giá trị:` và chuẩn hoá).
    - Trả key khi khớp đúng 1; khớp 0 hoặc nhiều hơn 1 thì trả `null`.
  - `runRules(lines: Line[], company: Company, config: RulesConfig = rulesConfig): Replacement[]`
    - `company` được đưa vào context của các lớp luật.
    - Lớp merge field và lớp phụ cấp dùng `findKeyByName(…, company)`.
    - `resolveAllowance`: tra synonyms trước, không có thì dùng `findKeyByStrippedName`.

- [ ] **Step 1: Viết test lỗi trước**

`tests/autoKey/rules.allowance.test.ts`:
- Helper `L(text)` tạo một dòng `awdiv` có một span.
- Spiral: `runRules(lines("Phụ cấp cơm: …… đồng/tháng"), "spiral")` cho key `"Insal_Contract_Value_01"`.
- Acacy: `runRules(lines("Tiền điện thoại: …… đồng/tháng"), "acacy")` cho key `"Insal_Contract_Value_2"`.
- Spiral: `"Phụ cấp chuyên cần: …… đồng/tháng"` (không có trong synonyms) cho key `"Insal_Contract_Value_15"`, nhờ `findKeyByStrippedName`.
- Spiral: `"Phụ cấp abc: …… đồng/tháng"` cho key `null`, source `"unknown"`.

`tests/autoKey/config.test.ts`:
- Thêm:
  - `isTemplateKey("Insal_Contract_Value_01", "spiral")` là `true`, với `"acacy"` là `false`;
  - `isValidKey("Insal_Contract_Value_01_New", "spiral")` là `true`;
  - `findKeyByName("Phone Allowance", "acacy") === "Insal_Contract_Value_2"`;
  - `findKeyByName("Phone Allowance", "spiral") === null`;
  - `validateRules` throw khi `labels` chứa key chỉ có ở Acacy (ví dụ `"Insal_Contract_Value_1"`, dựng codes giả cho hai công ty);
  - `findKeyByStrippedName` trả `null` khi tên mơ hồ (dựng bộ key giả có hai key cùng tên sau khi bỏ từ thừa; cho phép inject bộ key qua tham số tuỳ chọn nếu cần).
- Sửa các assert cũ để truyền `"acacy"`.
- Assert `templateKeyList("acacy").length === 145`.

Sửa các test `rules.*.test.ts` hiện có: gọi `runRules(lines, "acacy")`.

- [ ] **Step 2: Chạy test, xác nhận đang fail**

Lệnh: `npx vitest run tests/autoKey/rules.allowance.test.ts tests/autoKey/config.test.ts`. Kết quả mong đợi: FAIL.

- [ ] **Step 3: Viết code**

- Sửa `key_rules.json`:
  - Chuyển `allowanceSynonyms` cũ vào `"acacy"`.
  - Thêm `"spiral"`:

    ```json
    { "com": "Phụ cấp cơm", "an giua ca": "Phụ cấp cơm", "dien thoai": "Phụ cấp điện thoại",
      "xang xe": "Phụ cấp xăng xe", "di lai": "Phụ cấp đi lại", "nha o": "Phụ cấp nhà ở",
      "gui xe": "Phụ cấp gửi xe", "trach nhiem": "Phụ cấp trách nhiệm" }
    ```

- `appendix.ts`: chỉ dùng `isNewSuffixBase` và `contextRules`, không cần `company`. Giữ nguyên nếu không bị ảnh hưởng.

- [ ] **Step 4: Chạy test, xác nhận pass**

Lệnh: `npx vitest run tests/autoKey`. Kết quả mong đợi: các test rules, config, allowance PASS. Test `autoKey.*`, `pipeline` và `appendix` có thể fail vì `autoKey` chưa truyền `company`; Task 3 sẽ sửa. Chạy thêm `npx tsc --noEmit` để chỉ còn lỗi kiểu ở `index.ts` và `aiSuggest.ts`.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(autoKey): company-aware key lookup and allowance rules"
```

---

### Task 3: `autoKey`, AI, pipeline và API nhận `company`

**Files:**
- Modify:
  - `src/lib/autoKey/index.ts`, `aiSuggest.ts`, `pipeline.ts`;
  - `src/app/api/convert/route.ts`, `src/app/api/format-html/route.ts`;
  - `tests/helpers/pipeline.ts`, `tests/autoKey/*.test.ts` đang gọi `autoKey`, `runPipeline` hoặc `isValidKey`.
- Create: `tests/api.company.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces:
  - `AutoKeyOptions = { company: Company; isAppendix?: boolean; ai?: boolean; aiOptions?: … }` (`company` bắt buộc).
  - `aiSuggest(blanks: Blank[], company: Company, opts?)`
    - Prompt dùng `templateKeyList(company)`.
    - Kết quả lọc bằng `isTemplateKey(key, company)`.
  - `processHtml(raw: string, opts: { isAppendix: boolean; company: Company })`.
  - Hai route:
    - Đọc `company` từ body.
    - `!isCompany(company)` thì trả `NextResponse.json({ error: "Vui lòng chọn công ty (acacy | spiral)" }, { status: 400 })`.
    - Ở `convert`, phải kiểm tra trước khi gọi GroupDocs.
    - Ở `format-html`, kiểm tra sau nhánh `formatOnly`.
  - `tests/helpers/pipeline.ts`: `runPipeline(raw, opts: AutoKeyOptions)`; helper nào dùng `isValidKey` thì truyền `"acacy"`.

- [ ] **Step 1: Viết test lỗi trước**

`tests/api.company.test.ts`:
- `POST` của `format-html` với body `{ htmlContent: "<div></div>" }`: status 400, `error` đúng chuỗi trong Global Constraints.
- Với `{ htmlContent: "<p>x</p>", formatOnly: true }`: status 200.
- Với `company: "abc"`: 400.
- `POST` của `convert` với `{ filename: "x.docx" }`: 400 (không gọi mạng).

Tạo request bằng `new Request("http://x", { method: "POST", body: JSON.stringify(b) })`, ép kiểu nếu route khai báo `NextRequest`.

Trong `autoKey.ai.test.ts`, thêm test:
- AI trả `Insal_Contract_Value_01` khi `company: "acacy"`: kết quả bị loại (thành `unknown`).
- Cùng kết quả đó khi `company: "spiral"`: được nhận.

Cập nhật mọi lời gọi `autoKey` / `runPipeline` trong test hiện có để truyền `company: "acacy"`.

- [ ] **Step 2: Chạy test, xác nhận đang fail**

Lệnh: `npx vitest run tests/api.company.test.ts tests/autoKey/autoKey.ai.test.ts`. Kết quả mong đợi: FAIL.

- [ ] **Step 3: Viết code**

- [ ] **Step 4: Chạy test, xác nhận pass**

Lệnh: `npm test`. Kết quả mong đợi: tất cả PASS, golden Acacy vẫn 19/19 và `wrong` rỗng. Chạy thêm `npx tsc --noEmit`: lỗi chỉ được phép còn ở client (Task 4).

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(api): require company for autoKey pipeline"
```

---

### Task 4: UI chọn công ty, checkbox Phụ lục, menu key theo công ty

**Files:**
- Create: `src/components/CompanySelect.tsx`
- Modify:
  - `src/app/page.tsx`;
  - `src/components/ConversionHandler.tsx`, `HTMLEditor.tsx`, `KeyContextMenu.tsx`;
  - `src/lib/keyTemplate.ts` (bỏ `templateKeys`).
- Delete: `key_template.json`; `Key_Template.xlsx` (đã bị xoá trong working tree, chỉ cần `git rm`)

**Interfaces:**
- Consumes: `COMPANIES`, `COMPANY_LABELS`, `Company`, `getTemplateKeys`, API ở Task 3.
- Produces:
  - `CompanySelect({ value: Company | null; onChange(v: Company | null): void; id?: string })`
    - Dùng `<select>` gốc, có `<label>` "Công ty:".
    - Option rỗng `-- Chọn công ty --`.
  - Prop mới `ConversionHandler.company: Company | null`.
    - Khi `null`: nút disabled và có dòng nhắc theo Global Constraints.
    - Body request gửi kèm `company`.
  - `htmlData` (state ở `page.tsx` và prop của `HTMLEditor`) có thêm `company?: Company | null`.
  - `KeyContextMenu` nhận thêm `company: Company | null` và `onCompanyChange(c: Company): void`.
    - Khi `company` là `null`: ở đầu menu hiện `CompanySelect` và không liệt kê key.
    - `HTMLEditor` giữ state `menuCompany` khởi tạo từ `htmlData.company`.

- [ ] **Step 1: Sửa `page.tsx` theo spec §5.1**

- State `company: Company | null = null`.
- Bước 1 chỉ còn `FileUpload`.
- Khi đã có `uploadedFile`, Bước 2 hiển thị theo thứ tự: `CompanySelect` → checkbox Phụ lục → `ConversionHandler`.
- Luồng nhập HTML: hiện cả hai ô trên nút xử lý; nút `disabled` khi `!company || isFormattingHtml`; body gửi kèm `company`.
- `handleReset` đặt `company` về `null`.
- `handleConversionSuccess` và luồng nhập HTML lưu `company` vào `htmlData`.

- [ ] **Step 2: Sửa `ConversionHandler`, `HTMLEditor`, `KeyContextMenu` theo Interfaces; bỏ `templateKeys` và xoá các file cũ**

```bash
git rm key_template.json Key_Template.xlsx
```

- [ ] **Step 3: Kiểm tra**

- Chạy `npx tsc --noEmit`, `npm run lint`, `npm test`: tất cả sạch.
- Kiểm tra tay bằng `npm run dev`:
  - upload file xong mới thấy ô công ty và checkbox Phụ lục;
  - nút Convert bị khoá khi chưa chọn công ty.

- [ ] **Step 4: Commit**

```bash
git add -A src key_template.json Key_Template.xlsx
git commit -m "feat(ui): company selection before convert, appendix checkbox after upload"
```

---

### Task 5: Giữ chuột để lặp

**Files:**
- Create: `src/lib/holdRepeat.ts`, `src/components/HoldButton.tsx`, `tests/holdRepeat.test.ts`
- Modify: `src/components/HTMLEditor.tsx` (4 nút vị trí, 2 nút −/+ độ rộng)

**Interfaces:**
- Produces:
  - `createHoldRepeat(action: () => void | false, opts?: { delay?: number; interval?: number }): { start(): void; stop(): void }`
  - `HoldButton(props: Omit<ButtonProps, "onClick" | "onPointerDown"> & { action: () => void | false })`
    - `onPointerDown`: gọi `preventDefault()` (thay cho `keepSelection`) rồi `start()`.
    - `stop()` khi có `onPointerUp` / `onPointerLeave` / `onPointerCancel`, khi unmount, và khi `window` blur.
    - `onClick` chỉ gọi `action()` khi `e.detail === 0`.
    - `action` được giữ trong ref.

- [ ] **Step 1: Viết test lỗi trước**

`tests/holdRepeat.test.ts` dùng `vi.useFakeTimers()`:
- Ngay sau `start()`: action được gọi 1 lần.
- `advanceTimersByTime(399)`: vẫn 1 lần. Tới mốc 400: 2 lần. Tới mốc 560: 4 lần.
- `stop()` rồi `advance(1000)`: số lần gọi không đổi.
- `start(); start();` rồi `advance(400)`: tổng 3 lần (2 lần gọi ngay khi start, cộng 1 lần ở mốc 400). Không có timer chồng.
- Gọi `stop()` hai lần không lỗi.
- Action trả `false` ở lần gọi đầu: `advance(1000)` vẫn chỉ 1 lần.

- [ ] **Step 2: Chạy test, xác nhận đang fail**

Lệnh: `npx vitest run tests/holdRepeat.test.ts`. Kết quả mong đợi: FAIL.

- [ ] **Step 3: Viết code và thay các nút trong `HTMLEditor`**

- Thay 4 nút di chuyển và 2 nút −/+ độ rộng bằng `HoldButton action={…}`.
- Mỗi lần giữ chuột chỉ được hiện `alert` tối đa một lần. Cách làm:
  - `action` có kiểu `() => void | false`. Khi `action` trả `false`, `createHoldRepeat` tự `stop()`.
  - Trong `HTMLEditor`, nhánh nào hiện `alert` (ví dụ chưa có vùng chọn) thì `return false`.

- [ ] **Step 4: Chạy test, xác nhận pass**

Lệnh: `npx vitest run tests/holdRepeat.test.ts`, sau đó `npm test`, `npm run lint`. Kết quả mong đợi: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(editor): press-and-hold repeat for move and width buttons"
```

---

### Task 6: Toolbar — bỏ Dấu ngoặc và Chiều cao, thêm Cỡ chữ (pt)

**Files:**
- Modify: `src/lib/editorDom.ts`, `src/components/HTMLEditor.tsx`
- Test: `tests/editorDom.test.ts`

**Interfaces:**
- Consumes: `HoldButton` (Task 5).
- Produces (trong `editorDom.ts`):
  - `clampFontSizePt(n: number): number | null`
    - `NaN` trả `null`.
    - Giới hạn trong [4, 72] và làm tròn đến 0.5.
  - `readFontSizePt(el: HTMLElement): number`
    - `style.fontSize` có đuôi `pt` thì dùng giá trị đó.
    - Còn lại thì lấy `parseFloat(getComputedStyle(el).fontSize)` (px), đổi bằng `pxToPt`, làm tròn đến 0.5.
  - `getFontSizeTargets(range: Range, root: HTMLElement): HTMLElement[]`
    - Range không collapse: trả mọi `span` trong `root` có `range.intersectsNode(span)` và có text khác rỗng.
    - Range collapse: trả span gần nhất chứa con trỏ.
    - Không có span nào: trả `[findTargetElement(...)]` nếu tìm được, không thì `[]`.

- [ ] **Step 1: Viết test lỗi trước**

Thêm vào `tests/editorDom.test.ts` (môi trường jsdom):
- `clampFontSizePt(3) === 4`, `clampFontSizePt(80) === 72`, `clampFontSizePt(12.3) === 12.5`, `clampFontSizePt(NaN) === null`.
- `readFontSizePt` với `style.fontSize = "11pt"` trả `11`; với `"16px"` trả `12`.
- `getFontSizeTargets`:
  - range collapse trong span thứ hai: trả `[span2]`;
  - range trải từ span1 đến span3: trả đủ 3 span;
  - span rỗng bị bỏ qua.

- [ ] **Step 2: Chạy test, xác nhận đang fail**

Lệnh: `npx vitest run tests/editorDom.test.ts`. Kết quả mong đợi: FAIL.

- [ ] **Step 3: Viết helper, sửa `HTMLEditor`**

- Xoá:
  - `handleAddBrackets` và nút "Dấu ngoặc";
  - `customHeight`, `handleCustomHeight`, nhóm UI "Chiều cao";
  - nhánh height của `handleDimensionAdjust` (nếu hàm này không còn ai gọi thì xoá luôn);
  - các icon import không còn dùng.
- Thêm nhóm "Cỡ chữ:" sau nhóm "Định dạng":
  - state `fontSize = "13"`;
  - `Input type="number" step="0.5" min="4" max="72"`;
  - nút "Áp dụng" (`onMouseDown={keepSelection}`);
  - hai `HoldButton` −/+ (bước 0.5, cập nhật ô số theo phần tử đích đầu tiên).
- Sau thao tác, chọn lại range cũ bằng `applyRange`.

- [ ] **Step 4: Chạy test, xác nhận pass**

Lệnh: `npm test`, `npm run lint`, `npx tsc --noEmit`. Kết quả mong đợi: PASS và không có lỗi.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(editor): font-size (pt) control; remove brackets and height tools"
```

---

### Task 7: Gộp span tự set width cho div

**Files:**
- Modify: `src/lib/editorDom.ts`, `src/components/HTMLEditor.tsx` (`handleMergeSpans`)
- Test: `tests/editorDom.test.ts`

**Interfaces:**
- Produces: `fitWidthPt(measuredPx: number, currentWidth: string): number | null`
  - `need = Math.ceil(pxToPt(measuredPx)) + 2`.
  - `currentWidth` rỗng hoặc không parse được: trả `need`.
  - `currentWidth` có đuôi `pt` và nhỏ hơn `need`: trả `need`.
  - `currentWidth` có đuôi `px`: đổi sang pt rồi so như trên.
  - Các trường hợp còn lại: trả `null`.

- [ ] **Step 1: Viết test lỗi trước**

- `fitWidthPt(400, "") === 302`
- `fitWidthPt(400, "200pt") === 302`
- `fitWidthPt(400, "350pt") === null`
- `fitWidthPt(400, "300px") === 302` (300px = 225pt, nhỏ hơn 302)
- `fitWidthPt(400, "500px") === null` (500px = 375pt)
- `fitWidthPt(400, "auto") === 302`

- [ ] **Step 2: Chạy test, xác nhận đang fail**

Lệnh: `npx vitest run tests/editorDom.test.ts`. Kết quả mong đợi: FAIL.

- [ ] **Step 3: Viết code**

Trong `handleMergeSpans`, sau khi xoá các span thừa:
1. Lưu `prevWS = parentDiv.style.whiteSpace`, rồi đặt `parentDiv.style.whiteSpace = "nowrap"`.
2. Tạo range bằng `selectNodeContents(parentDiv)` và đo `getBoundingClientRect().width`.
3. Trả lại `parentDiv.style.whiteSpace = prevWS`.
4. Gọi `fitWidthPt`. Nếu kết quả khác `null` thì set `parentDiv.style.width` và `setCustomWidth`.

- [ ] **Step 4: Chạy test, xác nhận pass, rồi kiểm tra tay**

- Lệnh: `npm test`. Kết quả mong đợi: PASS.
- Kiểm tra tay bằng `npm run dev`: gộp span trên một dòng dài thì không bị rớt dòng, và div có `width` theo pt.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat(editor): auto width (pt) on parent div after merging spans"
```

---

### Task 8: Tài liệu

**Files:**
- Modify: `CLAUDE.md`, `README.md`

- [ ] **Step 1: Cập nhật tài liệu**

`CLAUDE.md`:
- Thay mọi chỗ nhắc `key_template.json` / `Key_Template.xlsx` bằng:
  - `keys/<company>.json` sinh từ `Key_Acacy.xlsx` / `Key_Spiral.xlsx` bằng `npm run keys:build`;
  - `getTemplateKeys(company)`.
- Ghi rằng các route bắt buộc có `company`.
- Thêm `CompanySelect`, `HoldButton`, `holdRepeat.ts` vào sơ đồ thư mục.
- Thêm spec và plan này vào bảng Key Documents.

`README.md`:
- Mô tả bước chọn công ty khi convert.
- Ghi cách cập nhật key: sửa file Excel rồi chạy `npm run keys:build`.

- [ ] **Step 2: Kiểm tra cuối**

Lệnh: `npm test`, `npm run lint`, `rm -rf .next && npm run build`. Kết quả mong đợi: tất cả xanh.

- [ ] **Step 3: Commit**

```bash
git commit -am "docs: company key sets and toolbar changes"
```
