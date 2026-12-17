import { describe, expect, it } from "vitest";
import { normalize } from "@/lib/autoKey/normalize";

describe("normalize", () => {
  it("chuẩn hoá nhãn tiếng Việt", () => {
    expect(normalize("Ngày sinh")).toBe("ngay sinh");
    expect(normalize("ĐỊA CHỈ Thường Trú ")).toBe("dia chi thuong tru");
    expect(normalize("• Tiền ăn giữa ca")).toBe("tien an giua ca");
    expect(normalize("Phụ_cấp_HĐLĐ_Phone_Allowance")).toBe("phu cap hdld phone allowance");
    expect(normalize("Ông/Bà")).toBe("ong/ba");
    expect(normalize("  - 3.1.2  Mức   lương ")).toBe("3.1.2 muc luong"); // không bỏ số mục, chỉ bỏ ký tự đầu dòng
    expect(normalize("Meal Allowance (month)")).toBe("meal allowance (month)");
  });
});

describe("normalize — ký tự bullet Private Use của Word", () => {
  it("bỏ ký tự U+E000–U+F8FF (vd. bullet Wingdings U+F0A7)", () => {
    expect(normalize("\uF0A7Sinh ngày")).toBe("sinh ngay");
    expect(normalize("\uF0A7 Địa chỉ thường trú")).toBe("dia chi thuong tru");
    expect(normalize("Họ\uF0B7tên")).toBe("ho ten");
  });
});
