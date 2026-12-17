import { describe, expect, it } from "vitest";
import { parse } from "node-html-parser";
import { extractLines } from "@/lib/autoKey/lines";
import { runRules } from "@/lib/autoKey/rules";

const keysOf = (html: string) =>
  runRules(extractLines(parse(html)), "acacy").map((r) => [r.original, r.key, r.source, r.mode]);
const L = (s: string) => `<div class="awdiv"><span class="awspan">${s}</span></div>`;
const allow = (name: string, val: string) =>
  `<div class="awdiv"><span class="awspan">${name}</span><span class="awspan">:</span><span class="awspan">${val}</span><span class="awspan">đồng/số ngày công chuẩn của tháng;</span></div>`;

describe("runRules: merge field", () => {
  it("tra mergeFields", () => {
    expect(keysOf(L("Số: «Số_hợp_đồng»"))).toContainEqual(["«Số_hợp_đồng»", "Insal_Sign", "rule", "replace"]);
    for (const [f, k] of [
      ["«Loại_hợp_đồng_Tên»", "Insal_Kind"],
      ["«Ngày_hiệu_lực_»", "Insal_Apply_Date"],
      ["«Ngày_hết_hạn»", "Insal_End_Date"],
      ["«Nơi_làm_việc_Tên»", "Insal_WorkingLocation"],
      ["«Chức_vụ_Tên»", "Insal_Position"],
      ["«Lương_HĐLĐ»", "Insal_Contract_Salary"],
      ["«Nhân_viên_Tên»", "Emp_Name"],
      ["«Phụ_cấp_HĐLĐ_Meal_Allowance_month»", "Insal_Contract_Value_1"],
      ["« Phone_Allowance»", "Insal_Contract_Value_2"],
      ["«Phụ_cấp_HĐLĐ_Phone_Allowance»", "Insal_Contract_Value_2"],
    ])
      expect(keysOf(L(f))[0][1]).toBe(k);
  });

  it("field lạ thành unknown", () => {
    expect(keysOf(L("«Truong_La»"))[0]).toEqual(["«Truong_La»", null, "unknown", "replace"]);
  });

  it("field giữa câu trong cùng span: chỉ thay cụm «…»", () => {
    const r = runRules(extractLines(parse(L("Tại «Nơi_làm_việc_Tên» hoặc Hai Bên đồng ý"))), "acacy")[0];
    expect([r.start, r.end]).toEqual([4, 4 + "«Nơi_làm_việc_Tên»".length]);
  });

  it("bỏ qua token {{…}} sẵn có và vùng data-autokey", () => {
    expect(keysOf(L("{{Insal_Sign}} «Số_hợp_đồng»")).length).toBe(1);
    expect(
      keysOf(`<div class="awdiv"><span data-autokey="rule">«Số_hợp_đồng»</span><span> «Lương_HĐLĐ»</span></div>`).length,
    ).toBe(1);
  });
});

describe("runRules: phụ cấp", () => {
  it("chỗ trống dạng chấm và […]", () => {
    expect(keysOf(allow("•Tiền xăng xe", "……"))[0][1]).toBe("Insal_Contract_Value_14");
    expect(keysOf(allow("Tiền ăn giữa ca", "[…]"))[0][1]).toBe("Insal_Contract_Value_1");
  });
  it("nhiều phụ cấp thì unknown", () => {
    expect(keysOf(allow("Tiền xăng xe, điện thoại", "……"))[0][2]).toBe("unknown");
  });
  it("«field» layer 1 đã nhận thì giữ nguyên", () => {
    const r = keysOf(allow("Tiền xăng xe", "«Phụ_cấp_HĐLĐ_Phone_Allowance»"));
    expect(r.length).toBe(1);
    expect(r[0][1]).toBe("Insal_Contract_Value_2");
  });
  it("«field» layer 1 để unknown thì phụ cấp nhận", () => {
    const r = keysOf(allow("Tiền xăng xe", "«Cái_gì_đó»"));
    expect(r).toEqual([["«Cái_gì_đó»", "Insal_Contract_Value_14", "rule", "replace"]]);
  });
  it("chỗ trống rỗng thì chèn thêm", () => {
    expect(keysOf(allow("Tiền ăn giữa ca", ""))[0]).toEqual(["", "Insal_Contract_Value_1", "rule", "append"]);
  });
});

describe("runRules: merge field không có trong mergeFields", () => {
  it("tên field khớp luật nhãn", () => {
    expect(keysOf(L("1. Tên tôi là: «Họ_và_tên» Quốc tịch: Việt Nam"))[0]).toEqual([
      "«Họ_và_tên»",
      "Emp_Name",
      "rule",
      "replace",
    ]);
  });
  it("tên field lạ nhưng nhãn trước dấu ':' khớp luật", () => {
    expect(keysOf(L("Giới tính: «GT_xyz»"))[0]).toEqual(["«GT_xyz»", "Emp_Sex", "rule", "replace"]);
  });
  it("cả field lẫn nhãn đều lạ thì vẫn unknown", () => {
    expect(keysOf(L("Ghi chú: «Field_lạ_abc»"))[0][2]).toBe("unknown");
  });
});

describe("runRules: merge field — nhãn trước ':' thắng tên field", () => {
  it("Địa chỉ cư trú: «Địa_chỉ_tạm_trú» → Emp_PerAddress", () => {
    expect(keysOf(L("4. Địa chỉ cư trú: «Địa_chỉ_tạm_trú»."))[0][1]).toBe("Emp_PerAddress");
  });
  it("không có nhãn trước thì dùng tên field", () => {
    expect(keysOf(L("«Họ_và_tên»"))[0][1]).toBe("Emp_Name");
  });
});
