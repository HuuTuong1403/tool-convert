import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const KEY_TEMPLATE = [
  {
    code: "Insal_InBac",
    name: "Bậc",
  },
  {
    code: "Emp_Indentity_No",
    name: "CMND/CCCD",
  },
  {
    code: "Insal_Position",
    name: "Chức vụ",
  },
  {
    code: "Insal_Contract_Value_15",
    name: "Giá trị: Area Allowance",
  },
  {
    code: "Insal_Contract_Value_27",
    name: "Giá trị: Attendance Allowance",
  },
  {
    code: "Insal_Contract_Value_35",
    name: "Giá trị: Business Allowance (100% KPI)",
  },
  {
    code: "Insal_Contract_Value_39",
    name: "Giá trị: Business Allowance (105% KPI)",
  },
  {
    code: "Insal_Contract_Value_36",
    name: "Giá trị: Business Allowance (110% KPI)",
  },
  {
    code: "Insal_Contract_Value_DF02",
    name: "Giá trị: Defined Months",
  },
  {
    code: "Insal_Contract_Value_DF01",
    name: "Giá trị: Dưới 12 tháng",
  },
  {
    code: "Insal_Contract_Value_26",
    name: "Giá trị: ESS Report Allowance",
  },
  {
    code: "Insal_Contract_Value_40",
    name: "Giá trị: Hard Work Allowance",
  },
  {
    code: "Insal_Contract_Value_48",
    name: "Giá trị: Hardship Allowance",
  },
  {
    code: "Insal_Contract_Value_46",
    name: "Giá trị: Holiday Allowance",
  },
  {
    code: "Insal_Contract_Value_8",
    name: "Giá trị: Housing Allowance",
  },
  {
    code: "Insal_Contract_Value_12",
    name: "Giá trị: Internet 3G for using mobile application",
  },
  {
    code: "Insal_Contract_Value_6",
    name: "Giá trị: KPI",
  },
  {
    code: "Insal_Contract_Value_34",
    name: "Giá trị: KPI % SA Achieve",
  },
  {
    code: "Insal_Contract_Value_30",
    name: "Giá trị: KPI (Focus)",
  },
  {
    code: "Insal_Contract_Value_31",
    name: "Giá trị: KPI (NPD)",
  },
  {
    code: "Insal_Contract_Value_29",
    name: "Giá trị: KPI (Topline)",
  },
  {
    code: "Insal_Contract_Value_32",
    name: "Giá trị: KPI Myster Shopper",
  },
  {
    code: "Insal_Contract_Value_44",
    name: "Giá trị: KPI Offtake Store (Main CAT)",
  },
  {
    code: "Insal_Contract_Value_45",
    name: "Giá trị: KPI Offtake Store (Sub CAT)",
  },
  {
    code: "Insal_Contract_Value_33",
    name: "Giá trị: KPI Turnover Rate",
  },
  {
    code: "Insal_Contract_Value_23",
    name: "Giá trị: Leader Allowance (month)",
  },
  {
    code: "Insal_Contract_Value_18",
    name: "Giá trị: Living Allowance",
  },
  {
    code: "Insal_Contract_Value_25",
    name: "Giá trị: Loyalty allow (month)",
  },
  {
    code: "Insal_Contract_Value_16",
    name: "Giá trị: Makeup Allowance",
  },
  {
    code: "Insal_Contract_Value_50",
    name: "Giá trị: Meal Allowance (day)",
  },
  {
    code: "Insal_Contract_Value_1",
    name: "Giá trị: Meal Allowance (month)",
  },
  {
    code: "Insal_Contract_Value_51",
    name: "Giá trị: Meal Allowance - daily",
  },
  {
    code: "Insal_Contract_Value_11",
    name: "Giá trị: Mobile Mer Allowance",
  },
  {
    code: "Insal_Contract_Value_19",
    name: "Giá trị: Noon shift Allowance (day)",
  },
  {
    code: "Insal_Contract_Value_7",
    name: "Giá trị: OT allowance",
  },
  {
    code: "Insal_Contract_Value_3",
    name: "Giá trị: Oil & Parking Allowance",
  },
  {
    code: "Insal_Contract_Value_4",
    name: "Giá trị: Other Allowance",
  },
  {
    code: "Insal_Contract_Value_13",
    name: "Giá trị: Parking Allowance",
  },
  {
    code: "Insal_Contract_Value_41",
    name: "Giá trị: Performance Allowance (day)",
  },
  {
    code: "Insal_Contract_Value_42",
    name: "Giá trị: Performance Allowance (month)",
  },
  {
    code: "Insal_Contract_Value_14",
    name: "Giá trị: Petrol Allowance",
  },
  {
    code: "Insal_Contract_Value_2",
    name: "Giá trị: Phone Allowance",
  },
  {
    code: "Insal_Insurance_Value_PC04",
    name: "Giá trị: Phụ cấp lương",
  },
  {
    code: "Insal_Contract_Value_PTA",
    name: "Giá trị: Position, Title Allowance",
  },
  {
    code: "Insal_Contract_Value_37",
    name: "Giá trị: Quality Working Allowance",
  },
  {
    code: "Insal_Contract_Value_5",
    name: "Giá trị: Responsibility allowance",
  },
  {
    code: "Insal_Contract_Value_17",
    name: "Giá trị: Shift-break allowance",
  },
  {
    code: "Insal_Contract_Value_24",
    name: "Giá trị: Special duty Allowance (Day)",
  },
  {
    code: "Insal_Contract_Value_28",
    name: "Giá trị: Swat Allowance",
  },
  {
    code: "Insal_Insurance_Value_PC02",
    name: "Giá trị: Thâm niên VK (%)",
  },
  {
    code: "Insal_Insurance_Value_PC03",
    name: "Giá trị: Thâm niên nghề (%)",
  },
  {
    code: "Insal_Contract_Value_43",
    name: "Giá trị: Training Allowance",
  },
  {
    code: "Insal_Contract_Value_22",
    name: "Giá trị: Transport Allowance (after 22:00)",
  },
  {
    code: "Insal_Contract_Value_21",
    name: "Giá trị: Transport Allowance (month)/ (Mer - day)",
  },
  {
    code: "Insal_Contract_Value_9",
    name: "Giá trị: Travel + Parking Allowance",
  },
  {
    code: "Insal_Contract_Value_10",
    name: "Giá trị: Travel Allowance",
  },
  {
    code: "Insal_Contract_Value_47",
    name: "Giá trị: Weekend Allowance",
  },
  {
    code: "Insal_Contract_Value_20",
    name: "Giá trị: Working Allowance (day)",
  },
  {
    code: "Insal_Contract_Value_38",
    name: "Giá trị: Working In The Market Allowance",
  },
  {
    code: "Emp_Sex",
    name: "Giới tính",
  },
  {
    code: "Insal_Kind",
    name: "Loại hdld",
  },
  {
    code: "Insal_Insurance_Salary",
    name: "Lương BHXH",
  },
  {
    code: "Insal_Contract_Salary",
    name: "Lương HDLD",
  },
  {
    code: "Insal_Sign_Time",
    name: "Lần ký hdld/plhdld",
  },
  {
    code: "Insal_Manager_Code",
    name: "Mã người quản lý",
  },
  {
    code: "Emp_Code",
    name: "Mã nhân viên",
  },
  {
    code: "Emp_Customer_Code",
    name: "Mã nhân viên tại khách hàng",
  },
  {
    code: "Emp_TaxNumber",
    name: "Mã số thuế",
  },
  {
    code: "Insal_Apply_Date",
    name: "Ngày bắt đầu hdld",
  },
  {
    code: "Insal_Begin_Probation",
    name: "Ngày bắt đầu thử việc",
  },
  {
    code: "Emp_Indentity_Date",
    name: "Ngày cấp CMND/CCCD",
  },
  {
    code: "Insal_Now_Day",
    name: "Ngày hiện tại",
  },
  {
    code: "Insal_Date_Day",
    name: "Ngày ký hdld/plhdld",
  },
  {
    code: "Insal_End_Date",
    name: "Ngày kết thúc hdld",
  },
  {
    code: "Insal_End_Probation",
    name: "Ngày kết thúc thử việc",
  },
  {
    code: "Insal_InThoiGian",
    name: "Ngày kết thúc thử việc",
  },
  {
    code: "Emp_Birthday",
    name: "Ngày sinh",
  },
  {
    code: "Insal_Pay_Day",
    name: "Ngày trả lương của tháng",
  },
  {
    code: "Insal_Recruitment_OnBoard",
    name: "Ngày tuyển dụng",
  },
  {
    code: "Insal_Date",
    name: "Ngày/tháng/năm ký hdld/plhdld",
  },
  {
    code: "Insal_InNgach",
    name: "Ngạch",
  },
  {
    code: "Insal_Now_Year",
    name: "Năm hiện tại",
  },
  {
    code: "Insal_Date_Year",
    name: "Năm ký hdld/plhdld",
  },
  {
    code: "Emp_Indentity_Place",
    name: "Nơi cấp CMND/CCCD",
  },
  {
    code: "Insal_Sign_Place",
    name: "Nơi ký hdld/plhdld",
  },
  {
    code: "Insal_WorkingLocation",
    name: "Nơi làm việc",
  },
  {
    code: "Emp_Birthplace",
    name: "Nơi sinh",
  },
  {
    code: "Insal_InSoGio",
    name: "Số giờ làm việc",
  },
  {
    code: "Insal_Sign",
    name: "Số hdld/plhdld",
  },
  {
    code: "Insal_SignSub",
    name: "Số phụ lục đi kèm",
  },
  {
    code: "Emp_SocialInsNumber",
    name: "Số sổ bảo hiểm xã hội",
  },
  {
    code: "Emp_Bank_Account",
    name: "Số tài khoản ngân hàng",
  },
  {
    code: "Emp_Phone",
    name: "Số điện thoại",
  },
  {
    code: "Emp_EmergencyContact_Tel",
    name: "Số điện thoại người liên hệ khẩn cấp",
  },
  {
    code: "Insal_Now_Month",
    name: "Tháng hiện tại",
  },
  {
    code: "Insal_Date_Month",
    name: "Tháng ký hdld/plhdld",
  },
  {
    code: "Emp_Email",
    name: "Thư điện tử",
  },
  {
    code: "Emp_Education",
    name: "Trình độ",
  },
  {
    code: "Emp_BankBranch_Name",
    name: "Tên chi nhánh ngân hàng",
  },
  {
    code: "Emp_Bank_OwnerName",
    name: "Tên chủ tài khoản ngân hàng",
  },
  {
    code: "Emp_Bank_Name",
    name: "Tên ngân hàng",
  },
  {
    code: "Emp_EmergencyContact_Name",
    name: "Tên người liên hệ khẩn cấp",
  },
  {
    code: "Insal_Manager_Name",
    name: "Tên người quản lý",
  },
  {
    code: "Emp_Name",
    name: "Tên nhân viên",
  },
  {
    code: "Emp_Married",
    name: "Tình trạng hôn nhân",
  },
  {
    code: "Insal_Contract_Summary",
    name: "Tổng thu nhập",
  },
  {
    code: "Insal_InLevel",
    name: "Work level",
  },
  {
    code: "Insal_InType",
    name: "Work type",
  },
  {
    code: "Emp_PerAddress",
    name: "Địa chỉ thường trú",
  },
  {
    code: "Emp_TempAddress",
    name: "Địa chỉ tạm trú",
  },
];
