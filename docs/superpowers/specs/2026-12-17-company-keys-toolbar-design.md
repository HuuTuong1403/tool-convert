# Bộ key theo công ty và chỉnh toolbar editor — Thiết kế

- Ngày: 2026-12-17
- Trạng thái: chờ duyệt
- Liên quan: `docs/superpowers/specs/2026-12-17-auto-key-design.md` (tự gắn key, đã triển khai)

## 1. Mục tiêu

Người dùng (nhân viên làm template hợp đồng) convert mẫu cho hai công ty là **Acacy** và **Spiral**. Hai công ty dùng chung tên key `Insal_Contract_Value_*` nhưng nghĩa khác nhau. Vì vậy công cụ phải biết mẫu đang convert thuộc công ty nào để gắn đúng key. Kèm theo đó là một số chỉnh sửa trên trang và toolbar editor.

Tiêu chí hoàn thành:

1. Trước khi convert (cả hai luồng: upload file và nhập HTML), người dùng **bắt buộc** chọn công ty.
   - Luật tự gắn key, AI và menu chuột phải chỉ dùng bộ key của công ty đã chọn.
2. Checkbox "Phụ lục" chỉ hiện sau khi upload file xong.
3. Toolbar:
   - có thêm chỉnh cỡ chữ theo pt;
   - bỏ nhóm "Dấu ngoặc" và nhóm "Chiều cao";
   - các nút −/+ lặp liên tục khi giữ chuột.
4. Gộp span xong thì div chứa nó tự có `width` (pt), đủ rộng để dòng không bị rớt xuống. Nếu nội dung dài hơn chỗ trống còn lại trên awpage thì width bằng chỗ trống đó và div có `white-space: pre-line` để chữ xuống dòng.

## 2. Hiện trạng dữ liệu key

| | Acacy (`Key_Acacy.xlsx`) | Spiral (`Key_Spiral.xlsx`) |
| --- | --- | --- |
| Số dòng | 438 | 190 |
| Key duy nhất | 206 | 174 |
| Mô tả xung đột trong cùng file | 0 | 0 |

- **Trùng trong cùng một file**: các dòng lặp lại y hệt nhau (cùng mã, cùng mô tả), chỉ cần bỏ dòng trùng.
- **Trùng giữa hai công ty**: 138 mã có ở cả hai file. Trong đó 50 mã (`Insal_Contract_Name_*` / `Insal_Contract_Value_*` với số 2, 5, 7–29) cùng tên nhưng **khác nghĩa**.
  - Ví dụ `Insal_Contract_Value_2`: Acacy là "Phone Allowance", Spiral là "1 Months".
- Spiral có thêm:
  - các key đánh số có số 0 đứng trước (`_01`…`_09`);
  - nhóm key về xe/thiết bị (`BienSo`, `SoKhung`, `SoMay`…).
- `key_template.json` hiện tại (110 key) là một phần của bộ Acacy.
- Các key `Emp_*` / `Insal_*` mà `key_rules.json` dùng đều có mặt trong cả hai bộ.

## 3. Quyết định đã chốt

| Vấn đề | Quyết định |
| --- | --- |
| Nội dung bộ key mỗi công ty | Toàn bộ key trong Excel của công ty đó, đã bỏ dòng trùng, **trừ `Insal_Contract_Name_*`** |
| Cách lưu | Mỗi công ty một file JSON, sinh ra từ Excel bằng script (hướng A) |
| Chọn công ty | Bắt buộc chọn, không có giá trị mặc định, khoá nút xử lý khi chưa chọn; áp dụng cho cả luồng nhập HTML |
| Width khi gộp span | Đo đúng độ rộng nội dung, làm tròn lên, cộng 2pt; chỉ ghi khi div chưa có width hoặc width hiện tại nhỏ hơn. Dài hơn chỗ trống trên awpage thì width = chỗ trống (làm tròn xuống) + `white-space: pre-line` |

Hai hướng bị loại:

- Gộp chung một file và gắn tiền tố công ty vào mã: không được, vì key xuất ra phải giữ đúng mã gốc.
- Đọc thẳng file xlsx lúc chạy: chậm, và client phải tải thư viện `xlsx` về trình duyệt.

## 4. Dữ liệu và bộ key

### 4.1 Script sinh key

- File `scripts/build-keys.mjs`, chạy bằng `npm run keys:build`.
- Các bước, làm cho từng công ty trong `[["acacy", "Key_Acacy.xlsx"], ["spiral", "Key_Spiral.xlsx"]]`:
  1. Đọc sheet đầu tiên, bỏ dòng tiêu đề (`Khóa`, `Mô tả`) và dòng có mã rỗng.
  2. Trim cả mã lẫn mô tả.
  3. Bỏ dòng trùng theo mã, giữ thứ tự xuất hiện đầu tiên.
  4. Bỏ các mã bắt đầu bằng `Insal_Contract_Name_`.
  5. Ghi `keys/<company>.json` dạng `[{ "code", "name" }]`, indent 2, kết thúc bằng newline.
- Script báo lỗi (exit code 1) và **không ghi file** khi một mã có hai mô tả khác nhau trong cùng file.
- Số key dự kiến sau khi bỏ `Insal_Contract_Name_*`: **Acacy 145**, **Spiral 129**. Test kiểm tra đúng hai con số này.
- File JSON được commit. Các file Excel nguồn `Key_Acacy.xlsx`, `Key_Spiral.xlsx` cũng commit ở gốc repo.

### 4.2 `src/lib/keyTemplate.ts`

```ts
export const COMPANIES = ["acacy", "spiral"] as const;
export type Company = (typeof COMPANIES)[number];
export const COMPANY_LABELS: Record<Company, string> = { acacy: "Acacy", spiral: "Spiral" };
export function isCompany(v: unknown): v is Company;
export function getTemplateKeys(company: Company): TemplateKey[];
```

- Bỏ export `templateKeys`.
- Xoá `key_template.json`. `Key_Template.xlsx` đã bị xoá trong working tree; commit việc xoá này.
- Client được import file này (menu chuột phải cần dùng).

### 4.3 `key_rules.json`

- `allowanceSynonyms` đổi thành object theo từng công ty: `{ "acacy": {...}, "spiral": {...} }`.
  - Bộ `acacy` giữ nguyên nội dung hiện tại (nhãn đã chuẩn hoá → tên tiếng Anh của key).
  - Bộ `spiral` map nhãn đã chuẩn hoá → phần tên sau `Giá trị:`, ví dụ:
    - `"com": "Phụ cấp cơm"`;
    - `"an giua ca": "Phụ cấp cơm"`;
    - `"dien thoai": "Phụ cấp điện thoại"`;
    - `"xang xe": "Phụ cấp xăng xe"`;
    - `"di lai": "Phụ cấp đi lại"`;
    - `"nha o": "Phụ cấp nhà ở"`;
    - `"gui xe": "Phụ cấp gửi xe"`;
    - `"trach nhiem": "Phụ cấp trách nhiệm"`.
- `mergeFields`, `labels` và `contextRules` dùng chung cho cả hai công ty.
  - `validateRules` kiểm tra mọi key trong đó có mặt ở **mọi** bộ key công ty.
  - Mỗi giá trị trong `allowanceSynonyms[company]` phải tìm ra đúng một key trong bộ của công ty đó.
  - Vi phạm thì throw lúc load, giống hành vi hiện tại.

### 4.4 `autoKey` theo công ty

- `src/lib/autoKey/config.ts`: các hàm sau nhận thêm `company`, và mỗi công ty có cache riêng:
  - `isValidKey(key, company)`;
  - `isTemplateKey(key, company)`;
  - `templateKeyList(company)`;
  - `findKeyByEnglishName` đổi tên thành `findKeyByName(name, company)`.
- Lớp phụ cấp (`resolveAllowance`):
  1. Tra `allowanceSynonyms[company]` trước.
  2. Nếu không thấy thì so trực tiếp tên nhãn đã bỏ từ thừa (`tien|phu cap|ho tro`) với tên key cũng đã bỏ các từ đó. Chỉ nhận khi khớp **đúng một** key.
  
  Bước 2 giúp mẫu Spiral (tên tiếng Việt) tự khớp mà không cần liệt kê hết từ đồng nghĩa. Với Acacy (tên tiếng Anh) bước này gần như không bao giờ khớp, nên không ảnh hưởng.
- `autoKey(html, { isAppendix, company, ai })`: `company` là tham số bắt buộc.
  - Context của các lớp luật mang theo `company`.
  - `aiSuggest` gửi danh sách `templateKeyList(company)` cho AI và lọc kết quả bằng `isTemplateKey(key, company)`.
- `processHtml(html, { isAppendix, company })` truyền `company` xuống. Quy tắc `_New` giữ nguyên.

### 4.5 API

- `POST /api/convert` và `POST /api/format-html` nhận thêm `company`.
  - Thiếu `company` hoặc `!isCompany(company)` thì trả 400 với `{ error: "Vui lòng chọn công ty (acacy | spiral)" }`.
- `format-html` với `{ formatOnly: true }` không cần `company`.
- Response giữ nguyên dạng hiện tại.

## 5. UI

### 5.1 Trang chính (`src/app/page.tsx`)

- State mới: `company: Company | null`, giá trị ban đầu là `null`.
- Component mới `CompanySelect` (`src/components/CompanySelect.tsx`):
  - dùng `<select>` gốc, style theo Tailwind giống `Input`;
  - option đầu tiên là `-- Chọn công ty --` (giá trị rỗng, chọn lại thì về `null`), tiếp theo là Acacy và Spiral.
- **Luồng Upload file:**
  - Ở Bước 1 chỉ còn `FileUpload`.
  - Khi đã có `uploadedFile`, Bước 2 hiển thị theo thứ tự: `CompanySelect` → checkbox Phụ lục → `ConversionHandler`.
- **Luồng Nhập HTML:** `CompanySelect` và checkbox Phụ lục nằm ngay trên nút xử lý.
- `ConversionHandler` nhận prop `company`:
  - Khi `company` là `null`: nút Convert bị `disabled` và có dòng nhắc "Vui lòng chọn công ty trước khi chuyển đổi".
  - Request gửi kèm `company`.
- Nút xử lý trong luồng nhập HTML: cũng `disabled` khi chưa chọn công ty, và request gửi kèm `company`.
- "Bắt đầu lại" đặt `company` về `null`.
- Upload file mới thì giữ nguyên `company`. `isAppendix` vẫn tự đoán theo tên file.
- `company` được lưu vào `htmlData` (cùng lúc với `autoKeyReport`) và truyền xuống `HTMLEditor`.

### 5.2 Menu chuột phải

- `KeyContextMenu` nhận prop `company` và lọc trên `getTemplateKeys(company)`.
- `HTMLEditor` lấy `company` từ `htmlData`.
- Trường hợp chưa có công ty (HTML mở trực tiếp trong editor qua nút tải file hoặc dán HTML của chính editor):
  - menu hiện ô chọn công ty ở đầu danh sách;
  - chưa chọn thì không liệt kê key.

### 5.3 Bỏ khỏi toolbar

- Nhóm "Dấu ngoặc": xoá `handleAddBrackets` và nút tương ứng. `modifyHtml` đã tự bọc `{{}}` khi convert.
- Nhóm "Chiều cao":
  - xoá state `customHeight`, hàm `handleCustomHeight`, nhánh `"height"` trong `handleDimensionAdjust` và các nút liên quan;
  - nếu `handleDimensionAdjust` chỉ còn dùng cho width thì gộp vào `handleWidthAdjust`.
- Xoá import icon không còn dùng.

### 5.4 Cỡ chữ (pt)

- Nhóm "Cỡ chữ:" đặt ngay sau nhóm "Định dạng", gồm:
  - ô `number` với `step=0.5`, `min=4`, `max=72`, giá trị khởi tạo 13;
  - nút "Áp dụng";
  - nút − và + (mỗi lần 0.5pt, dùng `HoldButton`).
- Hàm trong `editorDom.ts`:
  - `getFontSizeTargets(range, root): HTMLElement[]`
    - Vùng chọn không collapse: trả về các span (`span`, bỏ span rỗng) giao với vùng chọn.
    - Vùng chọn collapse: trả về span chứa con trỏ.
    - Không tìm được span nào thì dùng `findTargetElement`.
  - `readFontSizePt(el): number`
    - Đọc `el.style.fontSize` nếu là pt.
    - Nếu không thì đo bằng `getComputedStyle` (px) rồi đổi bằng `pxToPt`.
    - Làm tròn đến 0.5.
  - `clampFontSizePt(n): number`: giới hạn trong [4, 72] và làm tròn đến 0.5. Gặp `NaN` thì trả về `null`.
- "Áp dụng":
  - Ghi `style.fontSize = "<n>pt"` cho mọi phần tử đích.
  - Giá trị không hợp lệ thì `alert("Vui lòng nhập cỡ chữ hợp lệ (4–72pt)")`.
- −/+:
  - Với mỗi phần tử đích, lấy `readFontSizePt` ± 0.5 rồi clamp.
  - Cập nhật ô số theo giá trị của phần tử đích đầu tiên.
- Vùng chọn được giữ nguyên sau thao tác: dùng `keepSelection` và chọn lại range cũ.

### 5.5 Giữ chuột để lặp

- File `src/lib/holdRepeat.ts`:

  ```ts
  export function createHoldRepeat(
    action: () => void,
    opts?: { delay?: number; interval?: number } // mặc định 400, 80
  ): { start(): void; stop(): void };
  ```

  - `start()`:
    - gọi `action()` ngay một lần;
    - sau `delay` ms thì gọi lặp lại mỗi `interval` ms.
    - Gọi `start()` khi đang chạy thì reset (không tạo thêm timer chồng).
  - `stop()` xoá mọi timer, gọi nhiều lần cũng an toàn.
- Component `src/components/HoldButton.tsx`:
  - Bọc `Button` của shadcn.
  - `onPointerDown`: gọi `keepSelection(e)` rồi `start()`.
  - `stop()` được gọi khi có `onPointerUp` / `onPointerLeave` / `onPointerCancel`, khi unmount, và khi `window` blur.
  - `onClick` chỉ gọi `action()` khi `e.detail === 0` (bấm bằng bàn phím), để không chạy hai lần.
  - `action` được giữ trong ref, nên luôn dùng handler mới nhất mà không phải tạo lại timer.
- Áp dụng cho:
  - 4 nút di chuyển vị trí;
  - 2 nút −/+ độ rộng;
  - 2 nút −/+ cỡ chữ.

### 5.6 Gộp span tự set width cho div

- Sau khi gộp xong (`handleMergeSpans`) và trước khi đặt lại con trỏ:
  1. Tạo `Range` bao toàn bộ nội dung `parentDiv`, lấy `getBoundingClientRect().width` (px).
  2. Tính `maxPt` = chỗ trống còn lại trên `.awpage` chứa div (mép phải trang − mép trái thẻ span bắt đầu gộp, đổi sang pt); không có awpage thì `Infinity`.
  3. Gọi `const plan = mergeWidthPlan(px, parentDiv.style.width, maxPt)`.
  4. Nếu `plan.width !== null` thì ghi `parentDiv.style.width = \`${plan.width}pt\`` và `setCustomWidth(String(plan.width))`; nếu `plan.wrap` thì ghi `parentDiv.style.whiteSpace = "pre-line"`.
- Hàm `mergeWidthPlan(measuredPx, currentWidth, maxPt): { width: number | null; wrap: boolean }` trong `editorDom.ts`:
  - `need = Math.ceil(pxToPt(measuredPx)) + 2`;
  - `need > maxPt` thì trả `{ width: Math.floor(maxPt), wrap: true }`;
  - còn lại trả `{ width: fitWidthPt(measuredPx, currentWidth), wrap: false }`.
- Hàm `fitWidthPt(measuredPx: number, currentWidth: string): number | null` trong `editorDom.ts`:
  - `need = Math.ceil(pxToPt(measuredPx)) + 2`;
  - `currentWidth` rỗng hoặc không parse được thì trả `need`;
  - `currentWidth` theo pt và nhỏ hơn `need` thì trả `need`;
  - `currentWidth` theo px thì đổi sang pt rồi so sánh tương tự;
  - các trường hợp còn lại trả `null`.
- Đo khi div đang có width cũ nhỏ hơn: trước khi đo, tạm đặt `white-space: nowrap` cho div, đo xong thì trả lại giá trị style cũ. Như vậy độ rộng đo được là độ rộng khi không xuống dòng.

## 6. Xử lý lỗi

- Thiếu file Excel nguồn, hoặc một mã có mô tả xung đột: script exit 1 và không ghi đè JSON cũ.
- `key_rules.json` tham chiếu key không có trong một bộ công ty nào đó: throw lúc load module, giống hiện tại. Test bắt được lỗi này.
- API nhận `company` không hợp lệ: trả 400. Lỗi của `autoKey` vẫn quay về HTML của `modifyHtml` như cũ.
- Sửa bằng toolbar khi không có vùng chọn: giữ nguyên các thông báo `alert` hiện tại.

## 7. Kiểm thử

Vitest (thư mục `tests/`):

- `keyTemplate.test.ts`:
  - `getTemplateKeys` của mỗi công ty không có mã trùng và không có `Insal_Contract_Name_*`;
  - `Insal_Contract_Value_2` có tên "Giá trị: Phone Allowance" ở Acacy và "Giá trị: 1 Months" ở Spiral;
  - `isCompany` nhận đúng `"acacy"`, `"spiral"` và từ chối giá trị khác.
- `scripts/build-keys` (test hàm thuần `buildKeys(rows)` được export riêng):
  - bỏ dòng trùng;
  - bỏ `Insal_Contract_Name_*`;
  - throw khi một mã có mô tả xung đột.
- `autoKey/config.test.ts`:
  - `isTemplateKey("Insal_Contract_Value_01", "spiral")` là true, với `"acacy"` là false;
  - `findKeyByName` tìm theo đúng công ty;
  - `validateRules` throw khi một key chỉ có ở một công ty.
- `autoKey/rules.test.ts`:
  - dòng "Phụ cấp cơm: …… đồng/tháng" với Spiral được gắn `Insal_Contract_Value_01`;
  - dòng "Tiền điện thoại: …… đồng/tháng" với Acacy được gắn `Insal_Contract_Value_2`.
- Golden test hiện có chạy với `company: "acacy"` và cho kết quả không đổi.
- `pipeline.test.ts` / route test:
  - thiếu `company` thì trả 400;
  - `formatOnly` không cần `company`.
- `holdRepeat.test.ts` (fake timers):
  - gọi ngay một lần khi bắt đầu;
  - không lặp trước 400ms;
  - sau 400 + 80·n ms đã gọi 1 + n + 1 lần (tính cả lần gọi lúc 400ms);
  - `stop` dừng hẳn; `start` hai lần không làm timer chồng lên nhau.
- `editorDom.test.ts`:
  - `clampFontSizePt` (biên 4/72, làm tròn 0.5, NaN);
  - `readFontSizePt` khi style là pt và khi style là px;
  - `fitWidthPt` với 4 trường hợp: rỗng, pt nhỏ hơn, pt lớn hơn, px;
  - `mergeWidthPlan`: vừa trang (một dòng), dài hơn chỗ trống (width = chỗ trống, `wrap`), không có trang;
  - `getFontSizeTargets` khi vùng chọn collapse và khi chọn nhiều span.

Kiểm tra tay trên trình duyệt:

- Upload xong mới thấy ô chọn công ty và checkbox Phụ lục; nút Convert bị khoá khi chưa chọn công ty.
- Giữ nút di chuyển thì phần tử chạy liên tục, nhả chuột thì dừng.
- Gộp span trên một dòng vừa trang thì không bị rớt dòng; dòng dài hơn trang thì xuống dòng trong phạm vi trang.
- Menu chuột phải với Spiral hiển thị các key `_01`…

## 8. Ngoài phạm vi

- Thêm công ty thứ ba (thiết kế cho phép mở rộng qua `COMPANIES`, nhưng không làm UI quản lý công ty).
- Chỉnh sửa danh sách key ngay trên giao diện.
- Đổi tên các key `_01`…`_09` của Spiral cho thống nhất với Acacy.

## 9. File thay đổi

- Thêm mới:
  - `scripts/build-keys.mjs`;
  - `keys/acacy.json`, `keys/spiral.json`;
  - `src/components/CompanySelect.tsx`, `src/components/HoldButton.tsx`;
  - `src/lib/holdRepeat.ts`;
  - các test tương ứng.
- Sửa:
  - `package.json` (thêm script `keys:build`);
  - `key_rules.json`;
  - `src/lib/keyTemplate.ts`;
  - `src/lib/autoKey/{config,rules,index,pipeline,aiSuggest,types}.ts`;
  - hai route API;
  - `src/app/page.tsx`;
  - `src/components/{ConversionHandler,HTMLEditor,KeyContextMenu}.tsx`;
  - `src/lib/editorDom.ts`;
  - `CLAUDE.md`, `README.md`.
- Xoá:
  - `key_template.json`;
  - `Key_Template.xlsx` (commit việc xoá).
