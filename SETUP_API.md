# Hướng dẫn cấu hình GroupDocs Cloud API

## Bước 1: Tạo tài khoản GroupDocs

1. Truy cập [GroupDocs Dashboard](https://dashboard.groupdocs.cloud)
2. Click "Sign Up" để tạo tài khoản mới hoặc "Sign In" nếu đã có tài khoản
3. Xác nhận email nếu tạo tài khoản mới

## Bước 2: Tạo Application

1. Sau khi đăng nhập, vào Dashboard
2. Click vào "Applications" trong menu bên trái
3. Click "Create New Application"
4. Nhập thông tin:
   - **Name**: "DOCX to HTML Converter" (hoặc tên khác)
   - **Description**: "Tool chuyển đổi DOCX sang HTML"
5. Click "Create"

## Bước 3: Lấy API Credentials

1. Trong danh sách Applications, click vào app vừa tạo
2. Bạn sẽ thấy:
   - **Client ID**: Copy giá trị này
   - **Client Secret**: Copy giá trị này

## Bước 4: Cấu hình Environment Variables

1. Tạo file `.env.local` trong thư mục gốc của project:

```bash
GROUPDOCS_CLIENT_ID=paste-your-client-id-here
GROUPDOCS_CLIENT_SECRET=paste-your-client-secret-here
```

2. Thay thế `paste-your-client-id-here` và `paste-your-client-secret-here` bằng giá trị thực từ Dashboard

## Bước 5: Kiểm tra cấu hình

1. Restart development server:

```bash
npm run dev
```

2. Upload và convert một file DOCX để test
3. Nếu thành công, bạn sẽ thấy kết quả HTML
4. Nếu gặp lỗi, check console log để debug

## Free Plan Limits

- **150 API calls/month** - Đủ cho testing và demo
- **Maximum file size**: 10MB
- **Supported formats**: 50+ formats

## Nâng cấp Plan

Nếu cần nhiều API calls hơn:

1. Vào Dashboard → Billing
2. Chọn plan phù hợp
3. Thanh toán và nâng cấp

## Troubleshooting

### Lỗi "API credentials not configured"

- Kiểm tra file `.env.local` có tồn tại không
- Đảm bảo tên variables đúng: `GROUPDOCS_CLIENT_ID` và `GROUPDOCS_CLIENT_SECRET`
- Restart server sau khi tạo/sửa `.env.local`

### Lỗi "Invalid API credentials"

- Kiểm tra lại Client ID và Client Secret có đúng không
- Đảm bảo không có dấu cách thừa trong `.env.local`
- Copy lại credentials từ Dashboard

### Lỗi "API rate limit exceeded"

- Bạn đã dùng hết 150 calls/month của free plan
- Đợi đến tháng sau hoặc nâng cấp plan

## Support

Nếu vẫn gặp vấn đề:

- Xem [GroupDocs Documentation](https://docs.groupdocs.cloud/conversion/)
- Contact [GroupDocs Support](https://forum.groupdocs.cloud/)

## Cấu hình Claude API (tự gắn key template)

Tính năng tự gắn key `{{Emp_*}}` / `{{Insal_*}}` dùng Claude Haiku 5.5 để gợi ý key cho các chỗ trống mà bộ luật chưa nhận diện được. Bước này là tuỳ chọn: thiếu cấu hình thì chỉ dùng kết quả của luật.

Thêm vào `.env.local`:

```env
ANTHROPIC_API_KEY=your_api_key_here
AUTOKEY_AI_ENABLED=true
```

- `ANTHROPIC_API_KEY`: API key của Claude. Thiếu key thì AI bị tắt (`disabled`).
- `AUTOKEY_AI_ENABLED`: mặc định `true`. Đặt khác `true` (ví dụ `false`) để tắt AI.

Cách lấy key: tạo API key trên Claude Console (https://console.anthropic.com) rồi dán vào `.env.local` (app bắt buộc có `ANTHROPIC_API_KEY` trong môi trường).

Lưu ý: chỉ gửi các dòng có chỗ trống và một dòng trước/sau; có thể kèm thông tin bên sử dụng lao động có trong mẫu. Không commit `.env.local`.
