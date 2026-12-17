// Xoá dấu đánh dấu autoKey khi export. Chỉ dùng regex, không import thư viện
// để chạy được trên client (HTMLEditor).
const MARK_OPEN = `<span\\s+data-autokey="[^"]*"(?:\\s+data-autokey-src="[^"]*")?\\s*>`;

// Chỗ trống chưa nhận diện: "[?]" bị xoá hẳn.
const UNKNOWN_PLACEHOLDER = new RegExp(`${MARK_OPEN}\\[\\?\\]</span>`, "g");
// Các marker còn lại chỉ chứa text (đã escape), không có thẻ lồng: giữ nội dung.
const MARK_WITH_TEXT = new RegExp(`${MARK_OPEN}([^<]*)</span>`, "g");

export function stripAutoKeyMarks(html: string): string {
  return html.replace(UNKNOWN_PLACEHOLDER, "").replace(MARK_WITH_TEXT, "$1");
}
