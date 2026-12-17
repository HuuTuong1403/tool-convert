import { describe, expect, it } from "vitest";
import { parse } from "node-html-parser";
import { extractLines } from "@/lib/autoKey/lines";
import { runRules } from "@/lib/autoKey/rules";

const doc = (...lines: string[][]) =>
  lines
    .map((spans) => `<div class="awdiv">${spans.map((s) => `<span class="awspan">${s}</span>`).join("")}</div>`)
    .join("");
const k = (html: string) => runRules(extractLines(parse(html)), "acacy").map((r) => r.key);

describe("runRules: nhãn + chỗ trống", () => {
  it("nhãn cơ bản", () => {
    expect(k(doc(["Ngày sinh", ":"]))).toEqual(["Emp_Birthday"]);
    expect(k(doc(["Giới tính:…………………………"]))).toEqual(["Emp_Sex"]);
    expect(k(doc(["Mã số thuế thu nhập cá nhân: "]))).toEqual(["Emp_TaxNumber"]);
    expect(k(doc(["Họ và tên: […]"]))).toEqual(["Emp_Name"]);
    expect(k(doc(["Số: "]))).toEqual(["Insal_Sign"]);
  });

  it("nhãn đã có giá trị thì không chèn", () => {
    expect(k(doc(["Ông/Bà:", "Quốc tịch: Việt Nam"]))).toEqual(["Emp_Name"]);
    expect(k(doc(["Giới tính: Nam"]))).toEqual([]);
    expect(k(doc(["Họ tên: Nguyễn Văn A Ngày sinh: "]))).toEqual([]);
    // Giá trị nằm trong span riêng: Họ tên đã có giá trị, chỉ Ngày sinh được gắn.
    expect(k(doc(["Họ tên:", "Nguyễn Văn A", "Ngày sinh:"]))).toEqual(["Emp_Birthday"]);
  });

  it("Số chỉ trong 10 dòng đầu", () => {
    expect(k(doc(...Array(12).fill(["x"]), ["Số: "]))).toEqual([]);
  });

  it("Tại sau CCCD / ngày cấp", () => {
    expect(k(doc(["Số CCCD:", "Cấp ngày: ", "Tại………"]))).toEqual([
      "Emp_Indentity_No",
      "Emp_Indentity_Date",
      "Emp_Indentity_Place",
    ]);
    expect(k(doc(["Số CCCD: […]Cấp ngày: […]"], ["Tại", ":"]))).toEqual([
      "Emp_Indentity_No",
      "Emp_Indentity_Date",
      "Emp_Indentity_Place",
    ]);
  });

  it("Tại không rõ ngữ cảnh là unknown; Tại + địa điểm làm việc", () => {
    expect(k(doc(["Tại", ":"]))).toEqual([null]);
    expect(k(doc(["Địa điểm làm việc: Tại", ":"]))).toContain("Insal_WorkingLocation");
  });

  it("Chức vụ của người đại diện công ty bị bỏ qua", () => {
    expect(k(doc(["Chức vụ: "], ["Và một bên,"], ["Điều 1: THỜI HẠN"], ["1.4Vị trí (công việc): "]))).toEqual([
      "Insal_Position",
    ]);
    expect(k(doc(["Điều 1: X"], ["1.4 Chức vụ/Vị trí: "]))).toEqual(["Insal_Position"]);
    expect(k(doc(["Điều 1: X"], ["1.4 Chức vụ: "]))).toEqual(["Insal_Position"]);
  });

  it("chế độ chèn", () => {
    const r = runRules(extractLines(parse(doc(["Ngày sinh", ":"]))), "acacy")[0];
    expect([r.mode, r.start, r.end]).toEqual(["append", 10, 10]);
    const d = runRules(extractLines(parse(doc(["Họ và tên: […]"]))), "acacy")[0];
    expect([d.mode, d.original]).toEqual(["replace", "[…]"]);
  });

  it("không đụng tới {{…}}", () => {
    expect(k(doc(["Ngày sinh: {{Emp_Birthday}}"]))).toEqual([]);
  });

  it("dòng phụ cấp nhường cho lớp phụ cấp", () => {
    const allow = (name: string) => doc([name, ":", "……", "đồng/số ngày công chuẩn của tháng;"]);
    expect(k(allow("•Tiền điện thoại"))).toEqual(["Insal_Contract_Value_2"]);
    expect(k(allow("•Điện thoại"))).toEqual(["Insal_Contract_Value_2"]);
    // Không có chỗ trống ở dòng thường thì vẫn Emp_Phone; có đồng/ thì chỉ lớp phụ cấp xử lý.
    expect(k(doc(["Điện thoại:"]))).toEqual(["Emp_Phone"]);
    expect(k(doc(["Điện thoại:", "đồng/tháng"]))).not.toContain("Emp_Phone");
  });

  it("nhãn dính liền do convert mất khoảng trắng vẫn khớp", () => {
    expect(k(doc(["-Họvàtên:[…]"]))).toEqual(["Emp_Name"]);
    expect(k(doc(["-Ngàysinh: […]"]))).toEqual(["Emp_Birthday"]);
    expect(k(doc(["-SốCCCD: […]Cấpngày:[…]"]))).toEqual(["Emp_Indentity_No", "Emp_Indentity_Date"]);
    expect(k(doc(["Têntôilà:[…]Ngàysinh:[…]"]))).toEqual(["Emp_Name", "Emp_Birthday"]);
    expect(k(doc(["ThẻCCCDsố:[…]Ngàycấp: […]"]))).toEqual(["Emp_Indentity_No", "Emp_Indentity_Date"]);
    expect(k(doc(["-Nơicấp:[…]"]))).toEqual(["Emp_Indentity_Place"]);
    expect(k(doc(["-Địachỉ thường trú: […]"]))).toEqual(["Emp_PerAddress"]);
  });

  it("Chức vụ dính liền ở mục 1.x vẫn là Insal_Position, nhãn lạ dính liền thì bỏ qua", () => {
    expect(k(doc(["Điều 1:"], ["-Chứcvụ: […]"]))).toEqual(["Insal_Position"]);
    expect(k(doc(["-Dựánlàm: […]"]))).toEqual([]);
  });
  it("nhãn lương trên dòng có đồng/ vẫn là Insal_Contract_Salary", () => {
    expect(k(doc(["3.1 Mức lương chính:", "……………", "đồng/tháng"]))).toEqual(["Insal_Contract_Salary"]);
    expect(k(doc(["Lương cơ bản: […] đồng/tháng"]))).toEqual(["Insal_Contract_Salary"]);
  });

  it("phụ cấp Tiền điện thoại vẫn là Value_2, Điện thoại không thành Emp_Phone", () => {
    expect(k(doc(["Tiền điện thoại : …… đồng/tháng"]))).toEqual(["Insal_Contract_Value_2"]);
    expect(k(doc(["Điện thoại: …… đồng/tháng"]))).not.toContain("Emp_Phone");
  });
});

describe("runRules: chỗ trống có chữ theo sau ở cuối dòng", () => {
  it("nhãn đã biết + chuỗi chấm rồi chữ vẫn gắn key", () => {
    expect(k(doc(["1.3", "Địa điểm làm việc", ":…………….", " ", "hoặc", " địa điểm khác theo kế hoạch"]))).toEqual([
      "Insal_WorkingLocation",
    ]);
  });
  it("không có chuỗi chấm thì vẫn coi phần chữ là giá trị", () => {
    expect(k(doc(["Địa điểm làm việc: Hà Nội hoặc nơi khác"]))).toEqual([]);
  });
  it("nhãn lạ + chấm + chữ không gắn", () => {
    expect(k(doc(["Ghi chú: ……… hoặc khác"]))).toEqual([]);
  });
});
