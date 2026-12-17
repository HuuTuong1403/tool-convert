# Thiết kế: Tự động gắn key vào template HTML sau khi convert

- Ngày: 2026-12-17
- Trạng thái: Chờ duyệt spec
- File mẫu: `docs/templates/ULVTPLHopdonglaodong1126.docx`

## 1. Bối cảnh và mục tiêu

### Vấn đề

`modifyHtml` hiện chỉ bọc `{{…}}` quanh những từ **đã gõ sẵn** trong DOCX theo dạng `Emp*_*` hoặc `Insal*_*`. Nhiều mẫu DOCX mới không gõ sẵn key, nên sau khi convert không có key nào. Các mẫu này để trống theo một trong ba kiểu:

| Kiểu | Ví dụ (từ file mẫu) |
|---|---|
| A. Mail Merge field của Word | `«Số_hợp_đồng»`, `«Lương_HĐLĐ»`, `«Ngày_hiệu_lực_»`, `« Phone_Allowance»` |
| B. Nhãn có chỗ trống phía sau | `Ông/Bà:`, `Ngày sinh:`, `Số CCCD:…Cấp ngày:`, `Số sổ BHXH:……` |
| C. Cụm ngày tháng hoặc ngoặc `[…]` | `Vào ngày ngày hiệu lực tháng tháng hiệu lực năm năm hiệu lực`, `Hôm nay, ngày […] tháng […] năm […]`, `Họ và tên: […]` |

### Mục tiêu

Sau khi convert DOCX → HTML (và cả khi nhập HTML trực tiếp), hệ thống **tự gắn `{{key}}`** vào các chỗ trống. Chỗ nào gắn tự động được **đánh dấu** để người dùng rà nhanh. Chỗ nào chưa nhận diện được cũng được đánh dấu để người dùng tự gắn bằng menu chuột phải đã có.

### Tiêu chí thành công

- Với file mẫu ULVTPL, khi tắt AI, ≥ 90% số key của bản đã gắn tay `ULVNPPHopdonglaodong112601` được gắn đúng, và **không có key nào gắn sai**.
- Các file cũ đã có key gõ sẵn cho kết quả không kém hơn hiện tại: số lượng `{{key}}` không giảm.
- Convert không bao giờ thất bại vì bước gắn key.
- HTML tải xuống hoặc copy không còn dấu vết đánh dấu.

### Quyết định đã chốt

| Chủ đề | Quyết định |
|---|---|
| Mức tự động | Tự gắn, kèm đánh dấu để rà |
| Cách nhận diện | Luật/từ điển chạy trước; AI (Claude Haiku 5.5) xử lý phần còn sót |
| Nơi lưu luật | File JSON trong repo (`key_rules.json`) |
| Vị trí xử lý | Trên HTML, sau `modifyHtml`, theo từng dòng `div.awdiv` |
| Bộ key chuẩn | `key_template.json` là chuẩn duy nhất. Ngoại lệ: các key `_New` sinh ra theo §4.6 |
| Phụ lục | Checkbox "Đây là mẫu Phụ lục hợp đồng" bật quy tắc thêm `_New` (§4.6) |
| Làm sạch HTML | Bỏ `transform` (mọi tiền tố), `line-height`, `letter-spacing` trong style inline; `.awpage` không có border, `margin: 0 auto`; format HTML ở bước cuối (§10) |
| Sửa lỗi editor | Gộp span chỉ để một khoảng trắng; xoá khoảng trắng trong preview không sinh span mới (§11) |

## 2. Kiến trúc

```
/api/convert ───┐
                ├─► modifyHtml(html) ─► autoKey(html, { isAppendix }) ─► formatHtml(html) ─► { htmlContent, autoKeyReport }
/api/format-html┘   (làm sạch, §10)        │                               (pretty, §10.3)
                                           ├─ 1. rules      (đồng bộ, nội bộ)
                                           ├─ 2. appendix   (_New, nếu isAppendix)
                                           └─ 3. aiSuggest  (Claude, có thể tắt)
```

### Thành phần

| File | Trách nhiệm | Phụ thuộc |
|---|---|---|
| `key_rules.json` (gốc repo) | Từ điển luật: `mergeFields`, `labels`, `allowanceSynonyms`, `datePatterns`, `contextRules` (§3) | không |
| `src/lib/autoKey/lines.ts` | Đọc HTML thành danh sách `Line`: text ghép từ các span và bảng ánh xạ vị trí ký tự → span. Có fallback cho HTML không có `.awdiv` | `node-html-parser` |
| `src/lib/autoKey/normalize.ts` | Chuẩn hoá chuỗi để so khớp: bỏ dấu tiếng Việt, đưa về chữ thường, gộp khoảng trắng, bỏ `•`, `-`, `_` | không |
| `src/lib/autoKey/rules.ts` | Chạy các lớp luật trên từng dòng. Trả về `Replacement[]` | `key_rules.json`, `key_template.json`, `normalize.ts` |
| `src/lib/autoKey/appendix.ts` | Áp quy tắc `_New` lên `Replacement[]` khi `isAppendix` | không |
| `src/lib/autoKey/detectBlanks.ts` | Tìm những chỗ trống còn sót sau khi chạy luật | `lines.ts` |
| `src/lib/autoKey/aiSuggest.ts` | Gửi các chỗ sót cho Claude, nhận key qua structured output | `@anthropic-ai/sdk`, `zod` |
| `src/lib/autoKey/apply.ts` | Áp `Replacement[]` vào DOM và bọc span đánh dấu | `node-html-parser` |
| `src/lib/autoKey/strip.ts` | `stripAutoKeyMarks(html)`: gỡ span đánh dấu, chỉ giữ chữ bên trong. Dùng được ở cả client và server, không phụ thuộc thư viện | không |
| `src/lib/autoKey/index.ts` | `autoKey(html, opts): Promise<{ html, report }>`: điều phối các bước trên, bắt mọi lỗi | các file trên |

### Kiểu dữ liệu chính

```ts
type KeySource = "rule" | "ai" | "unknown";

interface Replacement {
  lineIndex: number;
  start: number;          // vị trí ký tự trong Line.text
  end: number;            // end === start nghĩa là chèn thêm, không thay thế
  key: string | null;     // null khi source = "unknown"
  source: KeySource;
  original: string;       // chữ gốc bị thay, ví dụ "«Lương_HĐLĐ»" hoặc ""
  mode: "replace" | "append";
}

interface AutoKeyReport {
  rule: number;
  ai: number;
  unknown: number;
  aiStatus: "ok" | "skipped" | "disabled";
  aiSkipReason?: string;
  unknowns: { lineText: string; original: string }[];
}
```

### Tích hợp vào code hiện có

- `src/app/api/convert/route.ts` và `src/app/api/format-html/route.ts`: nhận thêm `isAppendix: boolean` trong body. Sau `modifyHtml` gọi `await autoKey(...)`, rồi trả thêm `autoKeyReport`.
- `modifyHtml` được bổ sung các bước làm sạch ở §10. Regex bọc `Emp_*` / `Insal_*` giữ nguyên. Lời gọi `pretty()` được chuyển ra khỏi `modifyHtml`, sang hàm `formatHtml()` chạy sau `autoKey`.
- `src/app/page.tsx`: thêm state `isAppendix` và checkbox ở bước 1 của cả hai chế độ. Truyền `isAppendix` xuống `ConversionHandler` và vào lời gọi `/api/format-html`. Lưu `autoKeyReport` vào `htmlData`.
- `src/components/HTMLEditor.tsx`: tô màu đánh dấu, hiện thanh tóm tắt, và gọi `stripAutoKeyMarks` khi tải xuống, copy hoặc lưu (§5).

## 3. `key_rules.json`

```jsonc
{
  "mergeFields": {
    // tên field đã chuẩn hoá (bỏ dấu, chữ thường, "_" thành dấu cách) → key
    "so hop dong": "Insal_Sign",
    "nhan vien ten": "Emp_Name",
    "loai hop dong ten": "Insal_Kind",
    "ngay hieu luc": "Insal_Apply_Date",
    "ngay het han": "Insal_End_Date",
    "noi lam viec ten": "Insal_WorkingLocation",
    "chuc vu ten": "Insal_Position",
    "luong hdld": "Insal_Contract_Salary"
  },
  "mergeFieldPrefixesToStrip": ["phu cap hdld "],
  "labels": [
    // pattern so trên text đã chuẩn hoá; key đã được kiểm tra có trong key_template.json
    { "pattern": "^(va mot ben la )?ong/ba$|^toi ten la$|^ho va ten$|^ten toi la$", "key": "Emp_Name" },
    { "pattern": "^ngay sinh$|^sinh ngay$|^ngay thang nam sinh$", "key": "Emp_Birthday" }
    // ... toàn bộ danh sách ở §4.2
  ],
  "allowanceSynonyms": {
    // cụm chuẩn hoá → phần tên tiếng Anh trong "Giá trị: …" của key_template.json
    "an giua ca": "Meal Allowance (month)",
    "com": "Meal Allowance (month)",
    "dien thoai": "Phone Allowance",
    "xang xe": "Petrol Allowance",
    "di lai": "Travel Allowance",
    "nha o": "Housing Allowance",
    "gui xe": "Parking Allowance",
    "trach nhiem": "Responsibility allowance"
  },
  "contextRules": {
    "probationLineKeywords": ["thu viec"],
    "originalContractPatterns": ["can cu hop dong lao dong so", "cua hop dong lao dong so"]
  }
}
```

Khi nạp file, mọi `key` trong `key_rules.json` được kiểm tra với `key_template.json`. Nếu có key không tồn tại thì ném lỗi khi khởi động. Có test để bắt lỗi này.

## 4. Luật nhận diện

Các lớp chạy theo thứ tự cố định trên từng dòng. Vùng ký tự đã được một lớp trước nhận thì lớp sau không xử lý lại. Vùng đã chứa `{{…}}` luôn bị bỏ qua.

### 4.1 Lớp 1: Merge field

- Regex: `«\s*([^«»]+?)\s*»`.
- Chuẩn hoá tên field. Tra `mergeFields` trước.
- Nếu không thấy: bỏ tiền tố trong `mergeFieldPrefixesToStrip`, rồi khớp phần còn lại với tên tiếng Anh trong `key_template.json`. Ví dụ `Phone_Allowance` khớp với `Giá trị: Phone Allowance` → `Insal_Contract_Value_2`; `Meal_Allowance_month` khớp với `Meal Allowance (month)` → `Insal_Contract_Value_1`.
- Không khớp được thì thành `unknown`, giữ nguyên chữ `«…»`.
- Cách chèn: `mode: "replace"`, thay cả cụm `«…»`.

### 4.2 Lớp 2: Nhãn + chỗ trống

Một chỗ trống là phần ngay sau nhãn và dấu `:`, có một trong các dạng sau:
- rỗng (hết dòng, hoặc chỉ là khoảng trắng trước nhãn tiếp theo trên cùng dòng);
- chuỗi chấm `…`, `...`, `……`;
- `[…]` hoặc `[...]`.

| Nhãn (pattern sau chuẩn hoá) | Key |
|---|---|
| `ong/ba`, `va mot ben la ong/ba`, `toi ten la`, `ho va ten`, `ten toi la` | `Emp_Name` |
| `ngay sinh`, `sinh ngay`, `ngay thang nam sinh` | `Emp_Birthday` |
| `noi sinh` | `Emp_Birthplace` |
| `gioi tinh`, `nam/nu` | `Emp_Sex` |
| `so cccd`, `so cmnd/cccd`, `cccd so`, `the cccd so`, `cmnd/cccd` | `Emp_Indentity_No` |
| `cap ngay`, `ngay cap` | `Emp_Indentity_Date` |
| `noi cap` | `Emp_Indentity_Place` |
| `dia chi thuong tru`, `dia chi cu tru` | `Emp_PerAddress` |
| `dia chi tam tru` | `Emp_TempAddress` |
| `so so bhxh`, `so so bao hiem xa hoi` | `Emp_SocialInsNumber` |
| `ma so thue( thu nhap ca nhan)?` | `Emp_TaxNumber` |
| `(so )?dien thoai( di dong)?` (không nằm trong dòng phụ cấp) | `Emp_Phone` |
| `email`, `thu dien tu` | `Emp_Email` |
| `ma (so )?nhan vien`, `msnv` | `Emp_Code` |
| `so tai khoan` | `Emp_Bank_Account` |
| `ngan hang` | `Emp_Bank_Name` |
| `chi nhanh` | `Emp_BankBranch_Name` |
| `chu tai khoan` | `Emp_Bank_OwnerName` |
| `trinh do` | `Emp_Education` |
| `tinh trang hon nhan` | `Emp_Married` |
| `so` (chỉ trong 10 dòng đầu văn bản), `hop dong lao dong so` | `Insal_Sign` |
| `loai hop dong` | `Insal_Kind` |
| `dia diem lam viec`, `noi lam viec` | `Insal_WorkingLocation` |
| `vi tri( \(cong viec\))?`, `chuc danh( chuyen mon)?`, `chuc vu/vi tri` (sau dòng "Điều 1" hoặc có số mục `1.x`) | `Insal_Position` |
| `muc luong chinh( \(.*\))?`, `luong co ban` | `Insal_Contract_Salary` |
| `ngay tra luong` | `Insal_Pay_Day` |

Nhãn được so với phần text đứng trước `:` gần nhất, sau khi bỏ số mục ở đầu (`1.4`, `3.1.2`, `•`, `-`).

**Luật theo ngữ cảnh:**
- `tai`: nếu dòng trước có `Emp_Indentity_No` hoặc `Emp_Indentity_Date` thì gắn `Emp_Indentity_Place`. Nếu dòng hiện tại có cụm `dia diem lam viec` thì gắn `Insal_WorkingLocation`. Các trường hợp khác thành `unknown`.
- `chuc vu` nằm trong phần thông tin người sử dụng lao động (trước dòng "Và một bên") thì **bỏ qua**, vì đó là chức vụ của người đại diện công ty.

**Cách chèn:**
- Chỗ trống rỗng: `mode: "append"`. Nối `" {{key}}"` vào cuối span chứa `:`. Nếu `:` nằm cuối span nhãn thì nối vào span đó.
- Chỗ trống là chấm hoặc `[…]`: `mode: "replace"`, thay đúng đoạn đó.

### 4.3 Lớp 3: Ngày tháng

| Mẫu (trên text đã chuẩn hoá) | Key |
|---|---|
| `ngay <X> thang <Y> nam <Z>`, với X/Y/Z là `[…]`, chuỗi chấm, hoặc cụm chữ thay cho giá trị (ví dụ `ngay hieu luc`, `thang hieu luc`, `nam hieu luc`) và **không phải số** | `Insal_Date_Day`, `Insal_Date_Month`, `Insal_Date_Year` |
| `tu ngay <blank|«field»> den ngay <blank|«field»>` | `Insal_Apply_Date` / `Insal_End_Date` |
| như trên, nhưng dòng có từ trong `probationLineKeywords` | `Insal_Begin_Probation` / `Insal_End_Probation` |

Cách chèn: `mode: "replace"` cho từng giá trị X, Y, Z.

### 4.4 Lớp 4: Phụ cấp

Dòng có dạng `<tên phụ cấp> : <chỗ trống | «field»> đồng/...`. Tên phụ cấp có thể nằm ở span riêng; GroupDocs xuất dấu `:` và giá trị thành các span riêng trên cùng `awdiv`.

- Chuẩn hoá tên phụ cấp, bỏ `tien`, `phu cap`, `ho tro`.
- Tra `allowanceSynonyms` để ra tên tiếng Anh, rồi tra `key_template.json` để ra `Insal_Contract_Value_N`.
- Nếu tên có nhiều phụ cấp (ví dụ "xăng xe, điện thoại") hoặc không khớp thì thành `unknown`.

### 4.5 Lớp 5: AI cho phần còn sót (`aiSuggest.ts`)

**Đầu vào:**
- các chỗ trống mà `detectBlanks` tìm thấy: `«…»` chưa nhận diện, `[…]`, chuỗi chấm, nhãn có `:` mà phía sau rỗng, và những chỗ `unknown` từ lớp 1–4;
- mỗi chỗ gửi kèm `id`, dòng chứa nó, dòng trước và dòng sau.

**Gọi Claude:**
- SDK `@anthropic-ai/sdk`, `client.messages.parse` với `output_config.format = zodOutputFormat(schema)`.
- `model: "claude-haiku-5-5"`, `output_config.effort: "low"`, `max_tokens: 4000`.
- Timeout 30 giây (`{ timeout: 30_000 }`), `maxRetries: 1`.
- System prompt gồm: mô tả nhiệm vụ, danh sách `code — name` lấy từ `key_template.json`, và yêu cầu trả `null` khi không chắc.

**Schema đầu ra:**
`{ suggestions: { id: string, key: string | null }[] }`

**Kiểm tra kết quả:**
- Nếu `stop_reason === "refusal"` hoặc `parsed_output == null` thì `aiStatus = "skipped"`.
- Key không có trong `key_template.json` thì thành `unknown`.
- Key hợp lệ thì `source: "ai"`.

**Bật/tắt:**
- Biến môi trường `AUTOKEY_AI_ENABLED` (mặc định `true`) và `ANTHROPIC_API_KEY`.
- Thiếu một trong hai thì `aiStatus = "disabled"`.

**Lỗi** (mạng, 4xx/5xx, timeout): `aiStatus = "skipped"`, ghi lý do. Không ném lỗi ra ngoài.

**Dữ liệu gửi đi** chỉ gồm các dòng có chỗ trống (template trống, chưa có dữ liệu cá nhân thật), không gửi cả hợp đồng.

### 4.6 Quy tắc Phụ lục (`appendix.ts`)

Chỉ chạy khi `isAppendix = true`, sau lớp 1–5, trên các `Replacement` có `key`.

Thêm hậu tố `_New` cho các key sau:
- `Insal_Contract_Salary`
- `Insal_Contract_Value_*`
- `Insal_WorkingLocation`
- `Insal_Position`
- `Insal_Date`

**Ngoại lệ:** dòng khớp `originalContractPatterns` (ví dụ `Căn cứ Hợp đồng lao động số {{Insal_Sign}} ngày {{Insal_Date}}`) thì **giữ nguyên** `Insal_Date`.

Mọi key khác (`Emp_*`, `Insal_Sign`, `Insal_Date_Day/Month/Year`, key thử việc, …) không đổi. Key đã có `_New` thì không thêm lần nữa.

Key `_New` sinh ra theo quy tắc này được coi là hợp lệ khi kiểm tra.

### 4.7 Áp thay đổi và đánh dấu (`apply.ts`)

Mỗi `Replacement` có `key` được chèn dưới dạng:

```html
<span data-autokey="rule" data-autokey-src="«Lương_HĐLĐ»">{{Insal_Contract_Salary}}</span>
```

- `data-autokey` nhận giá trị `rule` hoặc `ai`.
- `data-autokey-src` lưu chữ gốc đã bị thay (rỗng nếu là `append`), để có thể hoàn tác sau này.

Chỗ `unknown` giữ nguyên chữ gốc, bọc trong `<span data-autokey="unknown">…</span>`. Riêng chỗ trống rỗng thì chèn `<span data-autokey="unknown">[?]</span>`.

**Quy tắc khi sửa DOM:**
- Không đổi `left`, `top` hay `style` của span gốc.
- Một chỗ thay nằm vắt qua nhiều span thì sửa span đầu và xoá phần chữ tương ứng ở các span sau.
- Áp các chỗ thay từ cuối dòng về đầu dòng để vị trí ký tự không bị lệch.
- Chạy lại nhiều lần vẫn ra cùng kết quả: span đã có `data-autokey`, và chữ đã có `{{…}}`, thì bị bỏ qua.

## 5. Giao diện

### Checkbox Phụ lục (`page.tsx`)

- Checkbox "Đây là mẫu Phụ lục hợp đồng (thêm `_New` cho lương, phụ cấp, nơi làm việc, chức danh, ngày)" đặt ở bước 1 của cả hai chế độ.
- Mặc định không tick. Nếu tên file gốc chứa `phuluc` / `phu luc` (sau khi chuẩn hoá) thì tự tick sẵn; người dùng vẫn bỏ tick được.
- Đổi trạng thái checkbox sau khi đã convert **không** tự chạy lại. Người dùng bấm convert lại hoặc tải HTML lại.

### Rà soát trong `HTMLEditor`

- CSS chỉ áp trong vùng preview:
  - `[data-autokey="rule"]`: nền xanh lá nhạt;
  - `[data-autokey="ai"]`: nền vàng nhạt;
  - `[data-autokey="unknown"]`: viền đỏ đứt nét.
- Thanh tóm tắt phía trên editor lấy số liệu từ `autoKeyReport`, ví dụ: "Đã gắn 18 key (15 luật · 3 AI) · 2 chỗ cần xem". Nếu `aiStatus` là `skipped` hoặc `disabled` thì thêm một dòng ghi chú nhỏ.
- Hai nút "‹ Trước" / "Sau ›" nhảy lần lượt tới các chỗ `ai` và `unknown`: `scrollIntoView`, rồi bôi đen chỗ đó.
- Nút "Ẩn đánh dấu" bật/tắt một class trên vùng preview để tắt CSS tô màu.
- Khi người dùng chèn key bằng `KeyContextMenu` vào trong span `unknown`, span đó được thay bằng chữ `{{key}}` thường, không còn đánh dấu.
- **Tải xuống, copy và Lưu** đều đi qua `stripAutoKeyMarks()`. Hàm này gỡ mọi `span[data-autokey]` và chỉ giữ chữ bên trong; riêng span `unknown` có chữ `[?]` thì gỡ luôn cả chữ.

## 6. Xử lý lỗi

| Tình huống | Hành vi |
|---|---|
| Thiếu `ANTHROPIC_API_KEY`, hoặc `AUTOKEY_AI_ENABLED=false` | `aiStatus: "disabled"`, chỉ dùng kết quả của luật |
| Gọi API lỗi, timeout, bị từ chối, hoặc không parse được kết quả | `aiStatus: "skipped"` kèm `aiSkipReason`, chỉ dùng kết quả của luật |
| AI trả về key không có trong danh sách | Chỗ đó thành `unknown` |
| HTML không có `.awdiv` | `lines.ts` dùng phần tử khối (`p`, `div`, `td`, `li`) làm đơn vị dòng |
| `key_rules.json` có key không tồn tại | Ném lỗi khi nạp module; có test để bắt lỗi này |
| `autoKey` ném bất kỳ lỗi nào khác | Route log lỗi, trả HTML từ `modifyHtml` và `autoKeyReport: null`; UI ẩn thanh tóm tắt |

## 7. Kiểm thử

**Framework:** Vitest. Thêm devDependency `vitest` và script `"test": "vitest run"`. Cấu hình alias `@/*` → `src/*`.

**Fixture** (`tests/fixtures/`):
- `ULVTPL.html`: convert `docs/templates/ULVTPLHopdonglaodong1126.docx` **một lần** qua GroupDocs (tốn 1 lượt API), rồi chạy `modifyHtml`, rồi lưu lại.
- `ULVNPP.golden.html`: copy từ `uploads/1792722967638-ULVNPPHopdonglaodong112601.html`.
- `appendix.golden.html`: copy từ `uploads/1791254872984-VNMGTPhuluchopdongDCSPSPL…html`, dùng cho các test về `_New`.
- 3–4 HTML đã gắn tay khác, dùng cho test hồi quy.

**Unit test:**
- `normalize`: bỏ dấu tiếng Việt, `Đ` thành `d`, bỏ ký tự đầu dòng.
- `lines`: ghép span thành dòng; ánh xạ vị trí ký tự về span; fallback khi không có `.awdiv`.
- `rules`:
  - mỗi nhãn ở §4.2 có ca khớp và ca không được khớp;
  - `Tại` theo hai ngữ cảnh;
  - dòng có "thử việc" ra key Probation;
  - `chuc vu` của người đại diện công ty bị bỏ qua;
  - chỗ đã có `{{…}}` không bị đụng tới.
- Merge field: 10 field của file mẫu ra đúng key; `« Phone_Allowance»` vẫn khớp; field lạ thành `unknown`.
- `appendix`:
  - đúng 5 nhóm key được thêm `_New`;
  - dòng "Căn cứ Hợp đồng lao động số … ngày …" giữ `Insal_Date`;
  - `Emp_*`, `Insal_Sign` và key thử việc không đổi;
  - không thêm `_New` hai lần.
- `apply`: không đổi `style`; xử lý chỗ thay vắt qua nhiều span; chạy lại nhiều lần vẫn ra cùng kết quả.
- `strip`: kết quả không còn `data-autokey`; chạy hai lần vẫn ra cùng kết quả; `[?]` bị gỡ.
- `aiSuggest` (mock client):
  - key hợp lệ thì `source: "ai"`;
  - key lạ thì thành `unknown`;
  - `stop_reason: "refusal"`, lỗi mạng, hoặc timeout thì `skipped`;
  - thiếu API key thì `disabled`.
- `key_rules.json`: mọi key đều có trong `key_template.json`.

**Test golden:**
- `autoKey(ULVTPL.html, { ai: false })`, rồi so tập `(nhãn chuẩn hoá, key)` với `ULVNPP.golden.html`.
- Đạt khi: độ phủ ≥ 90% số key của bản golden và **0 key sai**.
- Key có trong golden nhưng không có tương ứng trong mẫu ULVTPL thì bị loại khỏi phép so. Ví dụ `Insal_Begin_Probation`: mẫu ULVTPL không có dòng thử việc.

**Test hồi quy:** với mỗi HTML đã gắn tay, chạy `autoKey(…, { ai: false })` và kiểm tra:
- số `{{key}}` sau khi chạy ≥ số trước khi chạy;
- không key cũ nào bị đổi.

**Test làm sạch HTML (§10):**
- Style inline không còn `transform`, `-webkit-transform`, `-moz-transform`, `-ms-transform`, `-o-transform`, `line-height` hay `letter-spacing`. Các thuộc tính khác (`left`, `top`, `font-size`, …) giữ nguyên.
- Style rỗng sau khi xoá thì bị bỏ hẳn thuộc tính `style`.
- Luật `.awpage` không còn `border*` và có `margin: 0 auto`; kiểm tra với cả dạng CSS gọn (Aspose 26.x) lẫn dạng dài (bản cũ).
- `@media print { .awpage { margin: 0 … } }` vẫn giữ nguyên.
- `formatHtml` chạy hai lần vẫn ra cùng kết quả.

**Test editor (§11)** (Vitest + `jsdom` cho các hàm DOM thuần):
- `mergeSpanTexts`: `["Ngày", " sinh ", ": "]` → `"Ngày sinh: "`; không có hai khoảng trắng liền nhau ở chỗ nối; giữ nguyên `{{key}}`.
- `normalizeEditedLine`: span không class lồng trong `.awspan` được gỡ lớp bọc, giữ chữ; span `data-autokey` không bị đụng tới; các text node liền kề được gộp.
- `deleteAcrossSpans`: xoá khoảng trắng cuối span A khi caret ở đầu span B thì không tạo span mới, và B vẫn giữ `left`/`top`.

**Kiểm thử bằng tay:**
1. `npm run dev`.
2. Convert file mẫu, xem màu đánh dấu, dùng nút nhảy tới từng chỗ cần xem.
3. Gắn key cho một chỗ `unknown`.
4. Tải xuống, rồi kiểm tra file không còn `data-autokey`.
5. Lặp lại với một phụ lục có tick checkbox.
6. So bố cục trước và sau làm sạch trên 2–3 hợp đồng dài (đặc biệt các dòng trước đây có `transform: matrix(0.89…)`), ghi lại dòng nào bị tràn.
7. Trong chế độ sửa trực tiếp: xoá khoảng trắng ở ranh giới hai span, gộp span. Dòng không bị rớt và chỉ còn một khoảng trắng.

## 8. Phụ thuộc và cấu hình mới

- `dependencies`: `@anthropic-ai/sdk`, `zod`.
- `devDependencies`: `vitest`, `jsdom`.
- `.env.local`:
  - `ANTHROPIC_API_KEY` (bắt buộc nếu muốn dùng AI);
  - `AUTOKEY_AI_ENABLED` (tuỳ chọn, mặc định `true`).
- Cập nhật `README.md`, `SETUP_API.md` và `CLAUDE.md` (mục Key Documents và Frontend Layer Structure).

## 9. Ngoài phạm vi

- Bảng phụ cấp riêng theo từng khách hàng.
- Tự học luật từ thao tác sửa tay.
- Màn hình quản lý luật.
- Tự nhận diện cặp giá trị cũ/mới trong phụ lục mà không cần checkbox.
- Thêm key mới (ví dụ `Emp_Nation`) vào `key_template.json`.
- Dọn các key sai hoặc thừa trong các HTML cũ ở `uploads/`.

## 10. Làm sạch và format HTML (`modifyHtml`, `formatHtml`)

Các bước dưới đây chạy trong `modifyHtml` (trước `autoKey`), trừ §10.3 chạy ở bước cuối. Mọi bước đều chạy lại nhiều lần vẫn ra cùng kết quả.

### 10.1 Style inline trên mọi thẻ trong `body`

Bỏ các thuộc tính sau khỏi `style` (không phân biệt hoa thường, kể cả khi có hoặc không có `;` cuối):

- `transform`, `-webkit-transform`, `-moz-transform`, `-ms-transform`, `-o-transform`
- `line-height`
- `letter-spacing`

Cách làm: tách `style` thành danh sách `thuộc tính: giá trị`, lọc theo danh sách trên, rồi ghép lại. Không dùng regex thay chuỗi trên cả style, để tránh xoá nhầm: chỉ bỏ thuộc tính có tên **khớp chính xác** một tên trong danh sách, nên `text-transform` và `transform-origin` được giữ nguyên. Style rỗng sau khi lọc thì bỏ luôn thuộc tính `style`.

Bước bỏ `clip:` hiện có được gộp vào cùng hàm lọc này.

> Lưu ý bố cục: Aspose dùng `transform: matrix(0.89,0,0,1,0,0)` để co chữ ngang cho vừa dòng. Bỏ đi thì những dòng đó rộng hơn khoảng 3–11% và có thể tràn hoặc đè lên chữ phía sau. Kiểm thử bằng tay ở §7 ghi lại các trường hợp này; nếu thực tế không chấp nhận được thì xem lại riêng mục này.

### 10.2 Luật CSS `.awpage` trong `<style>` ở `head`

- Sửa trực tiếp luật `.awpage { … }` ở cấp gốc (không nằm trong `@media`): bỏ mọi thuộc tính `border*`, đặt `margin: 0 auto` (thay `margin` và `margin-*` cũ).
- Dùng parser theo khối `{}` đơn giản thay cho việc tìm chuỗi nguyên văn như hiện tại, để chạy được với cả CSS gọn của Aspose 26.x và CSS dài của bản cũ.
- Luật `.awpage` trong `@media print` giữ nguyên.
- Giữ nguyên các xử lý hiện có: `@page{margin:0;size:A4 portrait}`, trang ngang, xoá `@font-face`.

### 10.3 Format HTML (`src/lib/formatHtml.ts`)

- `formatHtml(html) = pretty(html, { ocd: true })`, chuyển từ cuối `modifyHtml` sang chạy **sau** `autoKey`, để HTML trả về client luôn được format kể cả sau khi đã chèn key.
- Phía client, HTML lấy từ preview sau khi sửa trực tiếp (`innerHTML`) cũng được format trước khi tải xuống hoặc copy, bằng cách gọi lại `/api/format-html` với `{ formatOnly: true }` (route chỉ chạy `formatHtml`, không chạy `modifyHtml` hay `autoKey`). `pretty` là thư viện Node nên không đưa lên client.

## 11. Sửa lỗi editor (`HTMLEditor.tsx`, `src/lib/editorDom.ts`)

### 11.1 Gộp span chỉ để một khoảng trắng

Thay phần nối `span.innerHTML + " "` trong `handleMergeSpans` bằng hàm thuần `mergeSpanTexts(parts: string[]): string` trong `editorDom.ts`:

- Nối nội dung các span theo thứ tự.
- Ở mỗi chỗ nối: nếu đã có khoảng trắng ở cuối phần trước hoặc đầu phần sau thì giữ đúng **một** khoảng trắng; nếu không có thì chèn một khoảng trắng.
- Sau khi nối, gộp mọi chuỗi khoảng trắng liên tiếp (dấu cách, `&nbsp;`, tab) thành một dấu cách; bỏ khoảng trắng ở cuối.
- Không đụng tới chữ bên trong `{{…}}`.

Áp dụng trên `textContent` của các span. Nếu span có thẻ con (ví dụ span `data-autokey`), giữ thẻ con và chỉ chuẩn hoá các text node ở hai đầu chỗ nối.

### 11.2 Xoá khoảng trắng không làm rớt dòng

**Nguyên nhân:** trong chế độ sửa trực tiếp, khi xoá qua ranh giới giữa hai `span.awspan` (Backspace ở đầu span B hoặc Delete ở cuối span A), trình duyệt tự dời chữ của span này sang span kia và bọc phần chữ đó trong một `<span style="…">` mới mang style đã tính. Span mới lồng trong span `position:absolute; white-space:pre` làm dòng bị đẩy xuống.

**Cách sửa** (hai lớp):

1. **Chặn trước** – lắng nghe `beforeinput` trên vùng preview. Với `inputType` là `deleteContentBackward` hoặc `deleteContentForward`, khi caret thu gọn nằm ở ranh giới span (đầu span với Backspace, cuối span với Delete), thì `preventDefault()` và tự xử lý bằng `deleteAcrossSpans(root, range, direction)`:
   - xoá đúng một ký tự trong text node cuối của span đứng trước (Backspace) hoặc text node đầu của span đứng sau (Delete);
   - không di chuyển chữ giữa các span, không đổi `left`/`top`;
   - nếu span bị xoá hết chữ thì xoá luôn span đó;
   - đặt lại caret đúng vị trí.

   Khi đang có vùng chọn trải qua nhiều span, xoá phần chữ được chọn trong từng span theo cùng nguyên tắc.
2. **Dọn sau** – hàm `normalizeEditedLine(awdiv)` chạy trên sự kiện `input`, cho dòng chứa caret:
   - gỡ lớp bọc của mọi `span` không có class và không có `data-autokey` nằm bên trong một `.awspan`, giữ lại chữ;
   - gộp các text node liền kề;
   - bỏ `<br>` do trình duyệt chèn vào cuối span.

   Lớp này bắt các trường hợp mà lớp 1 không chặn được (ví dụ dán chữ, xoá bằng phím tắt của hệ điều hành).
