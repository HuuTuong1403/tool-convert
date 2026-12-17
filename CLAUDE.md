# CLAUDE.md

Hướng dẫn cho Claude Code khi làm việc trong repo này.

## Ngôn ngữ

- **Luôn phản hồi bằng tiếng Việt**: câu trả lời, giải thích, spec, plan và tóm tắt.
- Tên biến, hàm, file và commit message có thể dùng tiếng Anh. Comment trong code ưu tiên tiếng Việt, theo đúng style hiện tại của codebase.

## Project Overview

**tool-convert** là công cụ nội bộ chuyển file Word (`.docx` / `.doc`) sang HTML, rồi dùng HTML đó làm **template hợp đồng / phụ lục lao động**. Template này có các key dạng `{{Emp_...}}` và `{{Insal_...}}`.

Luồng chính:

1. **Upload**: `POST /api/upload` lưu file vào `uploads/` với tên dạng `<timestamp>-<tên gốc>`.
2. **Convert**: `POST /api/convert` đẩy file lên GroupDocs Conversion Cloud, convert sang HTML, tải kết quả về, lưu một bản trong `uploads/`, xoá file trên cloud, rồi xử lý hậu kỳ bằng `modifyHtml`.
3. **Nhập HTML trực tiếp** (luồng thay thế): `POST /api/format-html` chỉ chạy `modifyHtml` trên HTML người dùng dán vào.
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
```

Repo chưa có test framework.

Cấu hình môi trường: `.env.local` cần `GROUPDOCS_CLIENT_ID` và `GROUPDOCS_CLIENT_SECRET` (xem `SETUP_API.md`). Không commit `.env*`.

Lưu ý quan trọng:

- `modifyHtml` (`src/lib/modifyHtml.ts`) gắn chặt với output Aspose/GroupDocs:
  - class `.awpage` và đơn vị `pt`;
  - chuẩn hoá trang A4 dọc/ngang (landscape dùng `@page rotate`);
  - xoá `@font-face`, style `clip:`, và `span`/`a` rỗng;
  - tự bọc `{{...}}` quanh các từ dạng `Emp*_*` / `Insal*_*`.

  Khi sửa file này, cần test với file thật trong `uploads/`.
- Danh sách key template nằm ở `key_template.json` (gốc repo, mảng `{ code, name }`), được load qua `src/lib/keyTemplate.ts`. `Key_Template.xlsx` là file nguồn của danh sách này. `KEY_TEMPLATE` trong `src/lib/utils.ts` là bản cũ, hiện không còn chỗ nào dùng.
- Đơn vị: 1px = 0.75pt (`pxToPt` trong `src/lib/editorDom.ts`).

## Key Documents

| Tài liệu | Nội dung |
| --- | --- |
| `README.md` | Giới thiệu tính năng, cài đặt, cách chạy |
| `SETUP_API.md` | Hướng dẫn lấy credentials GroupDocs Cloud, giới hạn free plan, troubleshooting |
| `key_template.json` / `Key_Template.xlsx` | Danh sách key template (`code` → `name`) dùng trong editor |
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
│       ├── convert/route.ts    # GroupDocs Cloud: upload → convert → download → modifyHtml
│       └── format-html/route.ts# Chạy modifyHtml cho HTML nhập tay
├── components/                 # Feature components (đều là client components)
│   ├── FileUpload.tsx          # Drag & drop / chọn file .doc(x), gọi /api/upload
│   ├── ConversionHandler.tsx   # Nút convert, gọi /api/convert
│   ├── HTMLEditor.tsx          # Editor chính (~1600 dòng): preview/source, sửa trực tiếp,
│   │                           #   toolbar căn chỉnh, kích thước, border, merge span, chèn key
│   ├── KeyContextMenu.tsx      # Menu chuột phải để tìm và chèn {{key}} vào preview
│   └── ui/                     # Primitive shadcn/ui: button, card, input, textarea
└── lib/                        # Logic thuần, không chứa UI
    ├── utils.ts                # cn() (clsx + tailwind-merge), KEY_TEMPLATE (cũ, không dùng)
    ├── modifyHtml.ts           # Hậu xử lý HTML từ GroupDocs (chỉ chạy phía server)
    ├── editorDom.ts            # Helper DOM cho HTMLEditor: tìm element đích, token {{...}},
    │                           #   caret/range, các dòng đang chọn, pxToPt
    └── keyTemplate.ts          # Load key_template.json → templateKeys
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
