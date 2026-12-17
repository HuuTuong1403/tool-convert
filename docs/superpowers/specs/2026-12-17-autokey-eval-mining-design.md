# Eval auto-key và script rút luật — Thiết kế

Ngày: 2026-12-17
Trạng thái: chờ duyệt

## 1. Mục tiêu

Đo được auto-key đang đúng đến đâu trên template thật, và biến các chỗ người dùng phải sửa tay thành luật mới trong `key_rules.json` (có người duyệt).

Gồm ba phần:

1. **Thu thập mẫu**: nút "Lưu làm mẫu chấm điểm" trong editor lưu cặp (HTML thô, HTML đã hoàn chỉnh).
2. **Eval** (`npm run eval`): chạy lại auto-key trên HTML thô, gióng theo dòng với bản hoàn chỉnh, tính precision / recall.
3. **Rút luật** (`npm run keys:mine`): từ các chỗ thiếu / sai, đề xuất luật; cờ `--apply` ghi vào `key_rules.json`.

Tiêu chí thành công:

- Sau khi lưu vài mẫu, `npm run eval` in được điểm từng mẫu và tổng, tách theo nguồn `rule` / `ai` / `sẵn có`.
- `npm run keys:mine` liệt kê đề xuất theo nhóm; `--apply` chỉ giữ lại thay đổi khi precision tổng không giảm.
- Không có dữ liệu khách hàng nào vào git.

## 2. Quyết định đã chốt

| Vấn đề | Quyết định |
| --- | --- |
| Nguồn bản hoàn chỉnh | Nút "Lưu làm mẫu chấm điểm" trong editor |
| Phạm vi chấm | Mặc định chỉ luật; cờ `--ai` chấm cả AI (có ước tính chi phí, cần thêm `--yes`) |
| Cách so | Gióng theo dòng, so danh sách key trên từng cặp dòng |
| Áp dụng đề xuất | Luôn in báo cáo; `--apply` ghi vào `key_rules.json` |

## 3. Ràng buộc chung

- `eval/cases/` và `eval/reports/` được thêm vào `.gitignore` (chứa template khách hàng).
- Script chạy bằng `tsx` (devDependency mới); import code trong `src/lib` qua alias `@/`.
- Text hiển thị và báo cáo viết bằng tiếng Việt.
- Code eval là hàm thuần trong `src/lib/autoKey/eval/`, trừ phần đọc / ghi file (chỉ dùng trong script và route handler).
- Eval chỉ-luật không gọi mạng. Chế độ `--ai` gọi đúng `aiSuggest` như production.
- Không thay đổi hành vi auto-key cho người dùng.

## 4. Phần 1 — Thu thập mẫu

### 4.1 Định dạng mẫu

Thư mục `eval/cases/<YYYYMMDD-HHmmss>-<slug>/`:

- `raw.html`: đầu vào của `processHtml` (HTML GroupDocs trả về, hoặc HTML người dùng dán), trước `modifyHtml`.
- `final.html`: HTML trong editor lúc bấm nút, đã qua `stripAutoKeyMarks` (giống bản tải xuống).
- `meta.json`: `{ "company": "acacy" | "spiral", "isAppendix": boolean, "sourceName": string, "savedAt": ISO string }`.

`slug`: tên file gốc bỏ đuôi, bỏ dấu, chỉ giữ `[a-z0-9-]`, tối đa 60 ký tự; rỗng thì dùng `mau`.

### 4.2 Luồng dữ liệu

- Response **không** gửi lại HTML thô (tránh nhân đôi dung lượng: HTML thô của GroupDocs có thể nặng vài chục MB vì ảnh base64).
  - `/api/convert` trả thêm `rawFile`: tên file (basename) HTML thô đã lưu trong `uploads/` (chuỗi đã đưa vào `processHtml`).
  - `/api/format-html` không trả thêm gì; client tự giữ đúng HTML đã gửi lên làm `rawHtml`.
- `page.tsx` lưu `rawFile` (convert) hoặc `rawHtml` (dán HTML) vào `htmlData` và truyền cho `HTMLEditor`, cùng `sourceName` (tên file gốc, hoặc `"html-input"` ở chế độ dán HTML).
- Nút "Lưu làm mẫu chấm điểm" đặt cạnh nút Download.
- Bấm nút: `POST /api/eval-case` với `{ rawHtml | rawFile, finalHtml, company, isAppendix, sourceName }`.

### 4.3 Route `POST /api/eval-case`

- `company` không hợp lệ → 400 `{ error: "Vui lòng chọn công ty (acacy | spiral)" }`.
- Có `rawHtml` thì dùng `rawHtml`. Nếu không, `rawFile` phải là tên file trần (không `/`, `\`, `..`, không đường dẫn tuyệt đối, `path.basename(x) === x`) và file phải có trong `uploads/`; sai → 400 `{ error: "File HTML gốc không hợp lệ hoặc không còn trong uploads/" }`.
- Không có HTML thô hoặc `finalHtml` rỗng → 400 `{ error: "Thiếu HTML để lưu mẫu" }`.
- Thành công → 200 `{ dir: "eval/cases/<tên thư mục>" }`.
- Hai lần lưu trong cùng giây trùng tên thư mục → thêm hậu tố `-2`, `-3`.

### 4.4 Xử lý ở editor

- Không có `rawHtml` lẫn `rawFile` → nút disabled, title "Chỉ lưu được mẫu vừa convert hoặc vừa nhập HTML".
- `finalHtml` (trước khi strip) còn N marker `data-autokey="unknown"` → `confirm("Còn N chỗ chưa gắn key, vẫn lưu?")`.
- Đang gửi request → nút disabled ("Đang lưu mẫu..."), bấm đôi không lưu hai mẫu.
- Lưu xong → `alert("Đã lưu mẫu: <dir>")`; lỗi → `alert("Không lưu được mẫu: <error>: <details>")` theo `error` / `details` server trả về.

## 5. Phần 2 — Eval

### 5.1 Lệnh

- `npm run eval`: chấm mọi mẫu, chỉ luật.
- `npm run eval -- --case <tên thư mục>`: một mẫu.
- `npm run eval -- --ai`: in ước tính rồi dừng. Ước tính gồm: tổng số chỗ trống (`detectBlanks`), số lần gọi (`ceil(blanks / 30)` mỗi mẫu), chi phí theo giá Sonnet 5.5 ($2 / $10 mỗi 1M token input / output; input ≈ (độ dài system prompt + JSON chỗ trống) / 3.5 token mỗi lần gọi, output ≈ 15 token mỗi chỗ trống).
- `npm run eval -- --ai --yes`: chạy thật.

### 5.2 Chấm một mẫu

1. `out = (await autoKey(modifyHtml(raw), { company, isAppendix, ai })).html`; `ai` là `false` trừ khi có `--ai --yes`.
2. Dòng `out`: `extractLines` trên `out`. Mỗi `{{key}}` có nguồn:
   - `rule` hoặc `ai`: nằm trong span `data-autokey="rule"` / `"ai"`;
   - `sẵn có`: không nằm trong marker nào.
   Sau đó đọc text dòng đã qua `stripAutoKeyMarks`.
3. Dòng `final`: `extractLines(parse(final))`. Không chạy lại `modifyHtml`, vì `final` đã qua bước này lúc convert.
4. Khung chữ của một dòng: `normalize(text)` rồi bỏ `{{\w+}}`, `[?]`, chuỗi `.` / `…` / `_` / `-` dài từ 2 ký tự, gộp khoảng trắng.
5. Gióng dòng: quy hoạch động kiểu diff trên hai danh sách dòng. Hai dòng chỉ được ghép khi `dice(khung A, khung B) >= 0.8` (Dice trên bigram ký tự; hai khung rỗng thì chỉ ghép khi cả hai cùng có key). Mục tiêu: tối đa tổng độ giống của các cặp, giữ thứ tự.
6. Trên mỗi cặp dòng: LCS hai danh sách key.
   - phần chung: **đúng**;
   - phần còn lại ghép theo thứ tự: **sai** (key mong đợi ≠ key thực tế);
   - dư bên `final`: **thiếu**; dư bên `out`: **thừa**.
7. Dòng không ghép được mà có key: **không so được** (đếm riêng, không vào điểm).

Nguồn của lỗi **thiếu** là `null`; của **đúng / sai / thừa** là nguồn của key bên `out`.

### 5.3 Chỉ số

- `precision = đúng / (đúng + sai + thừa)`; `recall = đúng / (đúng + sai + thiếu)`; mẫu số 0 thì ghi `null`.
- Tính cho từng mẫu, tổng, và theo nguồn (`rule`, `ai`, `sẵn có`). Recall theo nguồn không có nghĩa (thiếu không có nguồn) nên chỉ báo precision theo nguồn.

### 5.4 Đầu ra

- Bảng console: mỗi mẫu một dòng (đúng / sai / thiếu / thừa / không so được / precision / recall), dòng tổng, và mức thay đổi precision / recall tổng so với báo cáo eval gần nhất trong `eval/reports/`.
- `eval/reports/eval-<YYYYMMDD-HHmmss>.json`: `{ mode: "rules" | "ai", totals, cases: [{ name, company, counts, precision, recall, errors: [{ type, expected, actual, source, label, finalLine, outLine }] }] }`. `label` là nhãn đứng trước vị trí key bên `final` (xem §6.1), rỗng nếu không có.
- Không có mẫu nào → in "Chưa có mẫu trong eval/cases/" và thoát 0.
- Exit code luôn 0, trừ lỗi đọc file / tham số sai (1).

## 6. Phần 3 — Rút luật

### 6.1 Nhãn

`labelOf(prefix)` (`src/lib/autoKey/eval/label.ts`) trả **đúng chuỗi nhãn mà runtime đem so với `pattern`**, không cắt số từ:

- bỏ đuôi (khoảng trắng, `:`, chuỗi chấm / `[…]`);
- chỉ giữ phần sau `:` hoặc `}}` gần nhất (không lấy chữ của trường trước), bỏ chỗ trống còn sót;
- rồi `labelName` (`src/lib/autoKey/normalize.ts`): `normalize` và bỏ số mục. `rules.ts` dùng chung hàm này, nên nhãn eval và nhãn runtime không lệch nhau.

Ví dụ "Địa chỉ thường trú của người lao động: ……" → `dia chi thuong tru cua nguoi lao dong` (không phải 4 từ cuối `cua nguoi lao dong`, vốn làm luật mới không bao giờ khớp dòng gốc mà lại khớp nhầm "Của người lao động: ……").

Golden test (`tests/helpers/pipeline.ts`) vẫn giữ `labelBefore` 4 từ riêng của nó.

### 6.2 Phân loại đề xuất

`npm run keys:mine` chạy eval chỉ-luật (cùng code §5) rồi xét các lỗi **thiếu** và **sai** có nhãn khác rỗng. Gom theo `(nhãn, key mong đợi, company)`. Mỗi nhóm thuộc đúng một loại, xét theo thứ tự:

1. **Mâu thuẫn**: cùng nhãn nhưng có nhóm khác với key khác; hoặc một mục `labels` hiện có khớp nhãn nhưng trỏ sang key khác.
2. **Luật có mà không bắt**: một mục `labels` khớp nhãn và trỏ đúng key (hoặc, với phụ cấp, `findKeyByStrippedName` đã trả đúng key).
3. **Phụ cấp**: key là `Insal_Contract_Value_*`. Đề xuất `allowanceSynonyms[company][nhãn đã stripAllowanceNoise] = tên key` (lấy từ `getTemplateKeys(company)`).
4. **Key một công ty**: key không có trong bộ key của công ty còn lại.
5. **Rủi ro**: nhãn chỉ có 1 từ; hoặc trong các mẫu `final` có dòng mà nhãn này đứng ngay trước `:` nhưng sau đó không có key.
6. **Áp dụng**: còn lại. Đề xuất thêm `^<nhãn đã escape regex>$` vào `labels`.

Cờ `--min N` (mặc định 1): nhóm có ít hơn N lần gặp bị bỏ khỏi **Áp dụng** / **Phụ cấp** và xếp vào **Rủi ro**.

### 6.3 `--apply`

1. Giữ nội dung gốc của `key_rules.json`.
2. Ghi đề xuất **Áp dụng** và **Phụ cấp**:
   - **Áp dụng**: nhánh `^nhãn$` đã có trong một mục cùng key → bỏ qua (cùng nhãn đề xuất cho cả hai công ty chỉ thêm một lần); có mục `labels` cùng key → nối `|^nhãn$` vào `pattern` của mục đầu tiên; chưa có → thêm mục `{ "pattern": "^nhãn$", "key": key }` vào cuối.
   - **Phụ cấp**: thêm cặp vào `allowanceSynonyms[company]`.
   - Ghi `JSON.stringify(rules, null, 2) + "\n"`, giữ thứ tự sẵn có.
3. Kiểm tra lại: nội dung mới được ghi ra **file tạm** (`os.tmpdir()`), không ghi file luật thật. Process con chạy `validateRules` + eval trên file tạm (qua `AUTOKEY_RULES_PATH`). Lỗi → in lỗi, thoát 1, file thật giữ nguyên.
4. Precision tổng giảm (hơn 0.001) → thử bỏ từng đề xuất một (cũng trên file tạm) để tìm đề xuất làm giảm, in ra; file thật giữ nguyên. Ngược lại ghi file luật thật **một lần** và in điểm trước / sau. File tạm luôn bị xoá (`finally`).

Eval chạy trong process con (`tsx scripts/eval-autokey.ts --json`) vì `config.ts` nạp luật lúc import. Nhờ dùng file tạm, `--apply` bị ngắt giữa chừng không để lại luật chưa kiểm tra trong `key_rules.json`.

`--rules <path>` chỉ để khẳng định file luật: nếu nó khác file process cha đã nạp (`AUTOKEY_RULES_PATH` hoặc `key_rules.json` mặc định) → báo lỗi, thoát 1 (tránh "trước" và "sau" tính trên hai bộ luật khác nhau).

### 6.4 Đầu ra

Console theo từng nhóm (mỗi đề xuất: nhãn → key, company, số lần gặp, tên mẫu, một dòng ví dụ). Lưu cùng nội dung ra `eval/reports/mine-<YYYYMMDD-HHmmss>.md`.

## 7. Cấu trúc file

```
eval/                         # git-ignore cases/ và reports/
src/lib/autoKey/eval/
  label.ts                    # labelOf, colonLabels (nhãn đầy đủ, dùng labelName của runtime)
  skeleton.ts                 # lineSkeleton, dice
  align.ts                    # alignLines
  score.ts                    # keyOccurrences, scoreCase, totals
  mine.ts                     # classifySuggestions, applySuggestions (thuần, nhận/trả object rules)
  cases.ts                    # loadCases, saveCase (fs; chỉ script + route)
src/app/api/eval-case/route.ts
scripts/eval-autokey.ts       # npm run eval
scripts/mine-rules.ts         # npm run keys:mine
```

## 8. Kiểm thử

Vitest, HTML tổng hợp (không dùng mẫu thật):

- `skeleton`: bỏ key, chấm, `[?]`; dice của hai chuỗi giống / khác.
- `align`: dòng bị sửa vài chữ vẫn ghép; dòng bị chèn / xoá không làm lệch các dòng sau; dòng khác hẳn không ghép.
- `score`: đủ các loại đúng / sai / thiếu / thừa / không so được; nguồn `rule` / `ai` / `sẵn có`; precision / recall và trường hợp mẫu số 0.
- `mine`: mỗi loại trong §6.2 có ít nhất một ca; escape regex (`/`, `(`, `.`); nối vào mục `labels` có sẵn; thêm mục mới; `allowanceSynonyms`.
- Route `eval-case`: 400 khi thiếu company / HTML; ghi đủ 3 file vào thư mục tạm (cấu hình được qua biến môi trường `EVAL_CASES_DIR`, test dùng thư mục tạm).
- `labelKeyPairs` trong golden test vẫn chạy sau khi chuyển `labelBefore`.

Kiểm tra tay: convert một file, sửa vài key, bấm lưu mẫu, chạy `npm run eval` và `npm run keys:mine`.

## 9. Ngoài phạm vi

- Đưa ví dụ mẫu (few-shot) vào prompt AI.
- Tự động chạy cải tiến prompt / luật bằng Claude (hill-climb).
- Đề xuất luật ngữ cảnh (`contextRules`) và `mergeFields`.
- Giao diện xem báo cáo eval trong app.
