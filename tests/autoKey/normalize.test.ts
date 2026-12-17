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
