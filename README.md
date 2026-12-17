# DOCX to HTML Converter Tool

Tool chuyển đổi file Word (.docx) sang HTML sử dụng GroupDocs Cloud API với giao diện đẹp, hỗ trợ xem, chỉnh sửa và tải xuống kết quả HTML.

## Tính năng

- 🔄 **Chuyển đổi DOCX sang HTML** sử dụng GroupDocs.Conversion
- 📁 **Upload file** với drag & drop hoặc click để chọn
- 👀 **Xem trước HTML** với 2 chế độ: Preview và Source code
- ✏️ **Chỉnh sửa HTML** trực tiếp trên giao diện
- 💾 **Tải xuống** file HTML đã chuyển đổi
- 📋 **Copy** HTML source code ra clipboard
- 🔑 **Tự gắn key template**: nhận diện nhãn và chỗ trống trong hợp đồng rồi chèn `{{Emp_...}}` / `{{Insal_...}}` bằng luật (`key_rules.json`), AI chỉ hỗ trợ phần còn lại. Chữ gốc và vị trí span được giữ nguyên; key tự gắn được tô màu (luật / AI / chưa nhận diện) và có thanh tóm tắt, tắt hiện đánh dấu được. Đánh dấu không có trong HTML tải xuống
- 📎 **Checkbox "Phụ lục"**: chọn khi file là phụ lục để áp quy tắc key `_New` (xem spec §4.6)
- 🛠️ **Sửa lỗi editor**: gộp span chỉ còn một khoảng trắng; Backspace/Delete qua ranh giới span không làm dòng rớt xuống
- 🗑️ **Xóa** kết quả để bắt đầu lại
- 🎨 **Giao diện đẹp** với ShadcnUI và Tailwind CSS

## Yêu cầu hệ thống

- Node.js 18+
- npm hoặc yarn

## Cài đặt

1. Clone dự án:

```bash
git clone <repository-url>
cd tool-convert
```

2. Cài đặt dependencies:

```bash
npm install
```

3. **Cấu hình GroupDocs Cloud API:**

   - Truy cập [GroupDocs Dashboard](https://dashboard.groupdocs.cloud)
   - Tạo tài khoản miễn phí hoặc đăng nhập
   - Tạo Application mới để nhận Client ID và Client Secret
   - Tạo file `.env.local` trong thư mục gốc:

   ```bash
   GROUPDOCS_CLIENT_ID=your-client-id-here
   GROUPDOCS_CLIENT_SECRET=your-client-secret-here
   ```

4. Chạy development server:

```bash
npm run dev
```

   Để dùng AI hỗ trợ tự gắn key, thêm vào `.env.local`:

   ```bash
   ANTHROPIC_API_KEY=your-anthropic-key
   AUTOKEY_AI_ENABLED=true   # đặt false để tắt AI, chỉ chạy luật
   ```

5. Mở trình duyệt và truy cập `http://localhost:3000`

6. Chạy test: `npm test`

## Cách sử dụng

### Bước 1: Upload File DOCX

- Kéo thả file .docx vào vùng upload hoặc click "Chọn file"
- Hỗ trợ file .docx và .doc (tối đa 10MB)
- Sau khi upload thành công, file sẽ được lưu trong thư mục `uploads/`

### Bước 2: Chuyển đổi sang HTML

- Chọn **công ty** (Acacy hoặc Spiral). Bước này bắt buộc, không có mặc định; mỗi công ty dùng bộ key template riêng
- Tick "Phụ lục" nếu file là phụ lục
- Click nút "Chuyển đổi sang HTML"
- Quá trình chuyển đổi sử dụng GroupDocs.Conversion API
- Thời gian chuyển đổi phụ thuộc vào kích thước file

### Bước 3: Xem và chỉnh sửa HTML

- **Preview Mode**: Xem kết quả HTML được render
- **Source Mode**: Xem và chỉnh sửa HTML source code
- **Chỉnh sửa**: Click "Chỉnh sửa" để modify HTML content
- **Download**: Tải xuống file HTML
- **Copy**: Copy HTML source code ra clipboard
- **Xóa**: Xóa kết quả để bắt đầu lại

## Cấu trúc dự án

```
tool-convert/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── upload/route.ts    # API upload file
│   │   │   └── convert/route.ts   # API chuyển đổi
│   │   ├── page.tsx               # Trang chính
│   │   └── layout.tsx             # Layout chung
│   ├── components/
│   │   ├── ui/                    # ShadcnUI components
│   │   ├── FileUpload.tsx         # Component upload file
│   │   ├── ConversionHandler.tsx  # Component xử lý conversion
│   │   └── HTMLEditor.tsx         # Component editor HTML
│   └── lib/
│       └── utils.ts               # Utility functions
├── uploads/                       # Thư mục chứa files upload
├── package.json
└── README.md
```

## API Endpoints

### POST /api/upload

Upload file DOCX lên server

- **Body**: FormData với field `file`
- **Response**: `{ filename, originalName, filepath }`

### POST /api/convert

Chuyển đổi DOCX sang HTML

- **Body**: `{ filename, company, isAppendix? }` (`company`: `acacy` | `spiral`, bắt buộc, thiếu thì trả 400)
- **Response**: `{ htmlContent, outputFilename }`

## Cập nhật bộ key template

Key theo công ty nằm ở `keys/acacy.json` và `keys/spiral.json`, sinh từ `Key_Acacy.xlsx` / `Key_Spiral.xlsx`. Để cập nhật: sửa file Excel rồi chạy

```bash
npm run keys:build
```

## Chấm điểm auto-key

1. Trong editor, sau khi sửa xong template, bấm nút lưu mẫu để lưu cặp HTML gốc / HTML đã sửa vào `eval/cases/`.
2. `npm run eval` chấm điểm tự gắn key (chỉ luật) trên các mẫu, in precision / recall và ghi báo cáo vào `eval/reports/`. Thêm `--ai --yes` để chấm cả AI (cần `ANTHROPIC_API_KEY`).
3. `npm run keys:mine` đề xuất luật mới từ các lỗi đã chấm; thêm `--apply` để ghi vào `key_rules.json` (luật mới được chấm trước trên file tạm; chỉ ghi khi eval chạy được và precision không giảm). Xem thay đổi bằng `git diff key_rules.json`.

Thư mục `eval/` chứa tài liệu thật của khách hàng nên đã được git-ignore, không commit.

## Dependencies chính

- **Next.js 15** - React framework
- **GroupDocs.Conversion Cloud** - Cloud API chuyển đổi document
- **ShadcnUI** - UI component library
- **Tailwind CSS** - CSS framework
- **Lucide React** - Icon library

## Troubleshooting

### Lỗi GroupDocs Cloud API

- **Invalid API credentials**: Kiểm tra Client ID và Client Secret trong file `.env.local`
- **API access forbidden**: Xác nhận tài khoản GroupDocs và subscription plan
- **API rate limit exceeded**: Đợi một lúc rồi thử lại
- **File format not supported**: Đảm bảo file là .docx hoặc .doc
- Xem log console để biết chi tiết lỗi

### Lỗi Environment Variables

- Đảm bảo file `.env.local` tồn tại trong thư mục gốc
- Kiểm tra format: `GROUPDOCS_CLIENT_ID=your-id` (không có dấu cách xung quanh `=`)
- Restart development server sau khi thay đổi environment variables

### Lỗi Upload

- Kiểm tra kích thước file (max 10MB)
- Đảm bảo thư mục `uploads/` có quyền write

### Lỗi Dependencies

```bash
# Cài đặt lại dependencies
rm -rf node_modules package-lock.json
npm install
```

## Development

### Thêm tính năng mới

1. Tạo component trong `src/components/`
2. Thêm API route trong `src/app/api/`
3. Update main page `src/app/page.tsx`

### Build production

```bash
npm run build
npm start
```

## License

MIT License

## Support

Nếu gặp vấn đề, vui lòng tạo issue trên GitHub repository.
