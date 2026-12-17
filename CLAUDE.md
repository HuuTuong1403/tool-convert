# CLAUDE.md

Hướng dẫn cho Claude Code khi làm việc trong repo này.

## Ngôn ngữ

- **Luôn phản hồi bằng tiếng Việt**: câu trả lời, giải thích, spec, plan và tóm tắt.
- Tên biến, hàm, file và commit message có thể dùng tiếng Anh. Comment trong code ưu tiên tiếng Việt, theo đúng style hiện tại của codebase.

## Project Overview

**tool-convert** là công cụ nội bộ chuyển file Word (`.docx` / `.doc`) sang HTML, rồi dùng HTML đó làm **template hợp đồng / phụ lục lao động**. Template này có các key dạng `{{Emp_...}}` và `{{Insal_...}}`.

Luồng chính:

1. **Upload**: `POST /api/upload` lưu file vào `uploads/` với tên dạng `<timestamp>-<tên gốc>`.
2. **Convert**: `POST /api/convert` đẩy file lên GroupDocs Conversion Cloud, convert sang HTML, tải kết quả về, lưu một bản trong `uploads/`, xoá file trên cloud, rồi chạy `processHtml` (`modifyHtml` → `autoKey` → `formatHtml`; `autoKey` lỗi thì quay về HTML của `modifyHtml`). Body nhận thêm `isAppendix` và `company` (`"acacy"` | `"spiral"`, bắt buộc).
3. **Nhập HTML trực tiếp** (luồng thay thế): `POST /api/format-html` chạy `processHtml` trên HTML người dùng dán vào (cũng nhận `isAppendix` và `company` bắt buộc). Với `{ formatOnly: true }` route chỉ chạy `formatHtml`, dùng cho HTML lấy từ preview khi tải xuống / copy.
4. **Chỉnh sửa**: `HTMLEditor` cho phép xem preview / source, sửa trực tiếp trên preview (contentEditable), căn chỉnh vị trí, kích thước, border, merge span, chèn key template bằng chuột phải, rồi tải xuống hoặc copy HTML.

Tech stack:

- Next.js 15.4 (App Router), React 19, TypeScript (strict)
- Tailwind CSS v4 (`@tailwindcss/postcss`) và shadcn/ui (style `new-york`, icon `lucide-react`)
- `groupdocs-conversion-cloud` (convert), `node-html-parser` + `pretty` (xử lý HTML phía server), `xlsx`
- Alias import: `@/*` → `src/*`

Lệnh:

```bash
npm run dev     # dev server
npm run build   # build production
npm run lint    # next lint (eslint next/core-web-vitals + next/typescript)
npm test        # vitest run (test trong tests/, hàm DOM dùng jsdom)
npm run eval    # chấm điểm tự gắn key trên mẫu đã lưu (--case, --ai [--yes], --json)
npm run keys:mine # đề xuất luật từ mẫu đã chấm (--min N, --apply)
```

Cấu hình môi trường: `.env.local` cần `GROUPDOCS_CLIENT_ID` và `GROUPDOCS_CLIENT_SECRET` (xem `SETUP_API.md`). Tự gắn key bằng AI cần thêm `ANTHROPIC_API_KEY`; đặt `AUTOKEY_AI_ENABLED=false` để tắt AI (mặc định `true`, thiếu một trong hai thì chỉ chạy luật, `aiStatus: "disabled"`). Không commit `.env*`.

Lưu ý quan trọng:

- `modifyHtml` (`src/lib/modifyHtml.ts`) gắn chặt với output Aspose/GroupDocs:
  - class `.awpage` và đơn vị `pt`;
  - chuẩn hoá trang A4 dọc/ngang (landscape dùng `@page rotate`);
  - xoá `@font-face`, style `clip:`, và `span`/`a` rỗng;
  - tự bọc `{{...}}` quanh các từ dạng `Emp*_*` / `Insal*_*`.

  Khi sửa file này, cần test với file thật trong `uploads/`.
- `modifyHtml.ts`, `autoKey/index.ts`, `autoKey/pipeline.ts` và `autoKey/aiSuggest.ts` chỉ dùng phía server (route handler). Client chỉ được import `autoKey/types`, `autoKey/strip` (editor dùng `stripAutoKeyMarks` khi xuất HTML) và `autoKey/normalize`.
- Tự gắn key (`src/lib/autoKey/`): luật nằm ở `key_rules.json`, AI (`claude-sonnet-5-5`, gọi theo nhóm 30 chỗ trống, tắt thinking bằng `between_tools`) chỉ xử lý phần luật chưa nhận diện được. Convert không bao giờ thất bại vì `autoKey`: lỗi nào cũng quay về HTML của `modifyHtml`. Span được đánh dấu `data-autokey="rule|ai|unknown"` và phải bị gỡ khi xuất.
- Chấm điểm tự gắn key (`src/lib/autoKey/eval/`: `cases.ts` lưu / nạp mẫu, `score.ts` chấm, `mine.ts` phân loại đề xuất luật, `applyCheck.ts` áp dụng có kiểm tra precision, `cost.ts` ước tính chi phí AI): nút lưu mẫu trong `HTMLEditor` gọi route `/api/eval-case`, ghi cặp raw / final vào `eval/cases/`; báo cáo vào `eval/reports/`. Thư mục `eval/` bị git-ignore (chứa tài liệu khách hàng), không commit. `npm run keys:mine --apply` chấm luật mới trên file tạm và chỉ ghi `key_rules.json` khi eval chạy được và precision không giảm quá 0.001. Biến `AUTOKEY_RULES_PATH` (đọc trong `config.ts`) chỉ dùng cho script / test để trỏ tới file luật khác, không đặt khi chạy app; cờ `--rules <path>` của `keys:mine` phải trùng file đó (nếu khác thì thoát 1). Nút lưu mẫu gửi `rawFile` (tên file HTML thô `/api/convert` đã lưu trong `uploads/`, route chỉ nhận tên file trần) hoặc `rawHtml` (luồng dán HTML); convert / format-html không trả lại HTML thô.
- Key template theo từng công ty (`acacy` | `spiral`): `keys/<company>.json` (mảng `{ code, name }`) sinh từ `Key_Acacy.xlsx` / `Key_Spiral.xlsx` bằng `npm run keys:build` (`scripts/build-keys.mjs`). Muốn đổi key thì sửa file Excel rồi chạy lại lệnh này. Lấy danh sách qua `getTemplateKeys(company)` trong `src/lib/keyTemplate.ts` (cùng `COMPANIES`, `Company`, `COMPANY_LABELS`, `isCompany`). `KEY_TEMPLATE` trong `src/lib/utils.ts` là bản cũ, hiện không còn chỗ nào dùng.
- `/api/convert` và `/api/format-html` **bắt buộc** có `company`, thiếu hoặc sai thì trả 400 `{ error: "Vui lòng chọn công ty (acacy | spiral)" }` (riêng `formatOnly: true` không cần). `processHtml(raw, { isAppendix, company })`; `allowanceSynonyms` trong `key_rules.json` chia theo công ty. UI: `CompanySelect` (bắt buộc chọn, không có mặc định) và checkbox phụ lục chỉ hiện sau khi upload; ở chế độ HTML, nút gửi bị khoá đến khi chọn công ty.
- Đơn vị: 1px = 0.75pt (`pxToPt` trong `src/lib/editorDom.ts`).

## Key Documents

| Tài liệu | Nội dung |
| --- | --- |
| `README.md` | Giới thiệu tính năng, cài đặt, cách chạy |
| `SETUP_API.md` | Hướng dẫn lấy credentials GroupDocs Cloud, giới hạn free plan, troubleshooting |
| `keys/<company>.json` / `Key_Acacy.xlsx` / `Key_Spiral.xlsx` | Danh sách key template theo công ty (`code` → `name`), sinh bằng `npm run keys:build` |
| `key_rules.json` | Luật tự gắn key (nhãn → key), dùng bởi `src/lib/autoKey/rules.ts` |
| `docs/superpowers/specs/2026-12-17-auto-key-design.md` | Spec tự gắn key và sửa lỗi editor (§11) |
| `docs/superpowers/plans/2026-12-17-auto-key.md` | Plan triển khai tự gắn key |
| `docs/superpowers/specs/2026-12-17-company-keys-toolbar-design.md` | Spec bộ key theo công ty và thay đổi toolbar |
| `docs/superpowers/plans/2026-12-17-company-keys-toolbar.md` | Plan triển khai bộ key theo công ty và toolbar |
| `docs/superpowers/specs/2026-12-17-autokey-eval-mining-design.md` | Spec chấm điểm tự gắn key và đề xuất luật |
| `docs/superpowers/plans/2026-12-17-autokey-eval-mining.md` | Plan triển khai chấm điểm và đề xuất luật |
| `docs/superpowers/specs/` | **Spec / design** tạo bởi superpowers (brainstorming) |
| `docs/superpowers/plans/` | **Implementation plan** tạo bởi superpowers (writing-plans) |
| `.agents/skills/`, `.claude/skills/` | Skill dùng cho dự án: `frontend-design`, `vercel-react-best-practices` |

Quy ước:

- Mọi spec và plan sinh ra từ các skill superpowers phải lưu vào `docs/superpowers/` (spec vào `specs/`, plan vào `plans/`). Đặt tên file theo dạng `YYYY-MM-DD-<chu-de>.md` và viết bằng tiếng Việt.
- Trước khi làm một tính năng lớn, kiểm tra `docs/superpowers/` xem đã có spec hoặc plan liên quan chưa.

## Frontend Layer Structure

```
src/
├── app/                        # Next.js App Router
│   ├── layout.tsx              # Root layout (font Geist, globals.css)
│   ├── page.tsx                # Trang duy nhất ("use client"): điều phối luồng
│   │                           #   chọn mode file/html → upload → convert → editor,
│   │                           #   giữ state chung (uploadedFile, htmlData, alert)
│   ├── globals.css             # Chỉ có @import "tailwindcss"
│   └── api/                    # Route handlers (server, Node runtime)
│       ├── upload/route.ts     # Nhận FormData, lưu vào uploads/
│       ├── convert/route.ts    # GroupDocs Cloud: upload → convert → download → processHtml
│       └── format-html/route.ts# processHtml cho HTML nhập tay (isAppendix); company bắt buộc (trừ formatOnly); formatOnly chỉ format
├── components/                 # Feature components (đều là client components)
│   ├── FileUpload.tsx          # Drag & drop / chọn file .doc(x), gọi /api/upload
│   ├── ConversionHandler.tsx   # Nút convert, gọi /api/convert (gửi kèm company)
│   ├── HTMLEditor.tsx          # Editor chính (~1600 dòng): preview/source, sửa trực tiếp,
│   │                           #   toolbar căn chỉnh, kích thước, border, merge span, chèn key
│   ├── CompanySelect.tsx       # Chọn công ty (acacy | spiral), bắt buộc trước khi convert
│   ├── HoldButton.tsx          # Nút giữ chuột để lặp (dùng cho nút ± di chuyển / độ rộng)
│   ├── AutoKeyBar.tsx          # Thanh tóm tắt kết quả tự gắn key, ẩn/hiện đánh dấu
│   ├── KeyContextMenu.tsx      # Menu chuột phải để tìm và chèn {{key}} vào preview
│   └── ui/                     # Primitive shadcn/ui: button, card, input, textarea
└── lib/                        # Logic thuần, không chứa UI
    ├── utils.ts                # cn() (clsx + tailwind-merge), KEY_TEMPLATE (cũ, không dùng)
    ├── modifyHtml.ts           # Hậu xử lý HTML từ GroupDocs (chỉ chạy phía server)
    ├── editorDom.ts            # Helper DOM cho HTMLEditor: tìm element đích, token {{...}},
    │                           #   caret/range, các dòng đang chọn, pxToPt, gộp span
    │                           #   (mergeSpanTexts), xoá qua ranh giới span, normalizeEditedLine
    ├── cleanHtml.ts            # Hàm thuần: làm sạch HTML sau modifyHtml (bỏ transform, border trang...)
    ├── formatHtml.ts           # Format HTML bằng `pretty` (server, route format-html)
    ├── autoKey/                # Pipeline tự gắn key:
    │                           #   index.ts (autoKey), pipeline.ts (processHtml), config.ts,
    │                           #   lines.ts, types.ts, rules.ts, detectBlanks.ts,
    │                           #   aiSuggest.ts (Anthropic), appendix.ts, apply.ts,
    │                           #   strip.ts, normalize.ts
    ├── holdRepeat.ts           # Logic lặp khi giữ chuột cho HoldButton
    └── keyTemplate.ts          # COMPANIES, isCompany, getTemplateKeys(company) từ keys/<company>.json
```

Quy ước phân lớp:

- **`app/page.tsx`** chỉ điều phối luồng và giữ state. Component con nhận dữ liệu qua props và báo kết quả qua callback (`onUploadSuccess`, `onConversionSuccess`, `onSave`, `onDelete`...).
- **`components/`** là UI theo tính năng. Component gọi API trực tiếp bằng `fetch("/api/...")`; repo không có lớp service hay hook riêng (alias `@/hooks` đã khai báo trong `components.json` nhưng chưa có thư mục).
- **`components/ui/`** chỉ chứa primitive shadcn. Thêm primitive mới bằng shadcn CLI theo `components.json`, không đặt logic nghiệp vụ ở đây.
- **`lib/`** chứa hàm thuần và helper DOM. Logic DOM mới của editor nên đặt ở `editorDom.ts` để `HTMLEditor.tsx` không phình thêm. `modifyHtml.ts` dùng `node-html-parser`, nên chỉ import nó trong route handler.
- **Preview trong `HTMLEditor`** đồng bộ `innerHTML` bằng `useEffect` thay vì `dangerouslySetInnerHTML`. Lý do: React 19 so sánh prop đó theo reference, nên mỗi lần re-render sẽ ghi đè DOM và làm mất phần đang sửa. Khi đang sửa trực tiếp, DOM của preview là nguồn dữ liệu mới nhất (`getLatestHtml`). Các nút toolbar dùng `onMouseDown={keepSelection}` để không làm mất selection.
- Text hiển thị cho người dùng viết bằng tiếng Việt.
- Style dùng Tailwind utility và `cn()`; biến thể component dùng `class-variance-authority`.
- Khi viết hoặc refactor React/Next, tham khảo skill `vercel-react-best-practices`. Khi làm UI mới, tham khảo skill `frontend-design`.
